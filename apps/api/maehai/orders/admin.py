from django.contrib import admin

from maehai.core.admin_site import LookOnly, LookOnlyInline

from .models import Order, OrderEvent, OrderItem


class ItemInline(LookOnlyInline):
    model = OrderItem
    fields = ("sku", "product_name", "variant_label", "unit_price_satang", "quantity")


class EventInline(LookOnlyInline):
    model = OrderEvent
    fields = ("created_at", "actor", "kind", "detail")
    readonly_fields = ("created_at",)


@admin.register(Order)
class OrderAdmin(LookOnly):
    list_display = ("number", "customer_name", "phone", "status", "subtotal_satang", "shipping_fee_satang", "created_at")
    list_filter = ("status", "shipping_method")
    search_fields = ("number", "customer_name", "phone")
    exclude = ("public_token",)          # it opens the customer's own order page
    inlines = [ItemInline, EventInline]
