"""/django-admin/ is a window, not a door: owners can look at the raw records there, and nobody can change them.

Every change goes through the back office, where prices are logged, payments are checked and stock moves along.
To add a model, register it with `LookOnly`; tests/test_django_admin.py fails for anything that can be edited.
"""
from django.conf import settings
from django.contrib import admin
from django.shortcuts import redirect

from .enums import Role
from .permissions import role_of


def _is_owner(user) -> bool:
    profile = getattr(user, "staff_profile", None)
    return role_of(user) == Role.OWNER and user.is_staff and not (profile and profile.must_change_password)


class OwnerSite(admin.AdminSite):
    site_header = site_title = "Maehai records (read only)"

    def has_permission(self, request):
        return _is_owner(request.user)

    def login(self, request, extra_context=None):
        """There is one place to sign in, with its limits and its codes. The back office shares its session with these pages."""
        return redirect("admin:index" if self.has_permission(request) else settings.ADMIN_URL)

    def password_change(self, request, extra_context=None):
        return redirect(f"{settings.ADMIN_URL}/account")      # there it is limited and logged


class _LookOnly:
    def has_module_permission(self, request):
        return _is_owner(request.user)

    def has_view_permission(self, request, obj=None):
        return _is_owner(request.user)

    def has_add_permission(self, request, obj=None):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False


class LookOnly(_LookOnly, admin.ModelAdmin):
    pass


class LookOnlyInline(_LookOnly, admin.TabularInline):
    extra = 0
