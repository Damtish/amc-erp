# ERP Requirements

## Project Summary

This project will become a complete ERP and school management system for Africa Medical College.

## Branding

| Brand | Role | Notes |
|---|---|---|
| Africa Medical College logo | Primary branding | Use as the main institutional brand identity. |
| AMBER logo | Secondary branding | Later appears as "Powered by AMBER." |

## Delivery Scope

- Start with Finance and Registrar.
- Design the architecture so additional departments can be added later.
- Support executive oversight for President, Vice President, and CEO.

## Access Model

- Finance and Registrar are separate departmental portals with separate staff accounts and separate navigation.
- Finance users must only see Finance functions unless a specifically granted executive permission applies.
- Registrar users must only see Registrar and academic functions unless a specifically granted executive permission applies.
- Executive users are the cross-department exception and are intentionally separate from normal Finance and Registrar accounts.
- Do not expose hidden navigation items that the logged-in role cannot access.
- Department and branch assignments must influence what a staff account can see and do.

## System-Wide Rules

- Never guess unresolved business rules.
- Clearly mark uncertain rules as configurable or unresolved.
- Every important change must be audited.
- Store who performed an action, when it happened, the old value, the new value, the reason, the requester, and the approver.
- Use role-based and department-based permissions.
- Support separate permissions for `view`, `create`, `upload`, `edit`, `delete`, `submit`, `approve`, `print`, and `export`.
- Posted financial and academic records must never be silently deleted.
- Corrections must use controlled approval, reversal, or amendment workflows.
- Every dashboard number and graph should support drill-down to detailed records.

## Finance Module

### Required Capabilities

- Students
- Fee categories
- Fee structures
- Monthly tuition
- Registration fees
- Other fees
- Penalties
- Waivers
- Loans and payment plans
- Bank transactions
- Reconciliation
- Reports
- Approvals

### Academic Calendar and Fee Logic

| Topic | Requirement |
|---|---|
| Academic years | Support Ethiopian academic years. |
| Months | Support Meskerem, Tikimt, Hidar, Tahisas, Tir, Yekatit, Megabit, Miyaziya, Ginbot, Sene, Hamle, and Nehase. |
| Fee changes | Fee rates may change by academic year and payment category. |
| Student obligations | A student has individual monthly fee obligations and separate payment transactions. |

### Finance Record Fields

- Base fee
- Penalty
- Discount or waiver
- Total due
- Paid amount
- Balance

### Bank Transaction Fields

- Student name
- Student ID
- Merchant reference
- University transaction ID
- Bank transaction reference
- Amount
- Date and time
- Description or payment period
- Bank status

### Finance Status Rules

- Bank status such as "Received" is separate from ERP reconciliation and approval status.
- Sensitive edits to posted Finance records require executive approval from the President, Vice President, or CEO, based on current requirements.
- Even the Finance Head cannot freely change posted financial records.
- The Finance Head has broad Finance access and may assign limited permissions to workers.

### Finance Dashboard Targets

- Expected revenue
- Collected revenue
- Outstanding balances
- Paid, unpaid, and partial students
- Penalties
- Pending approvals
- Unmatched transactions
- Monthly trends

### Finance Import Workflow

- Finance staff may upload approved Excel or CSV files for payment obligations or fee records.
- The importer must detect the real workbook structure before parsing and must not trust filename extensions alone.
- The system must preserve raw uploaded values and separate normalized values for matching and reconciliation.
- Every source row must be read, validated, and shown in the preview unless the workbook cannot be parsed at all.
- Imports are atomic. A batch is either fully ready for approval or blocked until the blocking issues are resolved.
- No row may be silently skipped.
- Reconciliation must compare source row counts, valid rows, warnings, duplicates, and monetary totals before submission.
- Approved source imports may later be submitted by Finance for Finance approval.
- Corrections to already posted financial records remain a separate executive-approval workflow.

### Finance Report Export

- Finance reports may be exported as Excel or PDF when the user has the required export permission.
- Exports must respect the currently active filters and may only include Finance-visible fields.
- Registrar-only academic data must never appear in Finance exports.
- Export activity must later be written to the audit log with the applied filters, record count, and user context.
- Finance export filenames and report metadata should identify the academic year, branch, and generation details.

## Registrar Module

### Required Capabilities

- Student course results
- Semester GPA
- Cumulative GPA
- Transcripts
- Academic records

### Access and Department Rules

- Registrar Head can access all departments.
- Registrar Head can assign one or more departments to subordinate staff.
- Registrar staff may be limited to Medicine, Pharmacy, Medical Laboratory, Radiology, Nursing, Public Health, or other assigned departments.

### Import and Matching Rules

- Support Excel upload of course results.
- Match students by official student ID.
- Match courses by course code.
- Show import preview.
- Detect missing students, duplicates, invalid course codes, invalid marks, and mismatched records.

### Result Workflow

| State | Meaning |
|---|---|
| Draft | Result exists but is not yet submitted. |
| Submitted | Result has been sent for review. |
| Reviewed | Result has been checked. |
| Approved | Result has been approved. |
| Posted and Locked | Result is final and cannot be directly edited or deleted. |

### Grade Correction Rules

- Posted grades cannot be directly edited or deleted.
- Grade corrections require a request, a mandatory reason, approval, and full audit history.
- Store original mark or grade, proposed mark or grade, requester, approver, date and time, reason, supporting document, and GPA impact.

### GPA Rules

- Semester GPA should be calculated each semester.
- Cumulative GPA rules remain unresolved until the college provides the official file and formula.
- Transcript and GPA output must later match the college's exact Excel, PDF, and printed format.

### Registrar Dashboard Targets

- Pass counts
- Fail counts
- GPA distribution
- Pending results
- Filters by department, academic year, semester, course, program, branch, and batch or intake

## Finance and Registrar Connection

| Rule | Requirement |
|---|---|
| Academic clearance | Registrar access to protected student academic actions depends on Finance clearance. |
| Active status | A student becomes academically active after satisfying the required semester-payment rule. |
| Open rule | The exact number of months or required amount is not yet confirmed. |
| Locked state | When financially inactive, Registrar cannot edit grades, print GPA reports, print transcripts, or perform other protected actions. |
| Inquiry loop | Registrar may see limited financial-lock information and send an inquiry to Finance. |
| Inquiry record | Store the inquiry, reason, assigned Finance worker, response, dates, and resolution. |
| Finance role | Finance provides the financial-clearance status. |
| Registrar role | Registrar controls academic records and permissions. |

### Portal Boundary

- Finance may see only the minimum student identity information needed for payment processing and finance clearance.
- Finance must not display Registrar navigation, grades, course results, GPA, transcripts, or academic-record pages.
- Registrar must not display Finance navigation, payment transactions, bank references, balances, collection reports, penalties, or detailed Finance records.
- Registrar may see only a minimal financial-clearance indicator such as `Financially Active`, `Financially Inactive`, or `Clearance Pending`.
- Registrar cannot open the student’s detailed Finance account.
- Finance and Registrar may share the same official student identity record internally, but private records must remain department-scoped.
- Registrar inquiries to Finance must be controlled, recorded, and auditable as a future workflow.

## Executive Dashboard

The President, Vice President, and CEO should see:

- Current-year registrations
- Previous-year registrations
- Historical registrations by year
- Finance status
- Grade and academic-performance status
- Pending approvals
- Departmental performance
- Delays, exceptions, and staff activity

### Executive Filtering

- Academic year
- Department
- Program
- Branch
- Batch or intake
- Status

## Audit and Data Integrity

- Preserve the original source of truth whenever possible.
- Keep audit trails for all changes that affect posted records.
- Prefer append-only history or controlled reversal over destructive replacement.
- Make approval paths explicit in the data model and UI flow.
