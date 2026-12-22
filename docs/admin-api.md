# trainer-admin API

All Apex console traffic goes through **`/api/admin/`** on the unified Django backend in `trainer/BackEnd` (`admin_api`).

Schema lives in `trainer/BackEnd`. Admin models are unmanaged maps onto that schema.

## Auth

- `POST /api/admin/auth/login/`
- `POST /api/admin/auth/refresh/`

## Core

| Method | Path | Notes |
|--------|------|-------|
| GET | `/api/admin/dashboard/summary/` | Portfolio counts |
| GET/POST | `/api/admin/trainers/` | List / create (admin-created → free trial) |
| GET | `/api/admin/trainers/<id>/` | Detail |
| PATCH | `/api/admin/trainers/<id>/billing/` | Fees, trial, hold |
| POST | `/api/admin/trainers/<id>/access/` | suspend / ban / delete / restore / release_hold |
| GET | `/api/admin/trainers/<id>/payments/` | History |
| GET | `/api/admin/payments/pending/?kind=setup\|quarterly` | Queues |
| POST | `/api/admin/payments/<id>/approve/` | Approve |
| POST | `/api/admin/payments/<id>/reject/` | Reject with reason |
| GET/POST | `/api/admin/pricing/` | Catalog (setup + quarterly) |
| GET/POST | `/api/admin/sales-agents/` | Field team |
| GET | `/api/admin/clients/` | Clients across trainers |
| PATCH | `/api/admin/clients/<id>/access/` | Enable/disable client login |
| GET | `/api/admin/audit/` | Apex audit log |
| GET | `/api/admin/signups/` | Current-month signups |
| GET/POST | `/api/admin/chat/…` | Trainer chat |

Billing is **quarterly**, not yearly. There is no `/api/tenants/` surface.
