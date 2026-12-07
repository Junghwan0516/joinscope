/* JoinScope: pure audit engine. No network, DOM or dependency. */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.JoinScope = api;
})(typeof self === "object" ? self : globalThis, function () {
  "use strict";
  const MAX_BYTES = 10 * 1024 * 1024,
    MAX_ROWS = 100000,
    MAX_COLUMNS = 200,
    SCALE = 1000000n;
  function parseCSV(text) {
    if (typeof text !== "string") throw Error("CSV input must be text.");
    if (new TextEncoder().encode(text).length > MAX_BYTES)
      throw Error("Each CSV must be 10 MB or smaller.");
    if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
    const records = [];
    let row = [],
      field = "",
      quoted = false,
      after = false,
      started = false;
    function endField() {
      row.push(field);
      field = "";
      after = false;
      started = false;
      if (row.length > MAX_COLUMNS) throw Error("Maximum 200 columns per CSV.");
    }
    function endRow() {
      endField();
      records.push(row);
      row = [];
      if (records.length > MAX_ROWS + 1)
        throw Error("Maximum 100,000 data rows per CSV.");
    }
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (quoted) {
        if (c === '"') {
          if (text[i + 1] === '"') {
            field += '"';
            i++;
          } else {
            quoted = false;
            after = true;
          }
        } else field += c;
        continue;
      }
      if (after && c !== "," && c !== "\r" && c !== "\n")
        throw Error("Unexpected text after a closing quote.");
      if (c === '"') {
        if (started || field)
          throw Error("Quotes must begin at the start of a field.");
        quoted = true;
        started = true;
      } else if (c === ",") endField();
      else if (c === "\r" || c === "\n") {
        if (c === "\r" && text[i + 1] === "\n") i++;
        endRow();
      } else {
        field += c;
        started = true;
      }
    }
    if (quoted) throw Error("Unclosed quoted field.");
    if (field || row.length || after || started) endRow();
    if (!records.length) throw Error("Add a CSV with a header row.");
    const headers = records.shift();
    if (headers.some((h) => !h.trim()))
      throw Error("Column names must not be empty.");
    if (new Set(headers).size !== headers.length)
      throw Error("Column names must be unique (case-sensitive).");
    records.forEach((r, i) => {
      if (r.length !== headers.length)
        throw Error(
          `Row ${i + 2} has ${r.length} fields; expected ${headers.length}. Blank lines also count as rows.`,
        );
    });
    return { headers, rows: records };
  }
  function decimal(value) {
    const s = value.trim();
    if (!s) return null;
    if (
      !/^[+-]?(?:\d+(?:\.\d{0,6})?|\.\d{1,6})$/.test(s) ||
      s.replace(/[^0-9]/g, "").length > 30
    )
      throw Error(
        `Invalid amount: “${s.slice(0, 50)}”. Use plain decimals, at most 6 decimal places and 30 digits; no currency signs, separators or exponents.`,
      );
    const negative = s[0] === "-",
      body = s.replace(/^[+-]/, "");
    const [whole, fraction = ""] = body.split(".");
    const n = BigInt(whole || "0") * SCALE + BigInt(fraction.padEnd(6, "0"));
    return negative ? -n : n;
  }
  function format(n) {
    const negative = n < 0n;
    if (negative) n = -n;
    const whole = n / SCALE,
      part = (n % SCALE).toString().padStart(6, "0").replace(/0+$/, "");
    return (negative ? "-" : "") + whole.toString() + (part ? "." + part : "");
  }
  function amountRows(table, index) {
    let missing = 0;
    const values = table.rows.map((r, i) => {
      try {
        const v = decimal(r[index]);
        if (v === null) missing++;
        return v;
      } catch (e) {
        throw Error(`Left data row ${i + 1}: ${e.message}`);
      }
    });
    return { values, missing };
  }
  function keys(table, columns) {
    if (!Array.isArray(columns) || !columns.length)
      throw Error("Choose at least one key on each side.");
    if (new Set(columns).size !== columns.length)
      throw Error("A key column cannot be repeated.");
    return columns.map((c) => {
      const i = table.headers.indexOf(c);
      if (i < 0) throw Error(`Column not found: ${c}`);
      return i;
    });
  }
  function keyAt(row, indices) {
    const parts = indices.map((i) => row[i]);
    return parts.some((x) => x === "") ? null : JSON.stringify(parts);
  }
  function quote(s) {
    return '"' + s.replace(/"/g, '""') + '"';
  }
  function sql(options) {
    const kind = options.type.toUpperCase();
    const on = options.leftKeys
      .map(
        (k, i) =>
          `NULLIF(L.${quote(k)}, '') = NULLIF(R.${quote(options.rightKeys[i])}, '')`,
      )
      .join("\n  AND ");
    return `-- Template for text key columns. Empty fields are treated as NULL.\n-- Verify database collation and types before using this against a database.\nSELECT L.*, R.*\nFROM left_table AS L\n${kind === "FULL" ? "FULL OUTER" : kind} JOIN right_table AS R\n  ON ${on};\n\n-- Inspect multiplicity on the right; duplicates can be intentional.\nSELECT ${options.rightKeys.map(quote).join(", ")}, COUNT(*) AS matches_per_key\nFROM right_table\nWHERE ${options.rightKeys.map((k) => `NULLIF(${quote(k)}, '') IS NOT NULL`).join(" AND ")}\nGROUP BY ${options.rightKeys.map(quote).join(", ")}\nHAVING COUNT(*) > 1\nORDER BY matches_per_key DESC;`;
  }
  function audit(left, right, options) {
    if (!["inner", "left", "right", "full"].includes(options.type))
      throw Error("Choose INNER, LEFT, RIGHT or FULL JOIN.");
    const lk = keys(left, options.leftKeys),
      rk = keys(right, options.rightKeys);
    if (lk.length !== rk.length)
      throw Error("Both sides need the same number of key columns.");
    const measureIndex = options.measure
      ? left.headers.indexOf(options.measure)
      : -1;
    if (options.measure && measureIndex < 0)
      throw Error("Selected amount column does not exist.");
    const amounts = measureIndex >= 0 ? amountRows(left, measureIndex) : null;
    const groups = new Map();
    const nullL = [],
      nullR = [];
    function add(table, indices, side, nulls) {
      table.rows.forEach((row, i) => {
        const key = keyAt(row, indices);
        if (key === null) {
          nulls.push(i);
          return;
        }
        let g = groups.get(key);
        if (!g) {
          g = { key, parts: JSON.parse(key), left: [], right: [] };
          groups.set(key, g);
        }
        g[side].push(i);
      });
    }
    add(left, lk, "left", nullL);
    add(right, rk, "right", nullR);
    let matchedPairs = 0,
      matchedLeft = 0,
      matchedRight = 0,
      unmatchedLeft = nullL.length,
      unmatchedRight = nullR.length,
      duplicateLeftKeys = 0,
      duplicateRightKeys = 0;
    let retained = 0n,
      joined = 0n,
      baseline = 0n,
      preview = [];
    const evidence = [];
    if (amounts) baseline = amounts.values.reduce((a, v) => a + (v ?? 0n), 0n);
    function emit(li, ri) {
      if (preview.length < 100)
        preview.push({
          left: li === null ? null : left.rows[li],
          right: ri === null ? null : right.rows[ri],
          leftRow: li === null ? null : li + 2,
          rightRow: ri === null ? null : ri + 2,
        });
    }
    for (const g of groups.values()) {
      const l = g.left.length,
        r = g.right.length,
        matched = !!l && !!r;
      if (l > 1) duplicateLeftKeys++;
      if (r > 1) duplicateRightKeys++;
      if (matched) {
        matchedPairs += l * r;
        matchedLeft += l;
        matchedRight += r;
      } else {
        unmatchedLeft += l;
        unmatchedRight += r;
      }
      const keepL = matched || ["left", "full"].includes(options.type);
      const groupAmount = amounts
        ? g.left.reduce((sum, i) => sum + (amounts.values[i] ?? 0n), 0n)
        : 0n;
      const retainedAmount = keepL ? groupAmount : 0n,
        joinedAmount = keepL ? groupAmount * BigInt(matched ? r : 1) : 0n;
      retained += retainedAmount;
      joined += joinedAmount;
      evidence.push({
        id: g.key,
        parts: g.parts,
        leftCount: l,
        rightCount: r,
        pairs: l * r,
        extraLeftCopies: matched ? l * (r - 1) : 0,
        kind: matched
          ? l > 1 && r > 1
            ? "many-to-many"
            : r > 1
              ? "one-to-many"
              : l > 1
                ? "many-to-one"
                : "one-to-one"
          : l
            ? "left only"
            : "right only",
        originalAmount: amounts ? format(groupAmount) : null,
        joinedAmount: amounts ? format(joinedAmount) : null,
        duplicationAmount: amounts
          ? format(joinedAmount - retainedAmount)
          : null,
        leftSample: g.left
          .slice(0, 8)
          .map((i) => ({ row: i + 2, values: left.rows[i] })),
        rightSample: g.right
          .slice(0, 8)
          .map((i) => ({ row: i + 2, values: right.rows[i] })),
      });
      if (preview.length < 100) {
        if (matched) {
          for (const li of g.left) {
            for (const ri of g.right) {
              emit(li, ri);
              if (preview.length >= 100) break;
            }
            if (preview.length >= 100) break;
          }
        } else if (l && ["left", "full"].includes(options.type)) {
          for (const li of g.left) {
            emit(li, null);
            if (preview.length >= 100) break;
          }
        } else if (r && ["right", "full"].includes(options.type)) {
          for (const ri of g.right) {
            emit(null, ri);
            if (preview.length >= 100) break;
          }
        }
      }
    }
    if (["left", "full"].includes(options.type))
      for (const li of nullL) {
        const n = amounts?.values[li] ?? 0n;
        retained += n;
        joined += n;
        emit(li, null);
      }
    if (["right", "full"].includes(options.type))
      for (const ri of nullR) emit(null, ri);
    const outputRows =
      matchedPairs +
      (["left", "full"].includes(options.type) ? unmatchedLeft : 0) +
      (["right", "full"].includes(options.type) ? unmatchedRight : 0);
    evidence.sort(
      (a, b) =>
        b.extraLeftCopies - a.extraLeftCopies ||
        b.pairs - a.pairs ||
        a.id.localeCompare(b.id),
    );
    const difference = joined - baseline;
    return {
      version: "0.1.0",
      options: { ...options },
      leftHeaders: left.headers,
      rightHeaders: right.headers,
      leftRows: left.rows.length,
      rightRows: right.rows.length,
      outputRows,
      matchedPairs,
      matchedLeft,
      matchedRight,
      unmatchedLeft,
      unmatchedRight,
      nullLeftKeys: nullL.length,
      nullRightKeys: nullR.length,
      duplicateLeftKeys,
      duplicateRightKeys,
      extraLeftCopies: evidence.reduce((a, g) => a + g.extraLeftCopies, 0),
      groups: evidence.slice(0, 200),
      totalGroups: evidence.length,
      groupsTruncated: evidence.length > 200,
      preview,
      previewTruncated: outputRows > preview.length,
      amount: amounts
        ? {
            baseline: format(baseline),
            retained: format(retained),
            joined: format(joined),
            difference: format(difference),
            duplication: format(joined - retained),
            excluded: format(baseline - retained),
            missing: amounts.missing,
            percent:
              baseline <= 0n
                ? null
                : Number((difference * 100000n) / baseline) / 1000,
          }
        : null,
      sql: sql(options),
    };
  }
  function escape(s) {
    return String(s ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
  }
  function report(result) {
    const r = result,
      a = r.amount;
    const table = (headers, rows) =>
      `<div class="scroll"><table><thead><tr>${headers.map((h) => `<th>${escape(h)}</th>`).join("")}</tr></thead><tbody>${rows.map((row) => `<tr>${row.map((v) => `<td>${escape(v)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
    const groups = r.groups.slice(0, 30);
    const worst = groups.find((g) => g.extraLeftCopies > 0);
    return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><title>JoinScope evidence report</title><style>body{font:16px/1.6 system-ui,sans-serif;max-width:1060px;margin:48px auto;padding:0 24px;color:#142c3e}h1{font-size:36px}h2{margin-top:40px}.grid{display:flex;gap:28px;flex-wrap:wrap}.stat{padding:20px;background:#edf5f3;border-radius:12px;min-width:180px}.stat strong{display:block;font-size:28px}.scroll{overflow:auto}table{border-collapse:collapse;width:100%;font-size:14px}th,td{text-align:left;padding:10px;border-bottom:1px solid #dce3e5;white-space:pre-wrap;overflow-wrap:anywhere;max-width:300px}th{background:#f3f6f6}pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#f3f6f6;padding:20px}footer{border-top:1px solid #ddd;margin-top:40px;padding-top:20px;color:#526675}</style><header><p>JOINSCOPE / PORTABLE EVIDENCE</p><h1>Trace the rows behind the total.</h1><p>${escape(r.options.type.toUpperCase())} JOIN · exact text keys · blank key fields do not match</p></header><section class="grid"><div class="stat">Left input<strong>${r.leftRows.toLocaleString()} rows</strong></div><div class="stat">JOIN output<strong>${r.outputRows.toLocaleString()} rows</strong></div>${a ? `<div class="stat">${escape(r.options.measure)} after JOIN<strong>${escape(a.joined)}</strong>Before: ${escape(a.baseline)} · change: ${escape(a.difference)}</div>` : ""}</section><h2>What changed</h2><p>${r.extraLeftCopies.toLocaleString()} extra copies of matched left rows. ${r.unmatchedLeft.toLocaleString()} unmatched left rows; ${r.unmatchedRight.toLocaleString()} unmatched right rows. Multiplicity may be intentional; this report does not decide the intended grain.</p>${a ? `<p>All-left amount ${escape(a.baseline)} − excluded amount ${escape(a.excluded)} + duplication contribution ${escape(a.duplication)} = joined amount ${escape(a.joined)}. Empty amounts ignored: ${a.missing}. Signed decimals are summed exactly to six decimal places; amounts are not assumed to be currency.</p>` : ""}<h2>Key evidence</h2><p>Up to 30 of ${r.totalGroups} key groups, ordered by extra left copies. Blank-key rows are counted separately and never paired.</p>${table(
      [
        "Key",
        "Left rows",
        "Right rows",
        "Matched pairs",
        "Extra left copies",
        ...(a ? ["Duplication contribution"] : []),
      ],
      groups.map((g) => [
        JSON.stringify(g.parts),
        g.leftCount,
        g.rightCount,
        g.pairs,
        g.extraLeftCopies,
        ...(a ? [g.duplicationAmount] : []),
      ]),
    )}${
      worst
        ? `<h2>Example: ${escape(JSON.stringify(worst.parts))}</h2><p>${worst.leftCount} left × ${worst.rightCount} right = ${worst.pairs} matched rows. Up to eight source rows shown per side; row numbers include the CSV header.</p><h3>Left source rows</h3>${table(
            ["CSV row", ...r.leftHeaders],
            worst.leftSample.map((x) => [x.row, ...x.values]),
          )}<h3>Right source rows</h3>${table(
            ["CSV row", ...r.rightHeaders],
            worst.rightSample.map((x) => [x.row, ...x.values]),
          )}`
        : ""
    }<h2>SQL investigation template</h2><pre>${escape(r.sql)}</pre><footer>Generated with JoinScope ${r.version}. Summary and sample source rows are included in this file. No external resources or scripts are required. CSV keys use exact case-sensitive text equality; database collation and type coercion can differ. Empty fields represent missing join keys; the literal string NULL is ordinary text.</footer></html>`;
  }
  return {
    parseCSV,
    audit,
    decimal,
    format,
    report,
    sql,
    limits: { MAX_BYTES, MAX_ROWS, MAX_COLUMNS },
  };
});
