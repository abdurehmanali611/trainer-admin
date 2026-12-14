"""Django settings for trainer-admin BackEnd.

This service talks to the **shared Trainer MySQL** (same DB as the trainer app).
Schema ownership lives in `trainer/BackEnd` migrations. This project only
exposes the Apex console API via `admin_api` (unmanaged models).

Volosync leftovers (`tenants`, `approvals`, `inventory`, `sales`, `assets`,
`user`) are intentionally NOT installed — migrating them onto Trainer creates
wrong tables (e.g. FK to missing `auth_user`) and pollutes the shared DB.
"""

from datetime import timedelta
from pathlib import Path

from decouple import Csv, config

BASE_DIR = Path(__file__).resolve().parent.parent

SECRET_KEY = config("SECRET_KEY", default="dev-trainer-admin-secret-key")
DEBUG = config("DEBUG", cast=bool, default=True)
ALLOWED_HOSTS = config("ALLOWED_HOSTS", cast=Csv(), default="*")

INSTALLED_APPS = [
    # No django.contrib.auth/admin/sessions — those expect auth_user /
    # auth_permission / django_session on the shared Trainer DB. Apex auth is
    # admin_api JWT against accounts_trainer.
    "django.contrib.contenttypes",
    "django.contrib.staticfiles",
    "corsheaders",
    "rest_framework",
    # Shared-DB Apex API (unmanaged models → accounts_* / platform_billing_* /
    # fitness_* tables owned by trainer/BackEnd).
    "admin_api",
]

MIDDLEWARE = [
    "corsheaders.middleware.CorsMiddleware",
    "django.middleware.security.SecurityMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "config.urls"
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"
WSGI_APPLICATION = "config.wsgi.application"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
            ],
        },
    },
]

import pymysql

pymysql.install_as_MySQLdb()

_db_host = config("DB_HOST", default="127.0.0.1")
_db_options: dict = {
    "init_command": "SET sql_mode='STRICT_TRANS_TABLES'",
    "charset": "utf8mb4",
}
# Aiven (and most cloud MySQL) require TLS.
if config("DB_SSL", default="", cast=str).strip().lower() in ("1", "true", "yes", "on") or (
    _db_host not in ("localhost", "127.0.0.1", "::1") and "aivencloud.com" in _db_host
):
    _db_options["ssl"] = {}

DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.mysql",
        "NAME": config("DB_NAME", default="Trainer"),
        "USER": config("DB_USER", default="root"),
        "PASSWORD": config("DB_PASSWORD", default=""),
        "HOST": _db_host,
        "PORT": config("DB_PORT", default="3306"),
        "OPTIONS": _db_options,
        "CONN_MAX_AGE": config("DB_CONN_MAX_AGE", cast=int, default=60),
    }
}

# Never create Django/auth/volosync tables on the shared Trainer DB.
# Schema is owned by trainer/BackEnd. admin_api models are unmanaged=False=False
# (managed = False).
MIGRATION_MODULES = {
    "contenttypes": None,
    "admin_api": None,
}

LANGUAGE_CODE = "en-us"
TIME_ZONE = "Africa/Addis_Ababa"
USE_I18N = True
USE_TZ = True
STATIC_URL = "static/"
MEDIA_URL = "media/"
MEDIA_ROOT = BASE_DIR / "media"
STATIC_ROOT = BASE_DIR / "staticfiles"

# admin_api authenticates with its own JWT (Trainer superuser). Do not require
# Django/session auth on every DRF view.
REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": (),
    # django.contrib.auth is intentionally not installed (see INSTALLED_APPS), and
    # DRF's default AnonymousUser lives in django.contrib.auth.models — importing
    # it raised RuntimeError (500) on every unauthenticated request, login included.
    "UNAUTHENTICATED_USER": None,
    "UNAUTHENTICATED_TOKEN": None,
    "DEFAULT_PERMISSION_CLASSES": ("rest_framework.permissions.AllowAny",),
    "DEFAULT_RENDERER_CLASSES": ("rest_framework.renderers.JSONRenderer",),
    "EXCEPTION_HANDLER": "config.exceptions.envelope_exception_handler",
}

CORS_ALLOW_ALL_ORIGINS = DEBUG
CORS_ALLOWED_ORIGINS = config(
    "CORS_ALLOWED_ORIGINS",
    cast=Csv(),
    default="http://localhost:3000,http://127.0.0.1:3000",
)

# Same JWT_SECRET as trainer/BackEnd when sharing the Trainer database.
JWT_SECRET = config("JWT_SECRET", default=SECRET_KEY)
ACCESS_TOKEN_LIFETIME_SECONDS = config(
    "ACCESS_TOKEN_LIFETIME_SECONDS", cast=int, default=60 * 60 * 12
)
REFRESH_TOKEN_LIFETIME_SECONDS = config(
    "REFRESH_TOKEN_LIFETIME_SECONDS", cast=int, default=60 * 60 * 24 * 7
)
