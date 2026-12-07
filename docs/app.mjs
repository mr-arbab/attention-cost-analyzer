import { inspect, simulate, compare, breakeven, toMarkdown, SORT_KEYS } from './core.mjs';

const $ = (id) => document.getElementById(id);
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text !== undefined) e.textContent = text; if (cls) e.className = cls; return e; };
const label = (k) => k.replace(/Pct$/, ' %').replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/^./, (c) => c.toUpperCase());

const CAMPAIGN = ['id', 'channel', 'type', 'attribution', 'periodStart', 'periodEnd', 'impressions', 'clicks', 'visits', 'uniqueVisitors', 'signups', 'newCustomers', 'revenue', 'advertisingSpend', 'contentCost', 'distributionCost', 'otherCost', 'contributionMarginPct'];
const SCENARIO = ['visits', 'contentAssets', 'impressionsPerAsset', 'ctrPct', 'clickToVisitPct', 'payingCustomers', 'signupRatePct', 'paidRatePct', 'firstPurchase', 'monthlyPrice', 'annualPrice', 'monthlySharePct', 'acquisitionCost', 'contributionMarginPct'];
const THREE = ['signupRatePct', 'paidRatePct', 'acquisitionCost'];
const NAMES = ['conservative', 'base', 'aggressive'];

function field(form, name, text) {
  const l = el('label', text), i = el('input');
  i.name = name; i.autocomplete = 'off';
  if (/^period/.test(name)) i.placeholder = 'YYYY-MM-DD';
  l.append(i); form.append(l);
}
CAMPAIGN.forEach((k) => field($('campaign'), k, label(k)));
SCENARIO.forEach((k) => field($('scenario'), k, label(k)));
for (const n of NAMES) {
  const set = el('fieldset');
  set.append(el('legend', label(n)));
  THREE.forEach((k) => field(set, `${n}.${k}`, label(k)));
  $('three').append(set);
}
for (const k of ['', ...SORT_KEYS]) { const o = el('option', k ? label(k) : 'Input order'); o.value = k; $('sort').append(o); }

const values = (form) => Object.fromEntries([...new FormData(form)].filter(([, v]) => v.trim() !== '').map(([k, v]) => [k, v.trim()]));

function table(head, rows) {
  const wrap = el('div', undefined, 'scroll'), t = el('table'), h = el('tr');
  head.forEach((x) => h.append(el('th', x)));
  t.append(h);
  for (const r of rows) { const tr = el('tr'); r.forEach((x) => tr.append(el('td', String(x)))); t.append(tr); }
  wrap.append(t);
  return wrap;
}
const kv = (o) => table(['Metric', 'Value'], Object.entries(o).filter(([, v]) => typeof v !== 'object').map(([k, v]) => [label(k), v]));
const notes = (env) => {
  const d = el('div');
  for (const f of env.findings) d.append(el('p', `${f.severity.toUpperCase()}: ${f.message}`, 'warn'));
  if (env.limitations.length) {
    const det = el('details'), ul = el('ul');
    det.append(el('summary', 'Assumptions and limitations'));
    [...env.assumptions, ...env.limitations].forEach((x) => ul.append(el('li', x)));
    det.append(ul); d.append(det);
  }
  return d;
};

let report = {};
function update() {
  const currency = $('currency').value.trim();
  const c = values($('campaign')), s = values($('scenario')), t = values($('three'));
  const scenarios = Object.fromEntries(NAMES.map((n) => [n, Object.fromEntries(THREE.filter((k) => t[`${n}.${k}`] !== undefined).map((k) => [k, t[`${n}.${k}`]]))]));
  report = {};
  const outputs = ['campaign-out', 'funnel', 'scenario-out', 'three-out', 'breakeven-out', 'channels-out', 'plan'];
  outputs.forEach((id) => $(id).replaceChildren());

  if (Object.keys(c).length) {
    const r = (report.inspect = inspect({ currency, campaign: c }));
    if (r.results.campaign) $('campaign-out').append(kv(r.results.campaign.metrics));
    $('campaign-out').append(notes(r));
  }
  if (Object.keys(s).length) {
    const input = { currency, assumptions: s, scenarios };
    const r = (report.simulate = simulate(input));
    const b = (report.breakeven = breakeven(input));
    if (r.status !== 'invalid') {
      const p = r.results.projection;
      const stages = ['impressions', 'clicks', 'visits', 'signups', 'payingCustomers'].filter((k) => typeof p[k] === 'number');
      const max = Math.max(1, ...stages.map((k) => p[k]));
      for (const k of stages) {
        const row = el('div', undefined, 'stage'), bar = el('progress');
        bar.max = max; bar.value = p[k];
        row.append(el('span', `${label(k)}: ${p[k].toLocaleString('en-US')}`), bar);
        $('funnel').append(row);
      }
      $('scenario-out').append(kv(p));
      const keys = ['payingCustomers', 'firstPaymentReceipts', 'normalizedInitialMrr', 'annualizedRunRate', 'cac', 'contribution', 'acquisitionRoiPct'];
      $('three-out').append(table(['Metric', ...r.results.scenarios.map((x) => label(x.name))], keys.map((k) => [label(k), ...r.results.scenarios.map((x) => x[k])])));
    }
    $('scenario-out').append(notes(r));
    if (b.status !== 'invalid') {
      $('breakeven-out').append(kv(b.results), table(['Lever', 'Change %', 'Contribution'], b.results.sensitivity.map((x) => [label(x.lever), x.changePct, x.contribution])));
    }
    $('breakeven-out').append(notes(b));
  }
  const raw = $('channels').value.trim();
  if (raw) {
    try {
      const channels = JSON.parse(raw);
      const r = (report.compare = compare({ currency, channels, sortBy: $('sort').value }));
      if (r.results.channels) {
        const cols = ['acquisitionCost', 'visits', 'newCustomers', 'cac', 'revenue', 'revenuePerVisit', 'roas', 'contribution', 'acquisitionRoiPct'];
        $('channels-out').append(table(['Channel', 'Type', 'Currency', ...cols.map(label)], r.results.channels.map((x) => [`${x.channel} (${x.id})`, x.type, x.currency, ...cols.map((k) => (k in x.metrics ? x.metrics[k] : x.counts[k]))])));
      }
      $('channels-out').append(notes(r));
    } catch (e) {
      if (!(e instanceof SyntaxError)) throw e;
      $('channels-out').append(el('p', 'Channels: invalid JSON.', 'warn'));
    }
  }
  for (const [name, key] of [['Campaign', 'inspect'], ['Scenario', 'simulate'], ['Channels', 'compare']]) {
    const items = report[key]?.results.actionPlan;
    if (!items?.length) continue;
    const ol = el('ol');
    items.forEach((a) => ol.append(el('li', a.action)));
    $('plan').append(el('h3', name), ol);
  }
}

const fill = (form, data) => { for (const i of form.querySelectorAll('input')) i.value = data[i.name] ?? ''; };
$('demo').addEventListener('click', () => {
  $('currency').value = 'USD';
  fill($('campaign'), { id: 'syn-launch-01', channel: 'Newsletter sponsorship (synthetic)', type: 'paid', attribution: 'last-click', periodStart: '2026-11-01', periodEnd: '2026-11-30', impressions: 200000, clicks: 4000, visits: 3600, uniqueVisitors: 3100, signups: 450, newCustomers: 54, revenue: 4860, advertisingSpend: 1500, contentCost: 400, distributionCost: 100, otherCost: 0, contributionMarginPct: 75 });
  fill($('scenario'), { visits: 100000, signupRatePct: 20, paidRatePct: 10, monthlyPrice: 20, annualPrice: 39, monthlySharePct: 60, acquisitionCost: 5000, contributionMarginPct: 80 });
  fill($('three'), { 'conservative.signupRatePct': 10, 'conservative.paidRatePct': 5, 'aggressive.signupRatePct': 25, 'aggressive.paidRatePct': 12 });
  const base = { attribution: 'last-click', periodStart: '2026-11-01', periodEnd: '2026-11-30', contributionMarginPct: 75, distributionCost: 0 };
  $('channels').value = JSON.stringify([
    { ...base, id: 'syn-organic', channel: 'Organic video', type: 'organic', visits: 5500, newCustomers: 48, revenue: 3840, advertisingSpend: 0, contentCost: 1800, otherCost: 0 },
    { ...base, id: 'syn-paid', channel: 'Search ads', type: 'paid', visits: 2800, newCustomers: 42, revenue: 3780, advertisingSpend: 2400, contentCost: 200, otherCost: 0 },
    { ...base, id: 'syn-partner', channel: 'Partner referral', type: 'partner', visits: 1500, newCustomers: 36, revenue: 3240, advertisingSpend: 0, contentCost: 150, otherCost: 810 },
  ], null, 2);
  update();
});
document.querySelector('main').addEventListener('input', update);
$('currency').addEventListener('input', update);
document.querySelectorAll('form').forEach((f) => f.addEventListener('submit', (e) => e.preventDefault()));

document.querySelectorAll('[data-export]').forEach((b) => b.addEventListener('click', async () => {
  const [format, copy] = b.dataset.export.split('-');
  const say = (m) => { $('export-status').textContent = m; };
  if (!Object.keys(report).length) return say('Nothing to export yet.');
  const body = format === 'json' ? JSON.stringify(report, null, 2) : Object.entries(report).map(([k, v]) => `<!-- ${k} -->\n${toMarkdown(v)}`).join('\n');
  if (copy) {
    try { await navigator.clipboard.writeText(body); say('Copied.'); } catch { say('Copy blocked by the browser; use download.'); }
    return;
  }
  const a = el('a');
  a.href = URL.createObjectURL(new Blob([body], { type: format === 'json' ? 'application/json' : 'text/markdown' }));
  a.download = `attention-report.${format}`;
  a.click();
  URL.revokeObjectURL(a.href);
  say('Download started.');
}));
