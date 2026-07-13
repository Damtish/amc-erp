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
| Exact duplicate-matching key for periodic payment imports | Needed to confirm which imported rows count as duplicates versus new obligations. |
| Whether source status "Pending" should always remain a warning | Needed to keep the prototype aligned with the college's final import rules. |

## Additional Notes

- Mark each unresolved item as configurable until the college provides an official answer.
- Do not hardcode assumed values into finance or registrar workflows.
- Keep these questions visible to guide future implementation decisions.
- Keep the Finance and Registrar portal boundary explicit until an official access matrix is confirmed.
