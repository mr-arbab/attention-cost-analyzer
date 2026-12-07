# Attention Cost Analyzer

Understand the economics of attention. A [PhynixClub](https://joinphynixclub.com) toolkit. Node 20+, zero dependencies, offline.

## Quick start

    node bin/attention.mjs inspect examples/campaign.json
    node bin/attention.mjs simulate examples/scenario.json
    node bin/attention.mjs compare examples/channels.json
    node bin/attention.mjs breakeven examples/scenario.json
    npm test

Add `--json` for the schema 1.0 envelope; `--help` for usage. Browser app: `python3 -m http.server -d docs 8000`, then open http://localhost:8000 (ES modules do not load from `file://`).

## Formulas

| Metric | Formula |
|---|---|
| Acquisition cost | advertising + content + distribution + other |
| CTR | clicks / impressions |
| Cost per click / visit / signup | acquisition cost / clicks, visits, signups |
| CAC | acquisition cost / new paying customers |
| Conversions | signups / visits; customers / signups; customers / visits |
| Revenue per visit | attributed revenue / visits |
| Revenue per 1,000 impressions | revenue / impressions × 1000 |
| ROAS | attributed revenue / advertising spend |
| Contribution | revenue × margin − acquisition cost |
| Acquisition ROI | contribution / acquisition cost |
| Normalized initial MRR | monthly subs × monthly price + annual subs × annual price / 12 |
| Annualized run rate | MRR × 12 |
| Break-even customers | ceil(cost / (price × margin)) |
| Break-even signup-to-paid | cost / (price × margin × signups) |
| Max affordable CAC | price × margin (first payment) |
| Max affordable budget | price × margin × projected customers |
| Required visits | ceil(ceil(break-even customers / paid rate) / signup rate) |

## Examples (synthetic)

- `scenario.json`: 100,000 visits → 20,000 signups → 2,000 customers; receipts $58,000; CAC $2.50; contribution $41,400; ROI 828%; break-even 216 customers.
- `subscription.json`: 1,000 subscribers → 600 monthly, 400 annual; first-payment receipts $27,600; MRR $13,300; run rate $159,600.
- `campaign.json`: cost $2,000; CAC $37.04; ROAS 3.24; contribution $1,645; ROI 82.25%.

## Precision and rounding

- Exact BigInt rational arithmetic. Inputs: numbers or decimal strings, up to 15 integer and 6 fraction digits.
- Money and ratios are output as 2-decimal strings, rounded half away from zero. `Pct` values are 0–100. ROAS is a multiple.
- Funnel stages round down to whole people. Monthly subscribers round half-up; annual is the remainder.
- Affordable CAC and budget round down to the cent.
- `UNKNOWN`: input missing. `N/A`: ratio undefined or not applicable.

## Assumptions and limitations

- One declared currency per dataset; no exchange rates. Mixed currencies or periods are never ranked or summed.
- All four cost fields must be supplied (use 0 only when truly zero); organic is not assumed free.
- Attribution is as supplied and does not establish causation. Impressions are not unique people.
- Scenarios exclude churn, renewals, refunds and timing. Receipts, MRR, run rate, attributed revenue and contribution are distinct; none is net profit.
- No revenue or growth is promised. No valuation or investment returns.

## Public release

- [Repository](https://github.com/mr-arbab/attention-cost-analyzer)
- [Online analyzer](https://mr-arbab.github.io/attention-cost-analyzer/)
- [Agent Skill](https://www.skills.sh/mr-arbab/attention-cost-analyzer/attention-cost-analyzer)
- [PhynixClub Explore resource](https://joinphynixclub.com/explore/p/ddd57b05-cbac-4aa7-bc25-c29b56977d5a)
