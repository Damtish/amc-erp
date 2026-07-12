<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes - APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

# Codex Instructions

## Before Making Changes

- Read `docs/ERP_REQUIREMENTS.md`, `docs/IMPORT_FORMATS.md`, and `docs/OPEN_QUESTIONS.md` before changing application behavior.
- Treat unresolved business rules as configurable or explicitly unresolved.
- Do not invent finance, registrar, approval, or GPA rules when the source material is incomplete.
- Do not modify unrelated files.

## Core Product Rules

- Preserve audit history for important actions.
- Never silently discard imported data.
- Keep permissions role-based and department-based.
- Treat Finance and Registrar as separate portals unless the task explicitly concerns a cross-department executive exception.
- Separate permissions for `view`, `create`, `upload`, `edit`, `delete`, `submit`, `approve`, `print`, and `export`.
- Use controlled correction, reversal, or amendment workflows for posted records.
- Protect posted academic and financial records from silent deletion.

## Engineering Rules

- Use secure, maintainable TypeScript.
- Add validation and automated tests for financial and academic logic.
- Preserve raw imported values and normalized values separately.
- Keep UI and source changes scoped to the task only.
- Explain the files created or modified after each task.

## Working Style

- Confirm assumptions in writing when a rule is unresolved.
- Prefer explicit types and small, testable modules.
- Keep new logic compatible with future departments, executive dashboards, and audit workflows.
