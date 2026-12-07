<div align="center">

# JoinScope

### Your JOIN changed the total. Find the rows behind it.

**Audit two CSVs. Trace repeated matches. Export the evidence.**

[**Try the +30% demo**](https://junghwan0516.github.io/joinscope/) · [한국어](README.ko.md) · [Download v0.1.0](https://github.com/Junghwan0516/joinscope/releases/tag/v0.1.0) · [How joins are counted](docs/semantics.md)

Browser-local · No runtime dependencies · Exact decimal sums · MIT

</div>

[![Actual JoinScope walkthrough: LEFT JOIN total 1,300, duplicate source rows, INNER JOIN total 1,200 and investigation SQL](docs/demo.gif)](https://junghwan0516.github.io/joinscope/)

*Actual screenshots from the public demo, assembled into a short walkthrough. The bundled orders and customers are fictional. [Static overview](docs/demo.png) · [Capture details](docs/demo-capture.md).*

## The query ran. The total is still wrong.

You join orders to a customer export. Everything executes successfully. Then the order total jumps from **1,000 to 1,300**.

JoinScope shows why: customer `C-01` appears twice on the right, so its two orders become four matched rows. It separates the **300 duplication contribution** from amounts excluded by the join, then gives you source row numbers, values and a portable report.

Multiplicity is not automatically an error. The tool explains how your selected join behaves so you can check it against the grain you intended.

## Try it in 30 seconds

1. [Open the live demo](https://junghwan0516.github.io/joinscope/). The sample audit runs immediately.
2. Select `C-01` to inspect its two orders and two customer records.
3. Switch from **LEFT JOIN** to **INNER JOIN** and click **Inspect join**. The result becomes **1,200**: 300 is added by duplication, while an unmatched order worth 100 is excluded.
4. Download the evidence report, or open your own CSVs and select the keys and left-side amount to audit.

No account, data upload or API key is required. Actual CSV data is processed in a browser worker; the app does not send it to a server.

## What it does

| Capability | Behavior |
| --- | --- |
| Join audit | INNER, LEFT, RIGHT and FULL OUTER equijoins |
| Exact key matching | Single or composite text keys; no trimming, fuzzy matching or numeric coercion |
| Row accounting | Matched pairs, unmatched rows and extra copies of left-side rows |
| Amount accounting | Original amount − excluded amount + duplication contribution = joined amount |
| Source evidence | Key multiplicity, source CSV row numbers and up to eight sample rows per side |
| Result preview | Up to 100 output rows, including explicit missing-side NULLs |
| Portable report | Self-contained HTML with summary, key evidence, example source rows and SQL templates |
| Developer workflow | The same engine runs in the browser and in the Node CLI |
| Bounded execution | Counts even a large fan-out without constructing its full output table |

A test fixture with 100,000 identical keys on each side has **10 billion** matching pairs. The engine computes the count and exact amount while returning only a bounded preview. That test validates counting behavior; it is not a promise of a specific browser latency or memory footprint.

## Command line

Node.js 20 or later. No `npm install` needed:

```sh
node cli.cjs examples/orders.csv examples/customers.csv \
  --left-key customer_id --right-key customer_id \
  --amount amount --join left --report evidence.html
```

For composite keys, repeat the key flags in matching order:

```sh
node cli.cjs orders.csv customers.csv \
  --left-key tenant_id --left-key customer_id \
  --right-key tenant_id --right-key id \
  --amount amount --json evidence.json
```

Omit `--amount` for a row-count audit. CLI output files are never overwritten. JSON and HTML outputs contain key values and sample source records; treat them as data-bearing files.

## Run locally

```sh
npm run dev
# Open http://127.0.0.1:4173/
```

The development server uses Node's standard library and binds only to localhost. The browser app must be served over HTTP(S) so its worker can run; opening `web/index.html` through `file://` is not supported. Exported HTML reports do work offline.

## Matching and arithmetic rules

- UTF-8 comma-delimited CSV with one header row. BOM, quoted commas, embedded newlines, escaped quotes and trailing empty fields are supported.
- Column names are case-sensitive, unique and nonblank. Malformed rows are rejected. Blank lines are not silently discarded.
- Keys are exact strings: `001`, `1`, ` x` and `x` differ. Empty key components never match, including another empty component. The literal string `NULL` is ordinary text.
- A key with `L` left rows and `R` right rows produces `L × R` matched pairs. Join type determines which unmatched rows are retained.
- Select a left-side amount explicitly. Values must be signed plain decimals with at most six decimal places and 30 digits; currency signs, thousands separators and exponents are rejected. Empty amounts are ignored and counted.
- Sums use scaled integers rather than binary floating point. Percent change is approximate, truncated to three decimal places internally, and shown only when the original amount is positive. Exact signed amount differences remain available for zero or negative totals.
- SQL is an investigation template for text columns, not a database connection. Database collations and type coercions may produce different matches.

[Detailed accounting and examples](docs/semantics.md)

## Privacy and limits

Imported data stays in browser memory. There are no analytics, remote fonts, database connections, LLM calls or application data requests. The host serves static application assets and may retain ordinary website access logs. The source can also be run locally.

The first version accepts up to **10 MB, 100,000 data rows and 200 columns per input**. It reads the files in memory. Wide data and long strings still consume memory even when the join output is not materialized. Key inspection returns the top 200 nonblank key groups ordered by extra left copies; previews and reports are deliberately bounded. Counts and sums include every input row.

This is not an arbitrary SQL runner, relational database or automatic duplicate cleaner. It does not support inequality joins, database credentials, Excel, Parquet, right-side amount auditing or automatic business-rule fixes. JSON reports include the bounded audit result, not the complete joined dataset.

## Tests

```sh
npm test
```

The suite checks demo accounting, all four joins, exact decimal arithmetic, null-key and composite-key behavior, malformed CSV, escaping in reports and SQL identifiers, and bounded large fan-outs. A deterministic set of randomized inputs is compared against an independent nested-loop join oracle.

## Deploy the demo for free

The included workflow tests the code and publishes only `web/` to GitHub Pages. Set **Settings → Pages → Source → GitHub Actions** on a public repository, then push to `main` or run the workflow manually.

There is no backend, database or paid API in this design. Hosting remains subject to GitHub Pages' free-service limits; this is not an unlimited-traffic guarantee. Never add real user CSVs or sensitive evidence reports to the public repository.

## Contributing

Useful next contributions: browser-specific bug reports, CSV edge cases, accessible large-table exploration and right-side measure audits. Include a small synthetic example, expected row counts and expected amount accounting. Please do not attach confidential data. See [contributing](CONTRIBUTING.md).

If JoinScope helps explain a real discrepancy, a star makes the project easier for others to find.

## License

[MIT](LICENSE). The bundled demo data is fictional.
