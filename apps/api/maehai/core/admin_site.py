"""/django-admin/ is a window, not a door: owners can look at the raw records there, and nobody can change them.

Every change goes through the back office, where prices are logged, payments are checked and stock moves along.
To add a model, register it with `LookOnly`; tests/test_django_admin.py fails for anything that can be edited.
"""
from django import forms
from django.conf import settings
from django.contrib import admin
from django.contrib.admin.forms import AdminAuthenticationForm
from django.shortcuts import redirect

from .enums import Role
from .logins import staff_user
from .permissions import role_of
from .ratelimit import RateLimited


def _is_owner(user) -> bool:
    profile = getattr(user, "staff_profile", None)
    return role_of(user) == Role.OWNER and user.is_staff and not (profile and profile.must_change_password)


class OwnerLoginForm(AdminAuthenticationForm):
    def clean(self):
        username, password = self.cleaned_data.get("username"), self.cleaned_data.get("password")
        if username and password:
            try:
                self.user_cache = staff_user(self.request, username, password)
            except RateLimited as e:
                raise forms.ValidationError(f"Too many wrong passwords. Try again in {e.retry_after // 60 + 1} minutes.") from None
            if self.user_cache is None:
                raise self.get_invalid_login_error()
            self.confirm_login_allowed(self.user_cache)
        return self.cleaned_data

    def confirm_login_allowed(self, user):
        if not _is_owner(user):
            raise forms.ValidationError("Only the owner can sign in here. Everybody else uses the back office.")


class OwnerSite(admin.AdminSite):
    site_header = site_title = "Maehai records (read only)"
    login_form = OwnerLoginForm

    def has_permission(self, request):
        return _is_owner(request.user)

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
