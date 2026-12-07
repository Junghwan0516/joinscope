"use strict";
const $ = (id) => document.getElementById(id),
  esc = JoinScope.report
    ? (value) =>
        String(value ?? "").replace(
          /[&<>"']/g,
          (c) =>
            ({
              "&": "&amp;",
              "<": "&lt;",
              ">": "&gt;",
              '"': "&quot;",
              "'": "&#39;",
            })[c],
        )
    : null;
const DEMO_LEFT =
  "order_id,customer_id,amount\nORD-101,C-01,180.00\nORD-102,C-01,120.00\nORD-103,C-02,200.00\nORD-104,C-02,150.00\nORD-105,C-03,150.00\nORD-106,C-04,100.00\nORD-107,C-99,100.00\n";
const DEMO_RIGHT =
  "customer_id,customer_name,segment\nC-01,Atlas Studio,Pro\nC-01,Atlas Studio,Legacy\nC-02,Northwind Labs,Team\nC-03,Orbit Works,Pro\nC-04,Cedar Supply,Starter\nC-05,Field Notes,Team\n";
let worker,
  requestID = 0,
  pending = new Map(),
  result = null,
  profile = null,
  chosen = null,
  revision = 0,
  busy = false;
function status(message, kind = "") {
  const el = $("status");
  el.textContent = message;
  el.className = "status " + kind;
}
function invalidate(
  message = "Settings changed. Inspect the join to update the evidence.",
) {
  revision++;
  result = null;
  $("results").hidden = true;
  $("export-report").disabled = true;
  status(message, "stale");
}
function setBusy(on) {
  busy = on;
  for (const id of ["analyze", "read-columns", "load-demo"])
    $(id).disabled = on;
}
try {
  worker = new Worker("worker.js");
  worker.onmessage = ({ data }) => {
    const job = pending.get(data.id);
    if (!job) return;
    pending.delete(data.id);
    data.error ? job.reject(Error(data.error)) : job.resolve(data.value);
  };
  worker.onerror = () => {
    for (const job of pending.values())
      job.reject(
        Error(
          "The local analysis worker could not run. Serve the app over HTTP (npm run dev), or reload the hosted demo.",
        ),
      );
    pending.clear();
  };
} catch {
  status(
    "Open the hosted demo or run npm run dev. Local file:// pages cannot start the analysis worker.",
    "error",
  );
}
function request(type, options) {
  if (!worker)
    return Promise.reject(
      Error(
        "The analysis worker is unavailable. Open the hosted demo or run npm run dev.",
      ),
    );
  return new Promise((resolve, reject) => {
    const id = ++requestID;
    pending.set(id, { resolve, reject });
    worker.postMessage({
      id,
      type,
      left: $("left-csv").value,
      right: $("right-csv").value,
      options,
    });
  });
}
function table(headers, rows) {
  return `<table class="data-table"><thead><tr>${headers.map((h) => `<th scope="col">${esc(h)}</th>`).join("")}</tr></thead><tbody>${rows.map((row) => `<tr>${row.map((v) => `<td${v === null || v === "" ? ' class="blank"' : ""}>${v === null ? "NULL" : v === "" ? "∅" : esc(v)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
}
function selectOptions(id, headers, preferred, none = false) {
  const el = $(id),
    old = [...el.selectedOptions].map((x) => x.value);
  el.innerHTML =
    (none ? '<option value="">Row counts only</option>' : "") +
    headers.map((h) => `<option value="${esc(h)}">${esc(h)}</option>`).join("");
  const values = preferred
    ? [preferred]
    : old.filter((v) => headers.includes(v));
  if (!values.length && !none) values.push(headers[0]);
  if (!values.length && none) values.push("");
  for (const opt of el.options) opt.selected = values.includes(opt.value);
}
async function readColumns(demo = false) {
  if (busy) return false;
  setBusy(true);
  const version = revision;
  try {
    const p = await request("profile");
    if (version !== revision) return false;
    profile = p;
    selectOptions("left-key", p.leftHeaders, demo ? "customer_id" : null);
    selectOptions("right-key", p.rightHeaders, demo ? "customer_id" : null);
    selectOptions("measure", p.leftHeaders, demo ? "amount" : null, true);
    $("left-preview").innerHTML = table(p.leftHeaders, p.leftPreview);
    $("right-preview").innerHTML = table(p.rightHeaders, p.rightPreview);
    status(
      `Ready: ${p.leftRows.toLocaleString()} left rows and ${p.rightRows.toLocaleString()} right rows. Choose your keys and inspect the join.`,
    );
    return true;
  } catch (e) {
    status(e.message, "error");
    profile = null;
    return false;
  } finally {
    setBusy(false);
  }
}
function keysFor(id) {
  return [...$(id).selectedOptions].map((o) => o.value);
}
async function analyze() {
  if (busy) return;
  if (!profile) {
    status("Read columns after changing your CSVs.", "error");
    return;
  }
  setBusy(true);
  status("Inspecting your join locally…");
  const version = revision;
  try {
    const r = await request("audit", {
      leftKeys: keysFor("left-key"),
      rightKeys: keysFor("right-key"),
      type: $("join-type").value,
      measure: $("measure").value,
    });
    if (version !== revision) return;
    result = r;
    chosen =
      r.groups.find((g) => g.extraLeftCopies > 0)?.id ??
      r.groups[0]?.id ??
      null;
    render();
    $("export-report").disabled = false;
    status(
      `Audit complete. ${r.outputRows.toLocaleString()} output rows calculated without materializing the full join. Data stays in this browser.`,
    );
  } catch (e) {
    status(e.message, "error");
    $("results").hidden = true;
    result = null;
  } finally {
    setBusy(false);
  }
}
function num(value) {
  const s = String(value),
    [a, b] = s.split(".");
  return a.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (b ? "." + b : "");
}
function signed(s) {
  return String(s).startsWith("-") ? num(s) : s === "0" ? "0" : "+" + num(s);
}
function metric(label, value, note, accent = false, warn = false) {
  return `<div class="metric${accent ? " accent" : ""}"><span class="metric-label">${esc(label)}</span><strong class="metric-value${warn ? " warn" : ""}">${esc(value)}</strong><span class="metric-note">${esc(note)}</span></div>`;
}
function render() {
  const r = result,
    a = r.amount;
  $("results").hidden = false;
  $("metrics").innerHTML =
    metric("LEFT INPUT", num(r.leftRows), "rows before the join") +
    metric(
      "JOIN OUTPUT",
      num(r.outputRows),
      r.leftRows
        ? (r.outputRows / r.leftRows).toFixed(2) + "× left input"
        : "left table is empty",
    ) +
    metric(
      a ? `${r.options.measure} AFTER JOIN` : "MATCHED PAIRS",
      a ? num(a.joined) : num(r.matchedPairs),
      a ? "before: " + num(a.baseline) : "all matching row combinations",
    ) +
    metric(
      a ? "CHANGE IN AMOUNT" : "EXTRA LEFT COPIES",
      a
        ? a.percent === null
          ? signed(a.difference)
          : (a.percent > 0 ? "+" : "") +
            a.percent.toLocaleString(undefined, { maximumFractionDigits: 2 }) +
            "%"
        : num(r.extraLeftCopies),
      a
        ? a.percent === null
          ? "percentage requires a positive original sum"
          : signed(a.difference) + " in selected amount"
        : "from repeated right-side matches",
      true,
      a ? a.difference !== "0" : r.extraLeftCopies > 0,
    );
  const top = r.groups.find((g) => g.extraLeftCopies > 0);
  let headline, explain;
  if (top) {
    headline = `<code>${esc(top.parts.join(" + "))}</code> matches ${num(top.rightCount)} right rows. ${num(top.leftCount)} left rows become ${num(top.pairs)} matched rows.`;
    explain = `${num(r.extraLeftCopies)} extra left copies across the join.${a ? " Duplication contributes " + signed(a.duplication) + "; excluded left amounts total " + num(a.excluded) + "." : ""} Multiplicity may be intentional—check the grain you wanted.`;
  } else {
    headline = "No matched left rows are duplicated by right-side matches.";
    explain = `${num(r.unmatchedLeft)} unmatched left rows · ${num(r.unmatchedRight)} unmatched right rows. ${a ? "Excluded left amounts: " + num(a.excluded) + ". " : ""}Check whether the selected join keeps the records you intended.`;
  }
  let bars = "";
  if (a) {
    const before = Number(a.baseline),
      after = Number(a.joined);
    if (
      before >= 0 &&
      after >= 0 &&
      Number.isFinite(before) &&
      Number.isFinite(after)
    ) {
      const max = Math.max(before, after, 1);
      bars = `<div class="mini-bars" aria-label="Relative amount before and after the join"><div><span>Before</span><i style="width:${Math.max(2, (100 * before) / max)}%"></i><span>${esc(num(a.baseline))}</span></div><div><span>After</span><i style="width:${Math.max(2, (100 * after) / max)}%"></i><span>${esc(num(a.joined))}</span></div></div>`;
    }
  }
  $("finding").innerHTML =
    `<div><strong>${headline}</strong><p>${explain}</p></div>${bars}`;
  $("preview-count").textContent =
    `${Math.min(100, r.preview.length)} / ${num(r.outputRows)}`;
  $("panel-preview").innerHTML =
    `<p class="fine">${r.previewTruncated ? "Bounded preview: up to 100 output rows. Totals use every input row." : "Complete output preview."} Source row numbers include the header. Blank fields show ∅; absent rows show NULL.</p><div class="scroll">${table(
      [
        "L row",
        "R row",
        ...r.leftHeaders.map((h) => "L." + h),
        ...r.rightHeaders.map((h) => "R." + h),
      ],
      r.preview.map((x) => [
        x.leftRow ?? null,
        x.rightRow ?? null,
        ...(x.left ?? r.leftHeaders.map(() => null)),
        ...(x.right ?? r.rightHeaders.map(() => null)),
      ]),
    )}</div>`;
  $("sql-code").textContent = r.sql;
  renderKeys();
  renderDetail();
}
function renderKeys() {
  if (!result) return;
  const query = $("search-key").value.toLowerCase();
  const only = $("only-multiplying").checked;
  const groups = result.groups.filter(
    (g) =>
      (!only || g.extraLeftCopies > 0) &&
      g.parts.some((x) => x.toLowerCase().includes(query)),
  );
  $("search-key").placeholder = result.groupsTruncated
    ? "Search the top 200 keys…"
    : "Search a key…";
  $("group-count").textContent =
    `${groups.length}${result.groupsTruncated ? " of top 200" : ""} shown`;
  $("key-list").innerHTML = groups.length
    ? groups
        .map(
          (g) =>
            `<button class="key-row${g.id === chosen ? " selected" : ""}" data-key="${esc(g.id)}" aria-pressed="${g.id === chosen}"><span><code>${esc(g.parts.join(" + "))}</code><small>${g.leftCount} left · ${g.rightCount} right · ${esc(g.kind)}</small></span><span class="copies">${g.extraLeftCopies ? "+" + g.extraLeftCopies + " copies" : g.pairs + " pairs"}</span></button>`,
        )
        .join("")
    : `<div class="empty">${only ? "No multiplying keys match this filter. Uncheck the filter to explore matched and unmatched keys." : "No key groups match your search. Blank keys are counted as unmatched and are not paired."}</div>`;
  if (result.groupsTruncated)
    $("key-list").insertAdjacentHTML(
      "beforeend",
      '<p class="empty">Showing up to 200 key groups, ordered by extra copies. Counts and totals include every input row. Use smaller inputs to inspect keys beyond this bound.</p>',
    );
}
function renderDetail() {
  const g = result?.groups.find((x) => x.id === chosen);
  if (!g) {
    $("key-detail").innerHTML =
      '<p class="empty">No nonblank key groups. Review blank-key counts in the audit and NULL rows in the preview.</p>';
    return;
  }
  const a = result.amount;
  $("key-detail").innerHTML =
    `<div class="key-detail-head"><h4>${esc(g.parts.join(" + "))}</h4><div class="equation"><span>${g.leftCount}<small>LEFT ROWS</small></span><b>×</b><span>${g.rightCount}<small>RIGHT ROWS</small></span><b>=</b><span class="total">${num(g.pairs)}<small>MATCHED ROWS</small></span></div><p class="key-explanation">${g.extraLeftCopies ? `${num(g.extraLeftCopies)} extra left copies${a ? " contribute " + signed(g.duplicationAmount) + " to the selected amount" : ""}.` : g.pairs ? "Each left row matches at most one right row for this key." : "This key has no match on the other side; the join type determines whether it survives."} ${a ? "Selected left amount: " + num(g.originalAmount) + " before, " + num(g.joinedAmount) + " after this join." : ""}</p></div><div class="evidence-tables"><div><h5>LEFT SOURCE · ${g.leftCount} ROWS${g.leftCount > 8 ? " · FIRST 8 SHOWN" : ""}</h5><div class="scroll">${
      g.leftSample.length
        ? table(
            ["CSV row", ...result.leftHeaders],
            g.leftSample.map((x) => [x.row, ...x.values]),
          )
        : '<p class="fine">No left rows with this key.</p>'
    }</div></div><div><h5>RIGHT SOURCE · ${g.rightCount} ROWS${g.rightCount > 8 ? " · FIRST 8 SHOWN" : ""}</h5><div class="scroll">${
      g.rightSample.length
        ? table(
            ["CSV row", ...result.rightHeaders],
            g.rightSample.map((x) => [x.row, ...x.values]),
          )
        : '<p class="fine">No right rows with this key.</p>'
    }</div></div></div>`;
}
function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
async function loadDemo() {
  if (busy) return;
  invalidate("Loading the +30% sample…");
  $("left-csv").value = DEMO_LEFT;
  $("right-csv").value = DEMO_RIGHT;
  $("left-name").textContent = "orders.csv";
  $("right-name").textContent = "customers.csv";
  $("left-file").value = "";
  $("right-file").value = "";
  $("join-type").value = "left";
  $("search-key").value = "";
  $("only-multiplying").checked = true;
  if ($("composite").getAttribute("aria-pressed") === "true") toggleComposite();
  if (await readColumns(true)) await analyze();
}
function toggleComposite() {
  const active = $("composite").getAttribute("aria-pressed") !== "true";
  $("composite").setAttribute("aria-pressed", String(active));
  for (const id of ["left-key", "right-key"]) {
    const el = $(id),
      old = el.value;
    el.multiple = active;
    el.size = active ? 4 : 1;
    if (!active) el.value = old;
  }
  $("key-help").textContent = active
    ? "Select the same number of key columns on both sides, in column order. Hold ⌘ / Ctrl to select multiple. Blank components never match."
    : "Keys match as exact, case-sensitive text. Blank keys never match. Enable composite keys to match multiple columns.";
  invalidate();
}
for (const side of ["left", "right"]) {
  $(side + "-csv").addEventListener("input", () => {
    profile = null;
    invalidate("CSV changed. Read columns, then inspect the join.");
  });
  $(side + "-file").addEventListener("change", async (event) => {
    const file = event.target.files[0];
    if (!file) return;
    if (busy) {
      event.target.value = "";
      status(
        "Wait for the current local audit to finish before opening another file.",
        "stale",
      );
      return;
    }
    invalidate();
    profile = null;
    if (file.size > JoinScope.limits.MAX_BYTES) {
      status("Each CSV must be 10 MB or smaller.", "error");
      return;
    }
    try {
      $(side + "-csv").value = await file.text();
      $(side + "-name").textContent = file.name;
      await readColumns();
    } catch (e) {
      status("Could not read this file: " + e.message, "error");
    }
  });
}
for (const id of ["left-key", "right-key", "join-type", "measure"])
  $(id).addEventListener("change", () => invalidate());
$("composite").addEventListener("click", toggleComposite);
$("analyze").addEventListener("click", analyze);
$("read-columns").addEventListener("click", async () => {
  invalidate();
  await readColumns();
});
$("load-demo").addEventListener("click", loadDemo);
$("search-key").addEventListener("input", renderKeys);
$("only-multiplying").addEventListener("change", renderKeys);
$("key-list").addEventListener("click", (e) => {
  const button = e.target.closest("[data-key]");
  if (!button) return;
  chosen = button.dataset.key;
  renderKeys();
  renderDetail();
});
for (const tab of ["preview", "sql"]) {
  $("tab-" + tab).addEventListener("click", () => activateTab(tab));
  $("tab-" + tab).addEventListener("keydown", (event) => {
    if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) {
      event.preventDefault();
      const next =
        event.key === "Home"
          ? "preview"
          : event.key === "End"
            ? "sql"
            : tab === "preview"
              ? "sql"
              : "preview";
      activateTab(next);
      $("tab-" + next).focus();
    }
  });
}
function activateTab(tab) {
  for (const name of ["preview", "sql"]) {
    const active = name === tab;
    $("tab-" + name).setAttribute("aria-selected", String(active));
    $("tab-" + name).tabIndex = active ? 0 : -1;
    $("panel-" + name).hidden = !active;
  }
}
$("copy-sql").addEventListener("click", async () => {
  if (!result) return;
  try {
    await navigator.clipboard.writeText(result.sql);
    status("SQL investigation template copied.");
  } catch {
    activateTab("sql");
    status("Clipboard unavailable. Select and copy the SQL shown below.");
  }
});
$("export-report").addEventListener("click", () => {
  if (!result) return;
  download(
    "joinscope-evidence.html",
    JoinScope.report(result),
    "text/html;charset=utf-8",
  );
  status(
    "Evidence report downloaded. It includes summary keys and sample source rows; keep private data private when sharing.",
  );
});
loadDemo();
