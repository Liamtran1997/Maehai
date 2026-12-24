from django.core.management.base import BaseCommand

from maehai.payments import online, sandbox
from maehai.payments.gateways import is_sandbox


class Command(BaseCommand):
    help = "Ask the payment service about TrueMoney payments whose answer has not arrived. Run every minute."

    def handle(self, *args, **opts):
        if is_sandbox():
            sandbox.send_late_webhooks()
        self.stdout.write(f"Settled {online.sync_due()} payment(s).")
