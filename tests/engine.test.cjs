const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const E = require("../web/engine.js");
const parse = (s) => E.parseCSV(s),
  run = (
    l,
    r,
    type = "left",
    measure = "amount",
    leftKeys = ["id"],
    rightKeys = ["id"],
  ) => E.audit(parse(l), parse(r), { type, measure, leftKeys, rightKeys });
test("demo: 1,000 becomes 1,300, with exact source evidence", () => {
  const l = parse(
      fs.readFileSync(path.join(__dirname, "../examples/orders.csv"), "utf8"),
    ),
    r = parse(
      fs.readFileSync(
        path.join(__dirname, "../examples/customers.csv"),
        "utf8",
      ),
    );
  const a = E.audit(l, r, {
    type: "left",
    measure: "amount",
    leftKeys: ["customer_id"],
    rightKeys: ["customer_id"],
  });
  assert.equal(a.leftRows, 7);
  assert.equal(a.rightRows, 6);
  assert.equal(a.outputRows, 9);
  assert.deepEqual(a.amount, {
    baseline: "1000",
    retained: "1000",
    joined: "1300",
    difference: "300",
    duplication: "300",
    excluded: "0",
    missing: 0,
    percent: 30,
  });
  assert.equal(a.groups[0].parts[0], "C-01");
  assert.equal(a.groups[0].pairs, 4);
  assert.equal(a.unmatchedLeft, 1);
  assert.equal(a.unmatchedRight, 1);
  assert.equal(a.preview.length, 9);
});
test("all join types, exclusions separated from duplication", () => {
  const l = "id,amount\na,10\na,20\nb,7\n,5",
    r = "id\na\na\nc\n";
  for (const [type, n, total, retained] of [
    ["inner", 4, "60", "30"],
    ["left", 6, "72", "42"],
    ["right", 5, "60", "30"],
    ["full", 7, "72", "42"],
  ]) {
    const a = run(l, r, type);
    assert.equal(a.outputRows, n);
    assert.equal(a.amount.joined, total);
    assert.equal(a.amount.retained, retained);
    assert.equal(a.amount.duplication, "30");
    assert.equal(a.matchedPairs, 4);
    assert.equal(a.nullLeftKeys, 1);
  }
});
test("amount arithmetic is exact for decimals, negatives, zero and blanks", () => {
  const a = run(
    "id,amount\na,0.1\na,0.2\na,-0.000001\na,\nz,-0.299999",
    "id\na\na",
  );
  assert.equal(a.amount.baseline, "0");
  assert.equal(a.amount.joined, "0.299999");
  assert.equal(a.amount.missing, 1);
  assert.equal(a.amount.percent, null);
  assert.equal(
    E.format(E.decimal("123456789012345678901234.123456")),
    "123456789012345678901234.123456",
  );
  assert.equal(E.format(E.decimal("-.25")), "-0.25");
});
test("invalid amounts are rejected, never silently coerced", () => {
  for (const v of [
    "1e3",
    "$12",
    "1,200",
    "NaN",
    "Infinity",
    "0.0000001",
    "1_000",
  ])
    assert.throws(() => run(`id,amount\na,"${v}"`, "id\na"), /Invalid amount/);
});
test("CSV supports BOM, quotes, embedded CRLF, escaped quotes, commas and trailing blanks", () => {
  const x = parse('\ufeffid,note,last\r\n1,"hello,\r\n""world""",\r\n');
  assert.deepEqual(x.headers, ["id", "note", "last"]);
  assert.deepEqual(x.rows, [["1", 'hello,\r\n"world"', ""]]);
});
test("malformed CSV and headers stop the audit", () => {
  for (const s of [
    "a,a\n1,2",
    "a,\n1,2",
    "a,b\n1",
    'a\n"open',
    'a\n"x"oops',
    'a\nx"y',
  ])
    assert.throws(() => parse(s));
  assert.equal(parse("id,amount\n").rows.length, 0);
});
test("keys preserve exact text; empty cells are missing, literal NULL matches", () => {
  const a = run(
    "id,amount\n001,1\n1,2\n x,3\nx,4\nNULL,5\n,6",
    "id\n1\nx\nNULL\n",
  );
  assert.equal(a.matchedLeft, 3);
  assert.equal(a.amount.joined, "21");
  assert.equal(a.amount.duplication, "0");
  assert.equal(a.unmatchedLeft, 3);
});
test("composite keys do not collide and blank components do not match", () => {
  const a = run(
    'a,b,amount\n"x,y",z,1\nx,"y,z",2\nx,,3',
    'c,d\n"x,y",z\nx,"y,z"\nx,',
    "inner",
    "amount",
    ["a", "b"],
    ["c", "d"],
  );
  assert.equal(a.outputRows, 2);
  assert.equal(a.amount.joined, "3");
  assert.equal(a.nullLeftKeys, 1);
  assert.throws(
    () =>
      run(
        "id,amount\na,1",
        "id\na",
        "left",
        "amount",
        ["id", "id"],
        ["id", "id"],
      ),
    /repeated/,
  );
});
test("empty tables and row-only audits are valid", () => {
  const a = run("id\n", "id\na", "full", "");
  assert.equal(a.outputRows, 1);
  assert.equal(a.amount, null);
  assert.equal(a.preview[0].left, null);
});
test("ten billion output rows are counted without materializing the join", () => {
  const l = {
      headers: ["id", "amount"],
      rows: Array.from({ length: 100000 }, () => ["x", "0.01"]),
    },
    r = { headers: ["id"], rows: Array.from({ length: 100000 }, () => ["x"]) };
  const a = E.audit(l, r, {
    type: "inner",
    measure: "amount",
    leftKeys: ["id"],
    rightKeys: ["id"],
  });
  assert.equal(a.outputRows, 10000000000);
  assert.equal(a.amount.joined, "100000000");
  assert.equal(a.preview.length, 100);
  assert.equal(a.groups[0].leftSample.length, 8);
});
test("untrusted keys, values and column names cannot create report scripts", () => {
  const l = {
      headers: ["id", "amount", "<script>alert(1)</script>"],
      rows: [
        ["</td><script>alert(2)</script>", "2", "<img src=x onerror=alert(3)>"],
      ],
    },
    r = { headers: ["id"], rows: [[l.rows[0][0]], [l.rows[0][0]]] };
  const a = E.audit(l, r, {
    type: "left",
    measure: "amount",
    leftKeys: ["id"],
    rightKeys: ["id"],
  });
  const report = E.report(a);
  assert(!report.includes("<script"));
  assert(!report.includes("<img"));
  assert(report.includes("&lt;script&gt;"));
  assert(report.includes("default-src 'none'"));
  assert(!/https?:\/\//.test(report));
});
test("quoted SQL identifiers are escaped", () => {
  const a = run(
    '"i""d",amount\nx,1',
    '"k""ey"\nx',
    "left",
    "amount",
    ['i"d'],
    ['k"ey'],
  );
  assert(a.sql.includes('L."i""d"'));
  assert(a.sql.includes('R."k""ey"'));
});
test("property check: independent nested-loop oracle agrees on row counts and signed sums", () => {
  let seed = 1029;
  const rand = (n) => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed % n;
  };
  for (let t = 0; t < 120; t++) {
    const l = {
        headers: ["id", "amount"],
        rows: Array.from({ length: rand(12) }, () => [
          ["", "a", "b", "NULL", "__proto__"][rand(5)],
          String(rand(31) - 15),
        ]),
      },
      r = {
        headers: ["id"],
        rows: Array.from({ length: rand(12) }, () => [
          ["", "a", "b", "NULL", "__proto__"][rand(5)],
        ]),
      };
    for (const type of ["inner", "left", "right", "full"]) {
      let count = 0,
        sum = 0;
      const matchedRight = new Set();
      l.rows.forEach((lr) => {
        let m = 0;
        r.rows.forEach((rr, j) => {
          if (lr[0] !== "" && lr[0] === rr[0]) {
            m++;
            matchedRight.add(j);
            count++;
            sum += Number(lr[1]);
          }
        });
        if (!m && ["left", "full"].includes(type)) {
          count++;
          sum += Number(lr[1]);
        }
      });
      if (["right", "full"].includes(type))
        count += r.rows.length - matchedRight.size;
      const actual = E.audit(l, r, {
        type,
        measure: "amount",
        leftKeys: ["id"],
        rightKeys: ["id"],
      });
      assert.equal(actual.outputRows, count);
      assert.equal(actual.amount.joined, String(sum));
      assert.equal(actual.preview.length, count);
      assert.equal(
        E.decimal(actual.amount.baseline) -
          E.decimal(actual.amount.excluded) +
          E.decimal(actual.amount.duplication),
        E.decimal(actual.amount.joined),
      );
    }
  }
});
test("negative original amounts retain exact differences without a misleading percentage", () => {
  const a = run("id,amount\na,-2", "id\na\na");
  assert.equal(a.amount.baseline, "-2");
  assert.equal(a.amount.joined, "-4");
  assert.equal(a.amount.duplication, "-2");
  assert.equal(a.amount.percent, null);
});
