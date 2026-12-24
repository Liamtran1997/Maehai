from django.contrib import admin

from maehai.core.admin_site import LookOnly

from .models import Outbox


@admin.register(Outbox)
class OutboxAdmin(LookOnly):
    list_display = ("id", "created_at", "audience", "kind", "status", "attempts", "last_error")
    list_filter = ("status", "audience", "kind")
