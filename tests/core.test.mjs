import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { inspect, simulate, compare, breakeven, toMarkdown, toText } from '../docs/core.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const load = (n) => JSON.parse(readFileSync(`${root}examples/${n}.json`, 'utf8'));
const campaign = (o = {}) => ({ currency: 'USD', campaign: { ...load('campaign').campaign, ...o } });

test('golden A', () => {
  const p = simulate(load('scenario')).results.projection;
  assert.deepEqual([p.signups, p.payingCustomers, p.firstPaymentReceipts, p.cac, p.contribution, p.acquisitionRoiPct], [20000, 2000, '58000.00', '2.50', '41400.00', '828.00']);
  assert.equal(p.normalizedInitialMrr, 'N/A');
});
test('golden B: allocation, receipts vs MRR vs run rate', () => {
  const p = simulate(load('subscription')).results.projection;
  assert.deepEqual([p.monthlySubscribers, p.annualSubscribers, p.firstPaymentReceipts, p.normalizedInitialMrr, p.annualizedRunRate], [600, 400, '27600.00', '13300.00', '159600.00']);
});
test('allocation rounding keeps total', () => {
  const p = simulate({ currency: 'USD', assumptions: { payingCustomers: 3, monthlySharePct: 50, monthlyPrice: '0.10', annualPrice: '0.20' } }).results.projection;
  assert.deepEqual([p.monthlySubscribers, p.annualSubscribers, p.firstPaymentReceipts, p.normalizedInitialMrr], [2, 1, '0.40', '0.22']);
});
test('content funnel', () => {
  const p = simulate({ currency: 'USD', assumptions: { contentAssets: 10, impressionsPerAsset: 1000, ctrPct: 3, clickToVisitPct: 90, signupRatePct: 10, paidRatePct: 10 } }).results.projection;
  assert.deepEqual([p.impressions, p.clicks, p.visits, p.signups, p.payingCustomers], [10000, 300, 270, 27, 2]);
});
test('campaign CAC, ROAS, ROI and funnel', () => {
  const r = inspect(campaign());
  const m = r.results.campaign.metrics;
  assert.equal(r.status, 'ok');
  assert.deepEqual([m.acquisitionCost, m.ctrPct, m.cac, m.roas, m.contribution, m.acquisitionRoiPct, m.signupToPaidPct, m.revenuePer1000Impressions],
    ['2000.00', '2.00', '37.04', '3.24', '1645.00', '82.25', '12.00', '24.30']);
});
test('missing and zero denominators', () => {
  const m = inspect(campaign({ newCustomers: 0, advertisingSpend: 0, otherCost: null })).results.campaign.metrics;
  assert.deepEqual([m.acquisitionCost, m.cac, m.roas, m.contribution], ['UNKNOWN', 'UNKNOWN', 'N/A', 'UNKNOWN']);
  assert.equal(inspect(campaign({ newCustomers: 0 })).results.campaign.metrics.cac, 'N/A');
});
test('exact arithmetic', () => {
  assert.equal(inspect(campaign({ advertisingSpend: 0.1, contentCost: 0.2, distributionCost: 0, otherCost: 0 })).results.campaign.metrics.acquisitionCost, '0.30');
});
test('inconsistent funnel is reported', () => {
  const r = inspect(campaign({ signups: 5000 }));
  assert.equal(r.status, 'partial');
  assert.ok(r.findings.some((f) => f.code === 'INCONSISTENT_FUNNEL'));
});
test('compare sorts, and refuses incompatible data', () => {
  const input = load('channels');
  assert.deepEqual(compare(input).results.channels.map((c) => c.id), ['syn-partner', 'syn-organic', 'syn-paid']);
  input.channels[1].currency = 'EUR';
  input.channels[2].periodEnd = '2026-12-01';
  delete input.channels[0].attribution;
  const r = compare(input);
  assert.equal(r.results.comparable, false);
  assert.equal(r.results.sortedBy, null);
  for (const code of ['MIXED_CURRENCIES', 'INCOMPATIBLE_PERIODS', 'MISSING_ATTRIBUTION']) assert.ok(r.findings.some((f) => f.code === code), code);
  assert.equal(compare({ currency: 'USD', channels: Array(21).fill(input.channels[0]) }).status, 'invalid');
});
test('break-even', () => {
  const r = breakeven(load('scenario')).results;
  assert.deepEqual([r.breakEvenCustomers, r.breakEvenSignupToPaidPct, r.maxAffordableCac, r.maxAffordableBudget, r.requiredVisits], [216, '1.08', '23.20', '46400.00', 10800]);
  const zero = breakeven({ currency: 'USD', assumptions: { visits: 10, signupRatePct: 10, paidRatePct: 10, firstPurchase: 5, contributionMarginPct: 0, acquisitionCost: 1 } }).results;
  assert.deepEqual([zero.breakEvenCustomers, zero.requiredVisits], ['N/A', 'N/A']);
});
test('sensitivity and scenarios', () => {
  const r = breakeven(load('scenario')).results;
  const at = (lever, c) => r.sensitivity.find((s) => s.lever === lever && s.changePct === c).contribution;
  assert.deepEqual([at('price', 10), at('paidConversion', -20), at('acquisitionCost', 20)], ['46040.00', '32120.00', '40400.00']);
  assert.deepEqual(simulate(load('scenario')).results.scenarios.map((s) => s.payingCustomers), [500, 2000, 3000]);
});
test('invalid input', () => {
  for (const bad of [null, {}, campaign({ clicks: -1 }), campaign({ clicks: 1.5 }), campaign({ revenue: Infinity }), campaign({ contributionMarginPct: 101 }), campaign({ periodStart: '2026-02-31' })]) assert.equal(inspect(bad).status, 'invalid');
  assert.equal(simulate({ currency: 'USD', assumptions: { monthlyPrice: 5 } }).status, 'invalid');
});
test('deterministic, serializable, schema 1.0', () => {
  for (const [fn, n] of [[inspect, 'campaign'], [simulate, 'scenario'], [compare, 'channels'], [breakeven, 'scenario']]) {
    const a = fn(load(n));
    assert.deepEqual(JSON.parse(JSON.stringify(a)), a);
    assert.deepEqual(fn(load(n)), a);
    assert.deepEqual(Object.keys(a), ['schemaVersion', 'moduleId', 'status', 'results', 'findings', 'assumptions', 'limitations']);
    assert.equal(a.schemaVersion, '1.0');
  }
});
test('untrusted content stays inert', () => {
  const r = inspect(campaign({ channel: '<img src=x>\u001b[31m' }));
  assert.ok(!toText(r).includes('\u001b'));
  assert.ok(!/(?<!\\)<img/.test(toMarkdown(r)));
  const app = readFileSync(`${root}docs/app.mjs`, 'utf8');
  assert.ok(!/innerHTML|insertAdjacentHTML|eval\(|fetch\(|localStorage/.test(app));
});
test('CLI', () => {
  const run = (...a) => execFileSync(process.execPath, ['bin/attention.mjs', ...a], { cwd: root, encoding: 'utf8' });
  assert.equal(JSON.parse(run('inspect', 'examples/campaign.json', '--json')).moduleId, 'attention-cost-analyzer');
  assert.match(run('--help'), /Usage/);
  assert.equal(spawnSync(process.execPath, ['bin/attention.mjs', 'nope'], { cwd: root }).status, 2);
});
