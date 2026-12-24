from django.contrib import admin, messages

from maehai.core.auth import actor_of

from . import services
from .models import Payment, PaymentStatus, ReceivingAccount


@admin.register(Payment)
class PaymentAdmin(admin.ModelAdmin):
    list_display = ("id", "order", "receiving_account", "amount_satang", "received_satang", "status", "slip_submitted_at", "decided_by")
    list_filter = ("status",)
    readonly_fields = ("order", "receiving_account", "amount_satang", "received_satang", "qr_payload", "expires_at", "slip_submitted_at", "confirmed_at", "decided_by")
    actions = ["confirm_selected"]

    @admin.action(description="Confirm the payment (slip checked)")
    def confirm_selected(self, request, queryset):
        for p in queryset.filter(status=PaymentStatus.SLIP_SUBMITTED):
            services.confirm(p, actor=actor_of(request))
        self.message_user(request, "Confirmed", messages.SUCCESS)


@admin.register(ReceivingAccount)
class ReceivingAccountAdmin(admin.ModelAdmin):
    """To look at only. Changing an account has rules (accounts.py) that this screen would skip."""

    list_display = ("id", "bank", "account_name", "status", "activated_at", "activated_by")

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False
