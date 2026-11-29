# trainer-admin BackEnd

Apex (platform admin) API for Trainer OS.

## Architecture

- Shares the **same MySQL** as `trainer/BackEnd` (`DB_NAME=Trainer`).
- **Schema owner:** `trainer/BackEnd` migrations only.
- **This service:** `admin_api` app with **unmanaged** models mapped to
  `accounts_trainer`, `platform_billing_*`, `fitness_*`.
- Volosync apps (`tenants`, `approvals`, `inventory`, `sales`, `assets`, `user`)
  were **deleted** from this repo. Do not restore or migrate them onto the Trainer DB.

## API

| Path | Purpose |
|------|---------|
| `POST /api/admin/auth/login/` | Apex login (Trainer `is_superuser=True`) |
| `GET  /api/admin/dashboard/summary/` | Dashboard counts |
| `GET  /api/admin/payments/pending/?kind=setup\|quarterly` | Payment queues |
| `POST /api/admin/payments/<id>/approve/` | Approve |
| `POST /api/admin/payments/<id>/reject/` | Reject with reason |
| `GET/POST /api/admin/trainers/` | List / create trainers (admin-created → free trial) |
| `GET  /health/` | Liveness |

Auth header: `Authorization: Bearer <access>` from admin login.  
JWT uses `JWT_SECRET` (keep in sync with trainer `.env`).

## Commands

```bash
# Create an Apex admin (writes into accounts_trainer)
python manage.py createadmin founder admin@example.com --password '…'

# Preview / remove accidental volosync tables from a bad migrate
python manage.py cleanup_volosync_tables
python manage.py cleanup_volosync_tables --execute

# migrate is a no-op here (MIGRATION_MODULES disabled)
python manage.py migrate
```

## Env

Copy from trainer `.env` for DB + `JWT_SECRET`. Aiven hosts get TLS automatically.
