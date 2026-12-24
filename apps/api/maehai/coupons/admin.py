from django.contrib import admin

from maehai.core.admin_site import LookOnly

from .models import Coupon, CouponRedemption


@admin.register(Coupon)
class CouponAdmin(LookOnly):
    list_display = ("code", "name", "kind", "value", "is_active", "starts_at", "ends_at")
    search_fields = ("code", "name")


@admin.register(CouponRedemption)
class CouponRedemptionAdmin(LookOnly):
    list_display = ("coupon", "order", "phone", "discount_satang", "created_at", "released_at")
