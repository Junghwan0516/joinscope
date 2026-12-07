## Your JOIN changed the total. Find the rows behind it.

[Try the live demo](https://junghwan0516.github.io/joinscope/) · [한국어](https://github.com/Junghwan0516/joinscope/blob/v0.1.0/README.ko.md)

JoinScope audits two CSV exports locally, shows which matching keys multiply rows or exclude amounts, and exports the source-row evidence as a standalone HTML report.

![Actual browser walkthrough](https://raw.githubusercontent.com/Junghwan0516/joinscope/v0.1.0/docs/demo.gif)

- Four equijoin types, single/composite text keys and exact left-side decimal sums.
- Distinct accounting for duplicated and excluded amounts, plus source row numbers.
- Bounded previews, SQL investigation templates and a Node CLI with no dependency installation.
- No account, CSV upload, analytics or paid API.

The bundled demo shows 1,000 becoming 1,300 with LEFT JOIN, then 1,200 with INNER JOIN after an unmatched 100 is excluded. Multiplicity may be intentional; JoinScope explains it rather than automatically removing rows.

Download the ZIP, extract it, and run `npm run dev` with Node.js 20 or later. Alternatively use the live demo. Exported HTML reports open offline. The browser application requires HTTP(S).

**Limits:** 10 MB / 100,000 rows / 200 columns per input; text equality and plain decimals up to six places. No database connection, arbitrary SQL runner, or Excel/Parquet import. Reports include key values and sample source records.

MIT licensed. The CI workflow and all 16 tests passed for the release source. See the README for full rules and reproduction commands.
