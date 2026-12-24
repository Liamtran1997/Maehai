"""Apart from admin_site.py, because Django reads this before any model is ready."""
from django.contrib.admin.apps import AdminConfig


class OwnerAdminConfig(AdminConfig):
    default_site = "maehai.core.admin_site.OwnerSite"
