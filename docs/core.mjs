// Attention Cost Analyzer engine. Pure, deterministic, zero dependencies. Exact rational arithmetic (BigInt).
export const MODULE_ID = 'attention-cost-analyzer';
export const SCHEMA_VERSION = '1.0';
const UNKNOWN = 'UNKNOWN', NA = 'N/A';
export const SORT_KEYS = ['acquisitionCost', 'visits', 'newCustomers', 'cac', 'revenue', 'revenuePerVisit', 'roas', 'contribution', 'acquisitionRoiPct'];
const COSTS = ['advertisingSpend', 'contentCost', 'distributionCost', 'otherCost'];

// --- rationals: [numerator, denominator>0]
const R = (n, d = 1n) => (d < 0n ? [-n, -d] : [n, d]);
const add = (a, b) => R(a[0] * b[1] + b[0] * a[1], a[1] * b[1]);
const sub = (a, b) => add(a, [-b[0], b[1]]);
const mul = (a, b) => R(a[0] * b[0], a[1] * b[1]);
const div = (a, b) => R(a[0] * b[1], a[1] * b[0]);
const ONE = R(1n), HUNDRED = R(100n);
const floor = (a) => (a[0] >= 0n ? a[0] / a[1] : -((-a[0] + a[1] - 1n) / a[1]));
const ceil = (a) => -floor([-a[0], a[1]]);
const roundHalf = (a) => { const q = (2n * (a[0] < 0n ? -a[0] : a[0]) + a[1]) / (2n * a[1]); return a[0] < 0n ? -q : q; };
// 2-decimal string, half away from zero
const dec = (a) => {
  const c = roundHalf([a[0] * 100n, a[1]]), s = (c < 0n ? -c : c).toString().padStart(3, '0');
  return `${c < 0n ? '-' : ''}${s.slice(0, -2)}.${s.slice(-2)}`;
};
// null input => UNKNOWN; zero denominator => N/A
const ratio = (a, b, scale = ONE) => (a === null || b === null ? UNKNOWN : b[0] === 0n ? NA : dec(mul(div(a, b), scale)));
const money = (a) => (a === null ? UNKNOWN : dec(a));
const int = (b) => { if (b > BigInt(Number.MAX_SAFE_INTEGER)) throw new Invalid('result exceeds safe integer range'); return Number(b); };

class Invalid extends Error {}
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const absent = (v) => v === undefined || v === null || v === '';

function num(o, key, { count = false, pct = false, signed = false } = {}) {
  const v = o[key];
  if (absent(v)) return null;
  const s = typeof v === 'number' ? String(v) : typeof v === 'string' ? v.trim() : '';
  const m = /^(-?)(\d{1,15})(?:\.(\d{1,6}))?$/.exec(s);
  if (!m) throw new Invalid(`${key}: must be a finite decimal (max 15 integer and 6 fraction digits)`);
  const frac = m[3] || '';
  const r = R(BigInt(m[1] + m[2] + frac), 10n ** BigInt(frac.length));
  if (!signed && r[0] < 0n) throw new Invalid(`${key}: must be non-negative`);
  if (count && r[0] % r[1] !== 0n) throw new Invalid(`${key}: must be a whole number`);
  if (pct && r[0] > 100n * r[1]) throw new Invalid(`${key}: must be between 0 and 100`);
  return r;
}
function text(o, key) {
  const v = o[key];
  if (absent(v)) return null;
  if (typeof v !== 'string' || v.length > 200) throw new Invalid(`${key}: must be a string of at most 200 characters`);
  return v;
}
function currencyOf(v) {
  if (typeof v !== 'string' || !/^[A-Z]{3}$/.test(v)) throw new Invalid('currency: declare a 3-letter uppercase code, e.g. "USD"');
  return v;
}

const envelope = (status, results, findings = [], assumptions = [], limitations = []) =>
  ({ schemaVersion: SCHEMA_VERSION, moduleId: MODULE_ID, status, results, findings, assumptions, limitations });
const guard = (fn) => (input) => {
  try {
    if (!isObj(input)) throw new Invalid('input: must be a JSON object');
    return fn(input);
  } catch (e) {
    if (!(e instanceof Invalid)) throw e;
    return envelope('invalid', {}, [{ severity: 'error', code: 'INVALID_INPUT', message: e.message }]);
  }
};
const finding = (severity, code, message) => ({ severity, code, message });

const BASE_LIMITS = [
  'Contribution is not net company profit: overhead, tax, refunds and other operating costs are excluded unless supplied.',
  'Attributed revenue reflects the supplied attribution; it does not prove causation.',
];

// --- inspect
function campaign(c, currency) {
  if (!isObj(c)) throw new Invalid('campaign: must be an object');
  const id = text(c, 'id'), channel = text(c, 'channel');
  if (!id || !channel) throw new Invalid('campaign: id and channel are required');
  const type = text(c, 'type');
  if (type && !['organic', 'paid', 'partner'].includes(type)) throw new Invalid('type: must be organic, paid or partner');
  const periodStart = text(c, 'periodStart'), periodEnd = text(c, 'periodEnd');
  for (const d of [periodStart, periodEnd]) {
    if (d && !(/^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().startsWith(d))) throw new Invalid('period: use valid YYYY-MM-DD dates');
  }
  if (periodStart && periodEnd && periodStart > periodEnd) throw new Invalid('period: start is after end');
  const n = {};
  for (const k of ['impressions', 'clicks', 'visits', 'uniqueVisitors', 'signups', 'newCustomers']) n[k] = num(c, k, { count: true });
  for (const k of ['revenue', ...COSTS]) n[k] = num(c, k);
  const margin = num(c, 'contributionMarginPct', { pct: true });
  const cost = COSTS.every((k) => n[k] !== null) ? COSTS.reduce((s, k) => add(s, n[k]), R(0n)) : null;
  const contribution = n.revenue === null || margin === null || cost === null ? null : sub(mul(n.revenue, div(margin, HUNDRED)), cost);

  const metrics = {
    acquisitionCost: money(cost),
    ctrPct: ratio(n.clicks, n.impressions, HUNDRED),
    costPerClick: ratio(cost, n.clicks),
    costPerVisit: ratio(cost, n.visits),
    costPerSignup: ratio(cost, n.signups),
    cac: ratio(cost, n.newCustomers),
    visitToSignupPct: ratio(n.signups, n.visits, HUNDRED),
    signupToPaidPct: ratio(n.newCustomers, n.signups, HUNDRED),
    visitToPaidPct: ratio(n.newCustomers, n.visits, HUNDRED),
    revenue: money(n.revenue),
    revenuePerVisit: ratio(n.revenue, n.visits),
    revenuePer1000Impressions: ratio(n.revenue, n.impressions, R(1000n)),
    roas: ratio(n.revenue, n.advertisingSpend),
    contribution: money(contribution),
    acquisitionRoiPct: ratio(contribution, cost, HUNDRED),
  };
  const counts = {};
  for (const k of ['impressions', 'clicks', 'visits', 'uniqueVisitors', 'signups', 'newCustomers']) counts[k] = n[k] === null ? UNKNOWN : int(floor(n[k]));

  const missing = [...Object.keys(n).filter((k) => k !== 'uniqueVisitors' && n[k] === null), ...(margin === null ? ['contributionMarginPct'] : []), ...(periodStart && periodEnd ? [] : ['reportingPeriod'])];
  const issues = [];
  for (const [a, b] of [['clicks', 'impressions'], ['visits', 'clicks'], ['uniqueVisitors', 'visits'], ['signups', 'visits'], ['newCustomers', 'signups']]) {
    if (n[a] !== null && n[b] !== null && n[a][0] * n[b][1] > n[b][0] * n[a][1]) issues.push(`${a} exceeds ${b}; check tracking definitions and attribution.`);
  }
  return { id, channel, type: type || UNKNOWN, attribution: text(c, 'attribution') || UNKNOWN, currency, period: { start: periodStart || UNKNOWN, end: periodEnd || UNKNOWN }, counts, metrics, missing, issues, _contribution: contribution };
}

function plan(items) {
  return items.map(([code, action], i) => ({ priority: i + 1, code, action }));
}
function campaignPlan(c) {
  const a = [];
  if (c.missing.length) a.push(['COMPLETE_DATA', `Supply missing inputs: ${c.missing.join(', ')}. Record real zero costs explicitly as 0.`]);
  if (c.issues.length) a.push(['FIX_TRACKING', 'Reconcile inconsistent funnel stages before acting on conversion rates.']);
  if (c._contribution !== null) {
    if (c._contribution[0] < 0n) a.push(['REDUCE_LOSS', 'Contribution after acquisition is negative: pause scaling, then test lower cost or higher paid conversion.']);
    else a.push(['TEST_INCREMENTALLY', 'Contribution after acquisition is non-negative: test a small budget increase and re-measure; past results may not repeat.']);
  }
  if (c.counts.visits > 0 && c.counts.signups === 0) a.push(['CHECK_SIGNUP', 'Visits produced no signups: verify the signup flow and its tracking.']);
  else if (c.counts.signups > 0 && c.counts.newCustomers === 0) a.push(['CHECK_PAYMENT', 'Signups produced no paying customers: verify checkout, offer and payment tracking.']);
  return plan(a);
}
const publicCampaign = ({ _contribution, ...rest }) => rest;

export const inspect = guard((input) => {
  const currency = currencyOf(input.currency);
  const c = campaign(input.campaign, currency);
  return envelope(
    c.missing.length || c.issues.length ? 'partial' : 'ok',
    { campaign: publicCampaign(c), actionPlan: campaignPlan(c) },
    [...c.issues.map((m) => finding('warning', 'INCONSISTENT_FUNNEL', m)), ...(c.missing.length ? [finding('info', 'MISSING_INPUTS', c.missing.join(', '))] : [])],
    ['Acquisition cost = advertising + content + distribution + other; UNKNOWN unless all four are supplied.', 'Money and ratios are rounded half away from zero to 2 decimals after exact calculation.'],
    [...BASE_LIMITS, 'Impressions are not unique people; unique audience is never inferred.', ...c.issues],
  );
});

// --- scenarios
function model(a) {
  if (!isObj(a)) throw new Invalid('assumptions: must be an object');
  const pct = (k) => { const v = num(a, k, { pct: true }); return v === null ? null : div(v, HUNDRED); };
  const m = {
    signup: pct('signupRatePct'), paid: pct('paidRatePct'), margin: pct('contributionMarginPct'), share: pct('monthlySharePct'),
    ctr: pct('ctrPct'), c2v: pct('clickToVisitPct'),
    visits: num(a, 'visits', { count: true }), customers: num(a, 'payingCustomers', { count: true }),
    assets: num(a, 'contentAssets', { count: true }), perAsset: num(a, 'impressionsPerAsset', { count: true }),
    first: num(a, 'firstPurchase'), monthly: num(a, 'monthlyPrice'), annual: num(a, 'annualPrice'), cost: num(a, 'acquisitionCost'),
  };
  m.subscription = m.share !== null || m.monthly !== null || m.annual !== null;
  if (m.subscription && m.first !== null) throw new Invalid('pricing: use either firstPurchase or the subscription mix, not both');
  if (m.subscription) {
    if (m.share === null) throw new Invalid('monthlySharePct: required for subscription pricing');
    if (m.share[0] > 0n && m.monthly === null) throw new Invalid('monthlyPrice: required when monthly share is above 0');
    if (m.share[0] < m.share[1] && m.annual === null) throw new Invalid('annualPrice: required when annual share is above 0');
  }
  if (m.visits !== null && (m.assets !== null || m.perAsset !== null)) throw new Invalid('funnel: use either visits or content assets, not both');
  return m;
}

// Whole people: each funnel stage is floored. Monthly subscribers are rounded half-up; annual is the remainder.
function project(m) {
  let impressions = null, clicks = null, visits = m.visits === null ? null : floor(m.visits);
  if (m.assets !== null && m.perAsset !== null) {
    impressions = floor(mul(m.assets, m.perAsset));
    if (m.ctr !== null) clicks = floor(mul(R(impressions), m.ctr));
    if (clicks !== null && m.c2v !== null) visits = floor(mul(R(clicks), m.c2v));
  }
  const signups = visits !== null && m.signup !== null ? floor(mul(R(visits), m.signup)) : null;
  let customers = signups !== null && m.paid !== null ? floor(mul(R(signups), m.paid)) : null;
  if (m.customers !== null) {
    if (customers !== null) throw new Invalid('payingCustomers: cannot be combined with a complete funnel');
    customers = floor(m.customers);
  }
  let monthlySubs = null, annualSubs = null, receipts = null, mrr = null;
  if (customers !== null && m.subscription) {
    monthlySubs = roundHalf(mul(R(customers), m.share));
    annualSubs = customers - monthlySubs;
    const mRev = mul(R(monthlySubs), m.monthly || R(0n)), aRev = mul(R(annualSubs), m.annual || R(0n));
    receipts = add(mRev, aRev);
    mrr = add(mRev, div(aRev, R(12n)));
  } else if (customers !== null && m.first !== null) receipts = mul(R(customers), m.first);
  const contribution = receipts !== null && m.margin !== null && m.cost !== null ? sub(mul(receipts, m.margin), m.cost) : null;
  const count = (v) => (v === null ? UNKNOWN : int(v));
  const recurring = (v) => (m.subscription ? money(v) : NA);
  return {
    impressions: count(impressions), clicks: count(clicks), visits: count(visits), signups: count(signups), payingCustomers: count(customers),
    monthlySubscribers: m.subscription ? count(monthlySubs) : NA, annualSubscribers: m.subscription ? count(annualSubs) : NA,
    firstPaymentReceipts: money(receipts),
    normalizedInitialMrr: recurring(mrr),
    annualizedRunRate: recurring(mrr === null ? null : mul(mrr, R(12n))),
    acquisitionCost: money(m.cost),
    cac: ratio(m.cost, customers === null ? null : R(customers)),
    contribution: money(contribution),
    acquisitionRoiPct: ratio(contribution, m.cost, HUNDRED),
    _: { customers, signups, receipts, contribution },
  };
}
const strip = ({ _, ...rest }) => rest;

const SCENARIO_ASSUMPTIONS = [
  'Projections are scenarios, not measured outcomes.',
  'Each funnel stage is rounded down to whole people; monthly subscribers are rounded half-up and annual subscribers are the remainder.',
  'Contribution = first-payment receipts × contribution margin − acquisition cost. Receipts stand in for attributed revenue.',
  'Normalized initial MRR = monthly receipts + annual receipts / 12. Annualized run rate = MRR × 12.',
];
const SCENARIO_LIMITS = [
  'Excludes churn, refunds, renewals, payment fees (unless in margin) and timing.',
  'Annualized run rate is not guaranteed annual revenue.',
  'Contribution is not net company profit.',
];
function scenarioSet(input) {
  const base = input.assumptions;
  model(base);
  const out = [['current', base]];
  if (!absent(input.scenarios)) {
    if (!isObj(input.scenarios)) throw new Invalid('scenarios: must be an object');
    for (const name of ['conservative', 'base', 'aggressive']) {
      const o = input.scenarios[name];
      if (o === undefined) continue;
      if (!isObj(o)) throw new Invalid(`scenarios.${name}: must be an object of overrides`);
      out.push([name, { ...base, ...o }]);
    }
  }
  return out;
}
function scenarioPlan(p, m) {
  const a = [];
  if (p._.contribution === null) a.push(['COMPLETE_ASSUMPTIONS', 'Supply funnel, price, margin and acquisition cost assumptions to evaluate contribution.']);
  else if (p._.contribution[0] < 0n) a.push(['CLOSE_GAP', 'Scenario loses contribution on first payment: test lower cost, higher price or higher paid conversion before spending.']);
  else a.push(['VALIDATE_ASSUMPTIONS', 'Scenario covers acquisition cost on first payment: validate conversion rates with a small measured test before scaling.']);
  if (m.margin !== null && m.margin[0] === 0n) a.push(['FIX_MARGIN', 'Zero contribution margin cannot recover acquisition cost.']);
  if (m.subscription) a.push(['MEASURE_RETENTION', 'Measure churn and renewals; MRR here is initial only.']);
  return plan(a);
}

export const simulate = guard((input) => {
  const currency = currencyOf(input.currency);
  const set = scenarioSet(input).map(([name, a]) => { const m = model(a); return { name, m, p: project(m) }; });
  const [current, ...named] = set;
  return envelope(
    set.some((s) => s.p.firstPaymentReceipts === UNKNOWN || s.p.contribution === UNKNOWN) ? 'partial' : 'ok',
    { label: 'SCENARIO PROJECTION', currency, projection: strip(current.p), scenarios: named.map((s) => ({ name: s.name, ...strip(s.p) })), actionPlan: scenarioPlan(current.p, current.m) },
    [], SCENARIO_ASSUMPTIONS, SCENARIO_LIMITS,
  );
});

// --- break-even
function solve(m) {
  const p = project(m);
  let perCustomer = null;
  if (m.margin !== null) {
    const price = m.subscription ? add(mul(m.share, m.monthly || R(0n)), mul(sub(ONE, m.share), m.annual || R(0n))) : m.first;
    if (price !== null) perCustomer = mul(price, m.margin);
  }
  const known = perCustomer !== null && m.cost !== null;
  const need = !known ? null : m.cost[0] === 0n ? 0n : perCustomer[0] === 0n ? NA : ceil(div(m.cost, perCustomer));
  let paidPct = UNKNOWN, visits = UNKNOWN;
  if (known && p._.signups !== null) paidPct = ratio(m.cost, mul(perCustomer, R(p._.signups)), HUNDRED);
  if (need === NA) visits = NA;
  else if (need !== null && m.signup !== null && m.paid !== null) {
    const rate = mul(m.signup, m.paid);
    // invert the floored funnel: signups needed first, then visits
    visits = need === 0n ? 0 : rate[0] === 0n ? NA : int(ceil(div(R(ceil(div(R(need), m.paid))), m.signup)));
  }
  // budget is rounded down to the cent so it never overstates affordability
  const down = (v) => dec(R(floor(mul(v, HUNDRED)), 100n));
  return {
    breakEvenCustomers: need === null ? UNKNOWN : need === NA ? NA : int(need),
    breakEvenSignupToPaidPct: paidPct,
    maxAffordableCac: perCustomer === null ? UNKNOWN : down(perCustomer),
    maxAffordableBudget: perCustomer === null || p._.customers === null ? UNKNOWN : down(mul(perCustomer, R(p._.customers))),
    requiredVisits: visits,
    projectedContribution: p.contribution,
  };
}

export const breakeven = guard((input) => {
  const currency = currencyOf(input.currency);
  const set = scenarioSet(input);
  const base = set[0][1], m = model(base);
  const results = solve(m);
  const findings = [];
  if (results.breakEvenCustomers === NA) findings.push(finding('warning', 'NO_BREAK_EVEN', 'Contribution per customer is zero; cost can never be recovered.'));
  if (results.breakEvenSignupToPaidPct !== UNKNOWN && Number(results.breakEvenSignupToPaidPct) > 100) findings.push(finding('warning', 'UNREACHABLE_CONVERSION', 'Break-even signup-to-paid conversion exceeds 100% at this traffic level.'));

  const sensitivity = [];
  const levers = { price: ['firstPurchase', 'monthlyPrice', 'annualPrice'], paidConversion: ['paid'], acquisitionCost: ['cost'] };
  const field = { firstPurchase: 'first', monthlyPrice: 'monthly', annualPrice: 'annual', paid: 'paid', cost: 'cost' };
  for (const [lever, keys] of Object.entries(levers)) {
    for (const change of [-20, -10, 0, 10, 20]) {
      const factor = R(BigInt(100 + change), 100n), v = { ...m };
      let applied = false;
      for (const key of keys) {
        const f = field[key];
        if (v[f] === null) continue;
        v[f] = mul(v[f], factor);
        if (f === 'paid' && v[f][0] > v[f][1]) v[f] = ONE;
        applied = true;
      }
      // a fixed payingCustomers input does not respond to conversion changes
      if (lever === 'paidConversion' && m.customers !== null) applied = false;
      sensitivity.push({ lever, changePct: change, contribution: applied ? project(v).contribution : NA });
    }
  }
  const scenarios = set.slice(1).map(([name, a]) => ({ name, ...solve(model(a)) }));
  return envelope(
    Object.values(results).includes(UNKNOWN) ? 'partial' : 'ok',
    { label: 'SCENARIO PROJECTION', currency, ...results, sensitivity, scenarios },
    findings,
    [...SCENARIO_ASSUMPTIONS, 'Break-even uses unrounded blended contribution per customer (first payment); integer subscriber allocation can differ by one customer.', 'Sensitivity changes one lever at a time by a relative percentage; conversion is capped at 100%.'],
    SCENARIO_LIMITS,
  );
});

// --- compare
export const compare = guard((input) => {
  const list = input.channels;
  if (!Array.isArray(list) || list.length < 1 || list.length > 20) throw new Invalid('channels: supply 1 to 20 entries');
  const currency = currencyOf(input.currency);
  const rows = list.map((c) => campaign(c, absent(c?.currency) ? currency : currencyOf(c.currency)));
  if (new Set(rows.map((r) => r.id)).size !== rows.length) throw new Invalid('channels: ids must be unique');
  const sortBy = absent(input.sortBy) ? null : input.sortBy;
  if (sortBy !== null && !SORT_KEYS.includes(sortBy)) throw new Invalid(`sortBy: one of ${SORT_KEYS.join(', ')}`);

  const findings = [];
  const mixedCurrency = rows.some((r) => r.currency !== currency);
  const mixedPeriod = new Set(rows.map((r) => `${r.period.start}/${r.period.end}`)).size > 1;
  if (mixedCurrency) findings.push(finding('warning', 'MIXED_CURRENCIES', 'Channels use different currencies; no conversion, ranking or aggregation is performed.'));
  if (mixedPeriod) findings.push(finding('warning', 'INCOMPATIBLE_PERIODS', 'Reporting periods differ; channels are not ranked.'));
  const unattributed = rows.filter((r) => r.attribution === UNKNOWN || r.metrics.revenue === UNKNOWN).map((r) => r.id);
  if (unattributed.length) findings.push(finding('warning', 'MISSING_ATTRIBUTION', `Attribution method or revenue missing: ${unattributed.join(', ')}`));
  if (new Set(rows.map((r) => r.attribution).filter((a) => a !== UNKNOWN)).size > 1) findings.push(finding('warning', 'MIXED_ATTRIBUTION', 'Different attribution methods may overlap; do not add revenue across channels.'));
  for (const r of rows) for (const i of r.issues) findings.push(finding('warning', 'INCONSISTENT_FUNNEL', `${r.id}: ${i}`));

  const comparable = !mixedCurrency && !mixedPeriod;
  let ordered = rows;
  if (sortBy && comparable) {
    const val = (r) => { const v = sortBy in r.metrics ? r.metrics[sortBy] : r.counts[sortBy]; return v === UNKNOWN || v === NA ? null : Number(v); };
    const dir = sortBy === 'cac' || sortBy === 'acquisitionCost' ? 1 : -1;
    ordered = [...rows].sort((a, b) => {
      const x = val(a), y = val(b);
      if (x === null || y === null) return (x === null) - (y === null);
      return (x - y) * dir || (a.id < b.id ? -1 : 1);
    });
  }
  return envelope(
    findings.length || rows.some((r) => r.missing.length) ? 'partial' : 'ok',
    { currency, comparable, sortedBy: comparable ? sortBy : null, channels: ordered.map(publicCampaign), actionPlan: plan(ordered.flatMap((r) => campaignPlan(r).map((a) => [a.code, `${r.id}: ${a.action}`]))).slice(0, 10) },
    findings,
    ['No totals are produced, to avoid double-counting overlapping attribution.', 'Sorting: CAC and acquisition cost ascending, all others descending; UNKNOWN and N/A last.'],
    [...BASE_LIMITS, 'Organic and partner channels are not assumed to be free.'],
  );
});

// --- text rendering (shared by CLI and browser export)
const clean = (v) => String(v).replace(/[\u0000-\u001f\u007f-\u009f‪-‮⁦-⁩]/g, ' ');
const mdSafe = (v) => clean(v).replace(/[\\`*_[\]<>|#]/g, '\\$&');
function lines(value, indent, esc, out) {
  for (const [k, v] of Object.entries(value)) {
    const key = Array.isArray(value) ? '' : `${esc(k)}: `;
    if (v !== null && typeof v === 'object') { out.push(`${indent}- ${key}`.trimEnd()); lines(v, `${indent}  `, esc, out); }
    else out.push(`${indent}- ${key}${esc(v)}`);
  }
}
function render(env, esc) {
  const out = [`# Attention Cost Analyzer — ${env.status}`];
  for (const s of ['results', 'findings', 'assumptions', 'limitations']) {
    out.push('', `## ${s}`);
    lines(env[s], '', esc, out);
  }
  return out.join('\n') + '\n';
}
export const toMarkdown = (env) => render(env, mdSafe);
export const toText = (env) => render(env, clean);
