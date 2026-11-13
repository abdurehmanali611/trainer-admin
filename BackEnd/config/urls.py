"""Apex console API — shared Trainer DB via admin_api only.

Legacy volosync routes (`/api/tenants/`, inventory, sales, …) were removed.
The Next.js console should call `/api/admin/…` (see admin_api.urls).
"""

from django.conf import settings
from django.conf.urls.static import static
from django.http import JsonResponse
from django.urls import include, path


def health(_request):
    return JsonResponse({"ok": True, "service": "trainer-admin"})


urlpatterns = [
    path("health/", health),
    # Primary Apex API (login, trainers, payments, pricing, chat, …).
    path("api/admin/", include("admin_api.urls")),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
