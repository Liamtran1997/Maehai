from django.core.management.base import BaseCommand

from maehai.orders import privacy
from maehai.orders.services import normalize_phone


class Command(BaseCommand):
    help = ("Remove who the customer was from orders older than CUSTOMER_DATA_KEEP_YEARS (0 = keep). Runs every day in the scheduler. "
            "--phone 0812345678: the finished orders of one customer who asked for it, now. --dry-run: only count.")

    def add_arguments(self, parser):
        parser.add_argument("--phone", default="")
        parser.add_argument("--dry-run", action="store_true")

    def handle(self, *args, phone, dry_run, **opts):
        orders = privacy.of_customer(normalize_phone(phone)) if phone else privacy.due()
        if dry_run:
            self.stdout.write(f"{orders.count()} orders would lose their customer's data")
            return
        done = privacy.forget_all(orders)
        if not phone:
            privacy.forget_old_restock_requests()
        if done or phone:
            self.stdout.write(f"{done} orders no longer say who the customer was")
