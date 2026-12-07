# Launch notes

## Product claim

Trace the rows behind a changed JOIN total. The first demo illustrates an order total of 1,000 becoming 1,300 because one customer key matches twice. It also distinguishes the 1,200 INNER JOIN result after a 100 unmatched order is excluded.

## Ready-to-share description

JoinScope is a free, browser-local CSV join audit tool. Drop two exports, choose keys and a left-side amount, and inspect which matching keys multiply rows or exclude amounts. It produces exact decimal accounting, source-row evidence and a self-contained HTML report. No account, CSV upload or API key is required.

## Distribution checklist

Verify the public demo and tests, include the actual browser walkthrough in the README, and keep the first useful interaction available without installation. Ask early users whether the report explains a real discrepancy. Collect small synthetic bug examples before extending features. Share only in communities where project promotion is allowed; do not send unsolicited messages or trade stars.

## Published on 2026-12-07

- [Public browser demo](https://junghwan0516.github.io/joinscope/) and English/Korean README.
- JoinScope pinned on the [maintainer profile](https://github.com/Junghwan0516).
- [Actual four-step demo GIF](demo.gif), with [capture details](demo-capture.md).
- [v0.1.0 release](https://github.com/Junghwan0516/joinscope/releases/tag/v0.1.0), including GitHub-generated source ZIP/TAR downloads.
- [Release CI](https://github.com/Junghwan0516/joinscope/actions/runs/47766849262) passed all 16 tests and deployed Pages.
- [AwesomeCSV proposal #227](https://github.com/secretGeek/AwesomeCSV/pull/227) submitted as a **draft**, following the workspace default for new PRs. It adds one Tools entry in README and CSV metadata. The description discloses that the submitter maintains JoinScope. It is not yet ready for review or accepted into the list.

The CSV-specific AwesomeCSV list was selected for relevance after reading its contribution guidelines and code of conduct. No mass submissions, unsolicited messages, star exchanges, paid promotion, or adoption claims were made. Stars and inclusion are not guaranteed.

## Next feedback to collect

Ask users whether the source-row evidence explains their discrepancy and whether exact string-key matching fits their exports. Track reproducible issues using synthetic data. Measure stars, referrals and substantive issues over time without adding analytics to uploaded CSV processing.
