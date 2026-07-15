# Open Questions

## Unresolved Business Rules

| Question | Why it matters |
|---|---|
| Official company spelling: AMBER or Ambar | Affects branding, labels, and legal references. |
| Exact official college name | Needed for headers, transcripts, and institutional records. |
| Exact semester-payment clearance rule | Controls academic lock and protected actions. |
| Whether one semester equals three months | Affects fee obligations and clearance logic. |
| Partial-payment rules | Determines when a student is active or locked. |
| Overpayment handling | Needed for reconciliation and credit balances. |
| One payment covering multiple months | Affects allocation and ledger rules. |
| Exact penalty calculation and deadlines | Required for finance automation. |
| Meaning of PH and other fee-category codes | Needed to map imported fee data correctly. |
| Meaning of Loan | Determines accounting and student balance treatment. |
| Registration-fee frequency | Affects billing cycles. |
| Official GPA and cumulative-GPA calculation | Needed for academic correctness. |
| Repeated, failed, transferred, exempted, and withdrawn course rules | Affects transcripts and GPA logic. |
| Official transcript format | Required for matching the college's output. |
| Exact grade-change approval chain | Needed for controlled corrections. |
| Exact Finance correction approval chain | Needed for posted financial record changes. |
| Meaning of "by boss" on the Registrar dashboard | Could mean batch, but must not be assumed. |
| Complete department, program, branch, section, and intake lists | Needed for permissions, filters, and imports. |
| Exact executive cross-department access scope | Needed to define which executive roles can drill into both portals. |
| Whether `4825` maps to a specific branch code or remains a review-only legacy branch marker | Needed to finalize branch mapping without guessing. |
| Whether the official Student Master / Fee Setup import should accept extra columns or reject them as unsupported | Needed to keep future uploads deterministic. |
| Whether 4- or 5-part names should always remain in the proposed display-name split order used by the parser | Needed to keep the preview consistent with the source workbook. |
| Exact legacy transaction-status labels beyond `Recieved` | Needed to map additional historical payment states consistently. |
| Exact Bills format variants in historical received transaction CSVs | Needed to split period and academic year without guessing unusual legacy encodings. |

## Additional Notes

- Mark each unresolved item as configurable until the college provides an official answer.
- Do not hardcode assumed values into finance or registrar workflows.
- Keep these questions visible to guide future implementation decisions.
- Keep the Finance and Registrar portal boundary explicit until an official access matrix is confirmed.
- The finance import profiles are separate: Legacy Finance Student Master / Fee Setup Import, Periodic Student Payment / Fee Obligation Import, Legacy All Payments / Received Transaction Import, and Legacy Daily Received Payments Import.
- The current Student Master prototype persists browser-local posted data in IndexedDB only; production will still require a server database and server-side transaction processing.
- Cumulative daily received-payment uploads are supported as overlapping date-range reports, but Finance review is still required for rows with missing references or zero amounts.
- The Finance Students page may show diagnostic origin labels so committed Student Master records can be separated from older prototype/demo rows and from records missing a valid batch reference.
