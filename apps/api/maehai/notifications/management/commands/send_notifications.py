import logging
import time

from django.core.management.base import BaseCommand

from maehai.core import health
from maehai.notifications.delivery import deliver_pending

log = logging.getLogger(__name__)
WATCH_EVERY = 60            # seconds


class Command(BaseCommand):
    help = "Send queued LINE messages. Run with --loop as a long-lived worker, or from cron once a minute."

    def add_arguments(self, parser):
        parser.add_argument("--loop", action="store_true")
        parser.add_argument("--interval", type=int, default=5, help="Seconds between polls with --loop")

    def handle(self, *args, loop, interval, **opts):
        watched = float("-inf")
        while True:
            counts = deliver_pending()
            if any(counts.values()):
                self.stdout.write(str(counts))
            if not loop:
                return
            if time.monotonic() - watched >= WATCH_EVERY:
                watched = time.monotonic()
                health.beat(health.WORKER)
                try:
                    health.alert_staff()
                except Exception:
                    log.exception("could not check the background programs")
            time.sleep(interval)
