from django.contrib import admin

from maehai.core.admin_site import LookOnly, LookOnlyInline

from .models import Category, Product, ProductVariant


class VariantInline(LookOnlyInline):
    model = ProductVariant


@admin.register(Product)
class ProductAdmin(LookOnly):
    list_display = ("name", "category", "is_active", "sort_order")
    list_filter = ("category", "is_active")
    search_fields = ("name", "name_en", "slug")
    inlines = [VariantInline]


@admin.register(Category)
class CategoryAdmin(LookOnly):
    list_display = ("name", "slug", "sort_order")
