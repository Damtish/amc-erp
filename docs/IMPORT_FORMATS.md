# Import Formats

## Import Policy

- Excel and CSV are the primary reliable import formats.
- PDF import is secondary and requires preview and reconciliation.
- Never silently skip a row.
- Preserve the original uploaded file unchanged.
- Store filename, uploader, upload time, checksum, import type, and original row numbers.
- Detect actual file structure instead of trusting only the extension.
- Preserve raw values and normalized values separately.
- Do not remove leading zeros or change IDs, names, amounts, categories, or years without an approved rule.
- Imports must be atomic: either the whole approved batch posts or none of it does.
- Reconcile source row count, imported row count, rejected rows, duplicates, and monetary totals.
- Produce a downloadable reconciliation report.

## Required Import Metadata

| Field | Purpose |
|---|---|
| Filename | Original uploaded file name. |
| Uploader | User who uploaded the file. |
| Upload time | Timestamp of upload. |
| Checksum | Detect duplicate or changed uploads. |
| Import type | Indicates finance, registrar, or another import category. |
| Original row numbers | Preserve traceability back to source rows. |

## Parsing Rules

- Inspect the file content before deciding how to parse it.
- Preserve the raw input exactly as received.
- Store normalized values only in addition to the raw values.
- Flag suspicious data instead of silently changing it.
- Reject or queue rows that do not satisfy validation rules.

## Periodic Payment Sample Format

The sample file may be named `.xls` while internally being an Excel 2007+ workbook.

### Columns

| Column | Meaning |
|---|---|
| `#` | Source row number or sequence index. |
| `Student` | Student name. |
| `Grade` | Grade field that may combine program and intake year. |
| `Student Id` | Official student identifier. |
| `Phone` | Contact phone number. |
| `Payment Period` | Fee obligation period. |
| `Amount` | Amount due or imported amount. |
| `Student Category` | Student grouping or category. |
| `Status` | Current status from source file. |
| `Date` | Source date value. |

### Known Sample Facts

| Item | Value |
|---|---|
| Record count | 21 |
| Total amount | 90,400 Birr |
| Payment period | Hidar |
| Status | Pending |

### Interpretation Rules

- Treat this file as a periodic student-fee obligation import, not as confirmed bank payments.
- Flag suspicious data without silently changing it.
- Preserve inconsistent ID spacing if it appears in the source.
- Flag unusual prefixes instead of rewriting them.
- Flag phone value `9,` as suspicious.
- Treat blank date represented as `--` as a source value that needs review.
- Do not assume `Grade` is only a grade value if it appears to combine program and intake year.

### Finance Import Workflow

- Detect the real workbook structure before parsing. Do not trust the filename extension alone.
- Read every worksheet and every source row that matches the known profile.
- Preserve raw values exactly as uploaded and create normalized values separately for matching.
- Show the detected column mapping before posting.
- Classify each row as valid, warning, error, or duplicate.
- Do not silently skip rows.
- Keep imports atomic: the complete approved batch posts or nothing posts.
- Reconcile source row counts, accepted rows, duplicates, warnings, and monetary totals before submission.
- Allow a downloadable reconciliation report for the full batch.
- Keep the import profile permission-controlled and separate from Registrar data.

## Reconciliation Expectations

- Source row count
- Successfully imported row count
- Rejected row count
- Duplicate row count
- Monetary totals from the source and from imported records
- Row-level error details
