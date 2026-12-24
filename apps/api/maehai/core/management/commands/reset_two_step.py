from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand, CommandError

from maehai.core.enums import Audit
from maehai.core.models import AuditLog, TwoStep


class Command(BaseCommand):
    help = "Turn two-step sign-in off for an owner who lost both the phone and the recovery codes. For others an owner does it in the back office."

    def add_arguments(self, parser):
        parser.add_argument("username")

    def handle(self, *args, username, **opts):
        user = get_user_model().objects.filter(username=username).first()
        if user is None or not TwoStep.objects.filter(user=user).delete()[0]:
            raise CommandError(f"{username} does not use two-step sign-in")
        AuditLog.objects.create(actor="server", action=Audit.TWO_STEP_RESET, target=username)
        self.stdout.write(f"{username} now signs in with the password alone")
