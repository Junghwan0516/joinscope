# Join accounting

## Match identity

A key is the ordered tuple of selected field strings. Components are encoded as a JSON array, avoiding delimiter collisions. A tuple containing an empty string is missing and cannot match anything, including another missing tuple. Spaces, case and leading zeros are preserved. No global object property lookup is used for key groups.

The browser selects composite components in source column order. The CLI pairs repeated key flags in their supplied order. Confirm both sides represent the same conceptual tuple.

## Row counts

For each nonblank key with L left rows and R right rows:

- Matched pairs: L × R when both counts are nonzero.
- Extra left copies: L × (R − 1), only when both sides match.
- INNER keeps matched pairs only.
- LEFT also keeps each unmatched left row once.
- RIGHT also keeps each unmatched right row once.
- FULL keeps both sets of unmatched rows once.

Extra left copies describe repeated right-side matches, not an unconditional statement that the output is incorrect. Repetition on the left can be intentional too: multiple orders can belong to one customer.

## Amounts

Let B be the sum of the selected amount across all left rows, K the amount in left rows retained at least once, and J the sum of their contributions after the join. Missing right-only rows have no left amount.

```text
Excluded amount = B − K
Duplication contribution = J − K
Joined amount = B − excluded amount + duplication contribution
```

Amounts may be negative. A duplication contribution can therefore decrease a total. Percent change is `(J − B) / B × 100` for B > 0, truncated internally to 0.001 percentage points and displayed at up to two decimal places. No percentage is shown for a zero or negative original sum; exact signed differences still apply.

Amounts are parsed as scaled BigInt values at six-decimal precision. More than six fractional places, more than 30 digits, scientific notation, currency symbols and thousands separators cause a validation error. Blank numeric fields are ignored and counted, not silently presented as genuine zeros.

## Example

Customer C-01 has two orders worth 180 and 120. The customer export contains two C-01 rows. The four pairs contribute 180 + 180 + 120 + 120 = 600. These orders originally contributed 300; their duplication contribution is 300.

The complete example includes an unmatched order worth 100. LEFT retains it, yielding 1,300. INNER excludes it, yielding 1,200. Both outcomes are exactly explained without calling the join inherently wrong.

## Bounded evidence

The engine groups keys and aggregates sums. It does not allocate the full joined output. Up to 200 key groups are returned, prioritized by extra left copies, then pair count and key order. Each group includes up to eight source rows per side. The result preview includes at most 100 joined rows. The HTML report includes up to 30 key groups and one multiplication example. All totals use the complete accepted input.

Result order is diagnostic, not a SQL ORDER BY guarantee. Source row numbers are logical CSV record numbers, including the header; multiline quoted records can occupy more than one physical line.

## SQL boundary

The generated query is a template for text-typed key fields with blank strings treated as NULL via NULLIF. SQL database collations, spaces, types and numeric conversion may differ from browser text equality. The tool neither connects to a database nor validates an arbitrary SQL query.

The duplicate-key query helps investigate the many side. It is not advice to use DISTINCT or drop duplicates without first establishing the desired output grain.
