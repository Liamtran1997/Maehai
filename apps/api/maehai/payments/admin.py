from django.contrib import admin

from maehai.core.admin_site import LookOnly

from .models import Payment, ReceivingAccount


@admin.register(Payment)
class PaymentAdmin(LookOnly):
    list_display = ("id", "order", "receiving_account", "amount_satang", "received_satang", "status", "slip_submitted_at", "decided_by")
    list_filter = ("status",)


@admin.register(ReceivingAccount)
class ReceivingAccountAdmin(LookOnly):
    list_display = ("id", "bank", "account_name", "status", "activated_at", "activated_by")
