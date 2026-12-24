"""Lists active staff who are not assigned to any branch. They see no stock and no orders. Run it before an update and
after hiring; assign branches on the staff page."""
from django.core.management.base import BaseCommand

from maehai.core.enums import Perm
from maehai.core.models import StaffProfile
from maehai.core.permissions import ALL_BRANCH_ROLES, ROLES


class Command(BaseCommand):
    help = "List active staff without a branch: they cannot see any order or stock"

    def handle(self, *args, **opts):
        lost = [p for p in StaffProfile.objects.filter(user__is_active=True, branches__isnull=True).select_related("user")
                if p.role not in ALL_BRANCH_ROLES and Perm.ORDERS_VIEW in ROLES[p.role]["permissions"]]
        for p in lost:
            self.stdout.write(f"{p.user.get_username()} ({ROLES[p.role]['label']})")
        self.stdout.write(f"{len(lost)} staff without a branch")
