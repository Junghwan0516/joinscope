# Contributing

Run `npm test` with Node.js 20 or later. No dependency installation is required. Run `npm run dev` to serve the browser application.

For a bug report, provide a small synthetic left CSV, right CSV, selected keys, join type, amount column and expected output. Do not include credentials, customer data or private evidence reports.

Keep arithmetic and matching logic in `web/engine.js`, independent of the DOM. Add a meaningful regression example or independent-oracle case when changing join semantics. Preserve exact decimal accounting, bounded output, null-key behavior and escaped report rendering.

The app is browser-local. Do not add telemetry, external font requests, paid APIs or background uploads. Propose large features in an issue before changing the input contract.
