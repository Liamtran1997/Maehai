from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path

from .api import api

urlpatterns = [
    path("django-admin/", admin.site.urls),
    path("api/sandbox/", include("maehai.payments.sandbox")),      # 404 unless PAYMENTS_MODE=sandbox
    path("api/", api.urls),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
