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

## Finance Import Profiles

The Finance import system treats these profiles as separate and purpose-specific:

1. `Legacy Finance Student Master / Fee Setup Import`
   - Defines who the students are before Finance obligations or received transactions are matched.
   - Uses the source headers `Name`, `Phone`, `Student Id`, `Grade`, `Branch`, and `Student Category`.
   - Creates one canonical student identity record per official Student ID.
   - Preserves raw and normalized Student ID values separately.
   - Supports XLSX, XLS, and CSV.
   - Historical workbook facts observed from the source file:
     - Source rows: 3,182
     - Processed rows: 3,182
     - Blank Student IDs: 0
     - Blank names: 0
     - Unique raw Student IDs: 3,182
     - Unique normalized Student IDs: 3,179
     - Duplicate normalized-ID groups: 3
     - Silent skips: 0
   - Field mapping:
     - `Name` -> Raw Full Name
     - `Phone` -> Raw Phone
     - `Student Id` -> Raw Student ID
     - `Grade` -> Raw Legacy Grade
     - `Branch` -> Raw Legacy Branch
     - `Student Category` -> Raw Finance Fee Category
   - Normalization rules:
     - Preserve the raw source exactly.
     - Normalize Student ID by trimming, removing spaces around slashes, removing accidental internal spaces, standardizing case, and preserving digits and leading zeros.
     - Keep the full name intact and allow 4- or 5-part names without blocking solely for length.
     - Parse the legacy `Grade` field so the final 4-digit value becomes the proposed intake/section and the preceding text becomes the proposed program.
     - Preserve branch values exactly; classify `4825` as `Legacy Branch Requires Mapping`.
     - Preserve phone values exactly; short values such as `9`, `999`, and `4825` remain warnings only.
   - Duplicate and conflict rules:
     - Same normalized Student ID and same identity/setup: `Duplicate Row` or `Already Exists`.
     - Same normalized Student ID but different name: `Blocking Identity Conflict`.
     - Same normalized Student ID and same name but different Grade/setup: `Enrollment/Program Conflict`.
   - Detected duplicate-ID groups:
     - `DRCN/053/24`
     - `LRAD/014/18`
     - `LRAD/024/18`
   - Preview expectations:
     - Source rows
     - Processed rows
     - New students
     - Existing students
     - Unique normalized IDs
     - Duplicate-ID groups
     - Identity conflicts
     - Enrollment conflicts
     - Potential name duplicates
     - Warning rows
     - Error rows
     - Missing IDs
     - Silently skipped rows
   - Preview columns:
     - Source Row
     - Raw Full Name
     - Proposed Name Split
     - Raw Student ID
     - Normalized Student ID
     - Raw Phone
     - Raw Legacy Grade
     - Proposed Program
     - Proposed Intake/Section
     - Raw Branch
     - Student Category
     - Match Result
     - Validation Result
     - Notes

2. `Periodic Student Payment Import`
   - Defines what students owe.
   - Matches against the Student Master by normalized Student ID.

3. `Legacy All Payments / Received Transaction Import`
   - Defines what payments were received.
   - Matches against the Student Master by normalized Student ID and later uses transaction references for duplicate checks.

4. `Legacy Daily Received Payments Import`
   - Defines everyday historical received transactions exported from the legacy payment system.
   - Uses normalized Student ID for matching and reference fields for duplicate prevention.
   - Supports XLSX, XLS, and CSV exports.
   - Supports `Historical Received-Payment Migration` and `Daily Received-Payment Import` batch modes.
   - Persists committed batches in the prototype IndexedDB stores `payments`, `paymentImportBatches`, `paymentImportSourceRows`, `paymentAllocations`, and `paymentImportIssues`.
   - Cumulative overlapping reports are expected and may safely repeat earlier dates such as July 1-13, July 1-14, July 1-15, and July 1-31.
   - When references are missing, the importer preserves the row and uses a review fingerprint before any posting decision is made.
   - Zero-amount rows remain visible and require Finance review before posting.

## Historical Migration Order

Historical migration must follow this controlled order:

1. Student Master Import
2. Historical Fee Obligation Import
3. Historical Received Transaction Import
4. Reconciliation
5. Batch approval
6. Atomic posting

Historical and ongoing batches must use the same validation, reconciliation, duplicate-prevention, audit, and approval controls.

## CSV Handling

- CSV is a primary supported import type for historical migration and ongoing Finance imports.
- Detect delimiter and encoding where reasonably possible.
- Preserve the original CSV unchanged.
- Preserve every raw value.
- Create normalized values separately.
- Preserve source row numbers.
- Show source row count and processed row count.
- Calculate source and import totals.
- Never silently skip a row.
- Block submission when the file cannot be fully read.
- Generate a reconciliation report.

## Legacy Daily Received Payments Import

The legacy everyday received-payments workbook is a historical received-payment export, not a fee-obligation file.

### Columns

| Column | Meaning |
|---|---|
| `name` | Source student name. |
| `phone` | Raw phone number. |
| `paymentStatus` | Raw payment status from the legacy system. |
| `studentId` | Raw student identifier. |
| `Bills` | Raw bill period and academic-year value. |
| `grade` | Historical program or class context. |
| `reference` | Transaction reference. |
| `merchantReference` | Merchant reference. |
| `totalAmount` | Received amount. |
| `registeredOn` | Source registered date. |
| `paidOn` | Payment date. |

### Historical Facts to Calculate from the File

- Source rows: 1,419
- Processed rows: 1,419
- Unique normalized student IDs: 1,375
- Source total: ETB 4,340,300
- Importable total before student matching: ETB 4,340,300
- Unique transaction references: 1,417
- Unique merchant references: 1,417
- Missing transaction/merchant reference rows: 2
- Zero-amount rows: 1
- Date range: 2026-07-01 through 2026-07-14
- Status values: raw `Recieved`
- Registered-on values: raw `-`

### Normalization Rules

- Normalize `Recieved` to `Received`.
- Normalize lowercase student IDs to uppercase for matching.
- Remove spaces around slashes when matching Student IDs.
- Preserve leading zeros.
- Split `Bills` into period and academic year.
- Normalize `HAMLIE`, `Hamlie`, or `Hamliee` to `Hamle`.
- Normalize `NEHASIE`, `Nehasie`, or `Nehasi` to `Nehase`.
- Preserve raw `-` values and normalize them as missing.

### Duplicate and Matching Rules

- Match every transaction against the imported Student Master using normalized Student ID.
- Existing Student ID with the same name: Matched Student.
- Existing Student ID with a different name: Student Identity Conflict.
- Unknown Student ID: Unmatched Student.
- Payment imports must never create a student automatically.
- Repeated Student IDs are normal and must not be treated as duplicate students.
- Transaction reference has priority for duplicate prevention when present.
- Merchant reference is the next duplicate key when transaction reference is missing.
- If both references are missing, use a review fingerprint built from normalized Student ID, amount, Bills, paidOn, payment status, and historical grade.
- Use the source-file checksum together with transaction reference, merchant reference, and batch history to prevent the same transaction from being posted twice.
- Every row must be classified as exactly one of:
  - New Transaction
  - Already Imported
  - Potential Duplicate
  - Review Required
  - Zero Amount – Review Required
  - Unmatched Student
  - Reference Conflict
  - Error

### Warning Expectations

- Phone values such as `9`, `999`, and blank values are preserved and flagged for review.
- Registered-on values equal to `-` are preserved and flagged for review.
- Legacy month spellings such as `HAMLIE` are normalized for comparison and flagged for review.
- Inconsistent legacy program/class naming is preserved as historical context and flagged for review.
- The raw payment status `Recieved` is normalized to `Received`.
- The workbook must not silently skip rows or invent student identities.

### Summary Expectations

- Source rows
- Processed rows
- Unique students
- New transactions
- Already imported transactions
- Potential duplicates
- Unmatched students
- Reference conflicts
- Missing-reference rows
- Zero-amount rows
- Warning rows
- Error rows
- Source total
- New transaction total
- Already imported total
- Review-required total
- Amount posted
- Difference

### Posting Rules

- Source Rows must reconcile to New + Already Imported + Potential Duplicate + Unmatched Student + Reference Conflict + Error rows.
- Source Total must reconcile to New Amount + Already Imported Amount + Review-Required Amount + Error Amount.
- Posting must be atomic for the approved new transactions.
- No row may be silently skipped.
- Daily received-payment imports and periodic fee imports use the same duplicate-prevention, matching, reconciliation, approval, and audit controls.
- No row may be silently skipped.
- Historical migration and ongoing daily imports use the same duplicate prevention, student matching, reconciliation, approval, and audit controls.
- Posted daily received-payment batches must persist in IndexedDB with payment records, allocations, source-row audit records, import issues, and batch metadata.
- Re-uploading the same daily file after a successful post must classify previously committed rows as Already Imported rather than creating duplicate payments.
- Daily received-payment reporting must derive collections from committed payment records, not from demonstration constants.

## Periodic Payment Sample Format

The sample file may be named `.xls` while internally being an Excel 2007+ workbook.
The current `AMC_Periodic_Payment_Template.xlsx` file only contains the periodic payment template headers and must not be treated as the actual `Legacy Finance Student Master / Fee Setup Import` workbook or as a student list.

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

## Legacy Finance Student Master / Fee Setup Import

The legacy workbook now has an official Finance import profile name: `Legacy Finance Student Master / Fee Setup Import`. The older `Legacy Student Master Report` wording is treated as a legacy alias only.

### Columns

| Column | Meaning |
|---|---|
| `Name` | Raw full name. |
| `Phone` | Raw phone number. |
| `Student Id` | Official student identifier. |
| `Grade` | Legacy grade or class marker from the source export. |
| `Branch` | Branch source value. |
| `Student Category` | Raw Finance fee category. |

### Normalization Rules

- Preserve the raw Student ID exactly as uploaded.
- Create a normalized Student ID separately by trimming, removing spaces around slashes, removing accidental internal spaces, normalizing case, and preserving all digits and leading zeros.
- Example: `lml /001/17` becomes `LML/001/17`.
- Preserve the full raw name and allow 4- or 5-part names without blocking solely for length.
- Preserve raw phone values exactly.
- Preserve raw branch values exactly.
- Do not remove leading zeros.
- Do not change prefixes.
- Do not merge records based only on names.
- Do not overwrite raw source values.
- Parse the final 4-digit suffix in `Grade` as the proposed intake/section and treat the preceding text as the proposed program when possible.
- Classify `4825` as `Legacy Branch Requires Mapping`.

### Duplicate and Conflict Rules

- Same normalized Student ID and identical identity/setup: `Duplicate Row` or `Already Exists`.
- Same normalized Student ID but different name: blocking identity conflict.
- Same normalized Student ID but different Grade or enrollment/setup values: enrollment/program conflict.
- Same full name but different Student IDs: potential name duplicate warning.
- Missing Student ID: blocking error.
- Short phone values such as `9`, `999`, and `4825` remain warnings and must be preserved exactly as uploaded.
- Duplicate normalized Student IDs within the same uploaded file must be grouped and compared.
- Exact repeated rows may be marked duplicate.
- Conflicting rows must be blocked.

### Preview Expectations

- Source rows
- New students
- Existing students
- Unique normalized IDs
- Duplicate-ID groups
- Identity conflicts
- Enrollment conflicts
- Potential name duplicates
- Missing IDs
- Warning rows
- Error rows
- Silently skipped rows

### Preview Columns

| Column | Meaning |
|---|---|
| Source Row | Original row number. |
| Raw Full Name | Unmodified source full name. |
| Proposed Name Split | Suggested display-name split for the full name. |
| Raw Student ID | Unmodified source student ID. |
| Normalized Student ID | Matching key used for Finance imports. |
| Phone | Raw phone value. |
| Legacy Grade | Legacy grade marker. |
| Proposed Program | Proposed program portion derived from `Grade`. |
| Proposed Intake/Section | Proposed intake or section portion derived from `Grade`. |
| Branch | Source branch. |
| Student Category | Raw Finance fee category. |
| Match Result | New student, existing student, duplicate row, blocking conflict, or missing ID. |
| Validation Result | Valid, warning, error, or duplicate. |
| Notes | Warning or conflict notes. |

### Post-Import Summary

- Total source rows
- New students created
- Existing students retained
- Unique normalized Student IDs
- Duplicate-ID groups
- Identity conflicts
- Enrollment conflicts
- Potential name duplicates
- Warning rows
- Error rows
- Missing IDs
- Silently skipped rows

### Finance Matching Rules

- Periodic payment and fee-obligation imports must match existing Student Master records by normalized Student ID.
- Received-payment imports must match existing Student Master records by normalized Student ID.
- Payment imports must not automatically create new students.
- Unknown Student IDs must go to an unmatched-student queue.
- Repeated payments for one student are not duplicate students.
- Transaction duplicates must later be identified using transaction reference and merchant reference, not Student ID alone.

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
