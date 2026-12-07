# What does attention actually cost? A worked example

*PhynixClub Explore. All figures below are synthetic.*

A newsletter sponsorship delivers 200,000 impressions. That number is not 200,000 people, and it is not value. Follow it down the funnel:

| Stage | Count | Rate |
|---|---|---|
| Impressions | 200,000 | |
| Clicks | 4,000 | 2.00% CTR |
| Visits | 3,600 | |
| Signups | 450 | 12.50% of visits |
| Paying customers | 54 | 12.00% of signups |

The ad cost $1,500, but content ($400) and distribution ($100) count too: $2,000 in total.

- **CAC:** $37.04
- **ROAS:** 3.24 (revenue $4,860 against ad spend only)
- **Contribution at 75% margin:** $1,645
- **Acquisition ROI:** 82.25%

ROAS looks stronger than ROI because it ignores margin and non-ad costs. And contribution is still not profit: overhead has not been paid.

## Three questions to ask your own data

1. Did you count every acquisition cost, including your "free" organic content?
2. Is revenue attributed the same way, over the same period, in each channel?
3. At what paid conversion do you stop covering costs?

## Try it

    node bin/attention.mjs inspect examples/campaign.json

One campaign cannot show causation or predict the next one. Test small, measure, repeat.

[Repository](https://github.com/mr-arbab/attention-cost-analyzer) · [Online analyzer](https://mr-arbab.github.io/attention-cost-analyzer/) · [Agent Skill](https://www.skills.sh/mr-arbab/attention-cost-analyzer/attention-cost-analyzer) · [Published Explore resource](https://joinphynixclub.com/explore/p/ddd57b05-cbac-4aa7-bc25-c29b56977d5a)
