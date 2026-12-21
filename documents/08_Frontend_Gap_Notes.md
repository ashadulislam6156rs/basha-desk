# Frontend Gap Notes — Backend Modules

Captured from the workspace module review shared on 2026-12-08. Treat this as an implementation planning note; verify current routes and permissions before starting each module.

## Backend exists, workspace UI is missing or incomplete

| Module | Backend capability noted | Frontend gap noted |
|---|---|---|
| Payments | Record rent payments, FIFO allocation, void | No payment recording UI on the invoice page |
| Deposits | View and adjust security deposits | No workspace UI |
| Expenses | Create expenses, categories, receipts, summaries | No workspace UI |
| Maintenance | Requests, status, assignment, comments, attachments | No workspace UI |
| Notices | Create notices and send SMS/email | No workspace UI |
| Notifications | SMS/email queue and sending | Backend job only; no workspace UI |
| Documents | Upload/download files | No workspace UI; renter document sharing is an open consideration |
| Ledger | Double-entry accounting, trial balance, journal | No workspace UI |
| Reports | Rent roll, dues, collection, occupancy, profit/loss, CSV | No workspace UI |
| Workspace audit | Tenant-level audit log | No tenant UI; platform audit page exists |
| Imports | CSV upload, validation, commit | No workspace UI |

Workspace menu at the time of review showed Dashboard, Properties, Spaces, Space Types, Renters, Agreements, Invoices, Charge Types, Settings, and Plan & Billing.

## Existing frontend outside the workspace modules

- Offers: workspace owner page has a card; platform admin has a UI.
- Blog-like public page: public page exists; admin comment moderation exists.

## Backend modules reported as empty

`identity`, `ai`, and `common` were reported as empty in the review. Re-check before implementation.

## Suggested implementation order

1. Payments — add payment recording from invoices; include allocation and void workflows where supported.
2. Deposits.
3. Expenses and Reports — prioritize owner workflows.
4. Maintenance and Notices.
5. Ledger, Imports, Workspace Audit, and Documents.

## Implementation progress (2026-12-08)

- Payments: invoice payment form with idempotency key, payment list, and permission-gated void workflow added.
- Deposits: list, transaction history, and deposit-to-open-invoice adjustment added.
- Expenses: list, create, category create/activate/deactivate, receipt attach/download, and void added.
- Reports: summary, rent roll, dues/aging, collections, occupancy, and profit/loss views with CSV export added.
- Maintenance: request list/create, status transitions, assignment, comments, and attachment upload/download added.
- Notices: audience/channel selection, draft creation, recipient/read details, send confirmation, and draft deletion added; SMS/email are queued for the notification worker.
- Frontend TypeScript check still reports existing errors in generated platform route types, agreement advance payment input, and workspace access settings; no errors were reported in the new module files at the last check.
- Notifications: top-bar bell, unread count, recent notification list, read/mark-all-read/dismiss, and internal link navigation added.
- Still to implement: Documents UI, Ledger UI, Imports UI, and Workspace Audit UI.
- Next suggested step: Documents UI (upload, preview/download), followed by Ledger, Imports, and Workspace Audit.

## Review notes

- This is a user-provided snapshot, not a verified code audit.
- Preserve the separation between platform subscription billing and tenant rent collection.
- Confirm backend endpoints, role permissions, and existing plan checklist dependencies before building each UI.
