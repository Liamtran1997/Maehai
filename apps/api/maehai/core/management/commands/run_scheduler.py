"""A tiny scheduler for the Docker deployment, so no cron or extra tooling is needed.

Runs the periodic jobs on a fixed interval until stopped. Each job runs in its own try/except:
one failure is logged and retried next round, it never stops the loop. What ran is recorded, see core/health.py.
"""
import logging
import time

from django.core.management import call_command
from django.core.management.base import BaseCommand

from maehai.core import health

log = logging.getLogger(__name__)


class Command(BaseCommand):
    help = "Run the periodic jobs in core/health.py (JOBS) on their own intervals. Use --once to run every job a single time and exit."

    def add_arguments(self, parser):
        parser.add_argument("--once", action="store_true")

    def handle(self, *args, once, **opts):
        next_run = dict.fromkeys(health.JOBS, 0.0)
        while True:
            now = time.monotonic()
            for name, minutes in health.JOBS.items():
                if once or now >= next_run[name]:
                    try:
                        call_command(name)
                        health.job_done(name)
                    except Exception:
                        log.exception("scheduled job %s failed", name)
                    next_run[name] = now + minutes * 60
            try:
                health.beat(health.SCHEDULER)
            except Exception:
                log.exception("the scheduler could not leave its heartbeat")
            if once:
                return
            time.sleep(30)
