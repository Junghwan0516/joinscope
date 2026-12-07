# Changelog

## 0.1.0 — 2026-12-07

First public release of JoinScope.

- Browser-local INNER, LEFT, RIGHT and FULL OUTER CSV join audits.
- Single and composite text keys with explicit blank-key handling.
- Exact left-side decimal sums and separate duplication/exclusion accounting.
- Source row evidence, bounded JOIN previews and SQL investigation templates.
- Self-contained offline HTML reports and a dependency-free Node CLI.
- Immediate +30% fictional demo, actual-screen GIF and English/Korean documentation.
- Sixteen tests, including an independent nested-loop oracle and a bounded 10-billion-pair fixture.

Inputs are limited to 10 MB, 100,000 rows and 200 columns per side. Inspection and report samples are bounded; aggregate counts and sums include all accepted rows. This release does not connect to databases, execute arbitrary SQL or choose business-rule fixes.
