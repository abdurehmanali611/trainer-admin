"""Drop accidental volosync tables / migration rows from the shared Trainer DB.

Only removes known leftover table name prefixes from a volosync-admin copy.
Never touches accounts_*, fitness_*, or platform_billing_*.
"""

from django.core.management.base import BaseCommand
from django.db import connection

# Tables commonly created by tenants/approvals/inventory/sales/assets/user
# when someone ran migrate against the shared Trainer database.
SAFE_DROP_PREFIXES = (
    "tenants_",
    "approvals_",
    "inventory_",
    "sales_",
    "assets_",
    "user_",
)

# Django auth tables — Trainer OS uses accounts_trainer, not auth_user.
SAFE_DROP_EXACT = (
    "auth_user",
    "auth_group",
    "auth_permission",
    "auth_group_permissions",
    "auth_user_groups",
    "auth_user_user_permissions",
    "token_blacklist_outstandingtoken",
    "token_blacklist_blacklistedtoken",
)

SAFE_MIGRATION_APPS = (
    "tenants",
    "approvals",
    "inventory",
    "sales",
    "assets",
    "user",
    "token_blacklist",
)


class Command(BaseCommand):
    help = (
        "Remove volosync leftover tables and django_migrations rows from the "
        "shared Trainer DB (created by a mistaken migrate)."
    )

    def add_arguments(self, parser):
        parser.add_argument(
            "--execute",
            action="store_true",
            help="Actually drop tables / delete migration rows (default is dry-run).",
        )

    def handle(self, *args, **options):
        execute = bool(options["execute"])
        with connection.cursor() as cursor:
            cursor.execute("SHOW TABLES")
            tables = [row[0] for row in cursor.fetchall()]

        victims = []
        for name in tables:
            if name in SAFE_DROP_EXACT:
                victims.append(name)
                continue
            if any(name.startswith(prefix) for prefix in SAFE_DROP_PREFIXES):
                victims.append(name)

        if not victims:
            self.stdout.write(self.style.SUCCESS("No volosync leftover tables found."))
        else:
            self.stdout.write("Tables to drop:")
            for name in sorted(victims):
                self.stdout.write(f"  - {name}")

        if execute and victims:
            with connection.cursor() as cursor:
                cursor.execute("SET FOREIGN_KEY_CHECKS=0")
                for name in victims:
                    cursor.execute(f"DROP TABLE IF EXISTS `{name}`")
                    self.stdout.write(self.style.WARNING(f"Dropped {name}"))
                cursor.execute("SET FOREIGN_KEY_CHECKS=1")

        # Clear django_migrations rows for removed apps (table may or may not exist).
        if "django_migrations" in tables or any(t == "django_migrations" for t in tables):
            placeholders = ", ".join(["%s"] * len(SAFE_MIGRATION_APPS))
            sql = (
                f"DELETE FROM django_migrations WHERE app IN ({placeholders})"
            )
            if execute:
                with connection.cursor() as cursor:
                    cursor.execute(sql, SAFE_MIGRATION_APPS)
                    self.stdout.write(
                        self.style.WARNING(
                            f"Removed {cursor.rowcount} django_migrations row(s) "
                            f"for {', '.join(SAFE_MIGRATION_APPS)}"
                        )
                    )
            else:
                self.stdout.write(
                    f"Would delete django_migrations rows for: {', '.join(SAFE_MIGRATION_APPS)}"
                )

        if not execute:
            self.stdout.write(
                self.style.NOTICE("Dry-run only. Re-run with --execute to apply.")
            )
        else:
            self.stdout.write(self.style.SUCCESS("Cleanup done."))
