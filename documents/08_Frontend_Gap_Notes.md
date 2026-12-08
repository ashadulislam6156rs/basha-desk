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

## Review notes

- This is a user-provided snapshot, not a verified code audit.
- Preserve the separation between platform subscription billing and tenant rent collection.
- Confirm backend endpoints, role permissions, and existing plan checklist dependencies before building each UI.
