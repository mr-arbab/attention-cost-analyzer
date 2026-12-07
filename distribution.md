# Release checklist

- [ ] `npm test` passes on Node 20+
- [ ] Four CLI commands run on the examples
- [ ] Browser: demo loads, all sections render, invalid input is readable
- [ ] Browser: copy and download Markdown/JSON work
- [ ] Browser: no network requests during analysis, no console or CSP errors
- [ ] Browser: mobile width and keyboard navigation
- [ ] Versions match in package.json and module.json
- [ ] No secrets or real customer data committed
- [ ] Publish only with owner approval; record URLs only after verifying them

- Browser verification covered the synthetic demo, both golden scenarios, channel compatibility, invalid inputs, export generation, and console errors.
- Node 26 passed 15 offline tests and all four CLI examples. Node 20 remains unverified.
- Public Explore access, Sitemap inclusion, and RSS inclusion were verified without credentials.

## Public release

- [Repository](https://github.com/mr-arbab/attention-cost-analyzer)
- [Online analyzer](https://mr-arbab.github.io/attention-cost-analyzer/)
- [Agent Skill](https://www.skills.sh/mr-arbab/attention-cost-analyzer/attention-cost-analyzer)
- [PhynixClub Explore resource](https://joinphynixclub.com/explore/p/ddd57b05-cbac-4aa7-bc25-c29b56977d5a)
