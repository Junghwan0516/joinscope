#!/usr/bin/env node
"use strict";
const fs = require("node:fs"),
  E = require("./web/engine.js");
function main(args) {
  if (args.includes("--help") || args.length === 0) {
    console.log(
      "JoinScope\n\nnode cli.cjs left.csv right.csv --left-key id --right-key customer_id [--amount amount] [--join left|inner|right|full] [--report evidence.html] [--json evidence.json]\nRepeat key flags for composite keys (in matching order). Files are UTF-8 CSV. Existing outputs are never overwritten.",
    );
    return;
  }
  const [lp, rp, ...flags] = args;
  if (!lp || !rp) throw Error("Provide two CSV paths. Use --help for usage.");
  const opts = { leftKeys: [], rightKeys: [], type: "left", measure: "" };
  let reportPath, jsonPath;
  for (let i = 0; i < flags.length; i += 2) {
    const f = flags[i],
      v = flags[i + 1];
    if (!v || v.startsWith("--")) throw Error("Missing value for " + f);
    if (f === "--left-key") opts.leftKeys.push(v);
    else if (f === "--right-key") opts.rightKeys.push(v);
    else if (f === "--amount") opts.measure = v;
    else if (f === "--join") opts.type = v;
    else if (f === "--report") reportPath = v;
    else if (f === "--json") jsonPath = v;
    else throw Error("Unknown option " + f);
  }
  for (const p of [lp, rp])
    if (fs.statSync(p).size > E.limits.MAX_BYTES)
      throw Error("Each CSV must be 10 MB or smaller.");
  for (const p of [reportPath, jsonPath].filter(Boolean))
    if (fs.existsSync(p)) throw Error("Output exists; choose a new path: " + p);
  const r = E.audit(
    E.parseCSV(fs.readFileSync(lp, "utf8")),
    E.parseCSV(fs.readFileSync(rp, "utf8")),
    opts,
  );
  if (reportPath) fs.writeFileSync(reportPath, E.report(r), { flag: "wx" });
  if (jsonPath)
    fs.writeFileSync(jsonPath, JSON.stringify(r, null, 2) + "\n", {
      flag: "wx",
    });
  console.log(
    JSON.stringify(
      {
        leftRows: r.leftRows,
        rightRows: r.rightRows,
        outputRows: r.outputRows,
        extraLeftCopies: r.extraLeftCopies,
        unmatchedLeft: r.unmatchedLeft,
        unmatchedRight: r.unmatchedRight,
        amount: r.amount,
      },
      null,
      2,
    ),
  );
}
try {
  main(process.argv.slice(2));
} catch (e) {
  console.error("JoinScope: " + e.message);
  process.exitCode = 1;
}
