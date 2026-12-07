const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const { spawnSync } = require("node:child_process");
const root = path.resolve(__dirname, "..");
const base = [
  "cli.cjs",
  "examples/orders.csv",
  "examples/customers.csv",
  "--left-key",
  "customer_id",
  "--right-key",
  "customer_id",
  "--amount",
  "amount",
];
test("CLI exports an offline report and refuses to overwrite any existing file", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "joinscope-test-")),
    out = path.join(dir, "report.html");
  try {
    const a = spawnSync(process.execPath, [...base, "--report", out], {
      cwd: root,
      encoding: "utf8",
    });
    assert.equal(a.status, 0, a.stderr);
    assert.equal(JSON.parse(a.stdout).amount.joined, "1300");
    assert(fs.readFileSync(out, "utf8").includes("300"));
    const old = fs.readFileSync(out, "utf8");
    const b = spawnSync(process.execPath, [...base, "--report", out], {
      cwd: root,
      encoding: "utf8",
    });
    assert.equal(b.status, 1);
    assert.match(b.stderr, /Output exists/);
    assert.equal(fs.readFileSync(out, "utf8"), old);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
test("CLI rejects unknown flags rather than ignoring configuration", () => {
  const a = spawnSync(process.execPath, [...base, "--typo", "left"], {
    cwd: root,
    encoding: "utf8",
  });
  assert.equal(a.status, 1);
  assert.match(a.stderr, /Unknown option/);
});
