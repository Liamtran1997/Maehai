"""Is everything that runs in the background still running? docs/specs/operations.md, part 1.

The worker, the scheduler, each of its jobs and the backup leave a heartbeat when they have done their work. `problems()`
says which of them went quiet. Three ways to hear about it: the back office shows it to owners and managers, the worker
sends it to the staff's LINE, and /api/health/full answers 503 for a monitor outside this server. Only the last one still
works when the whole server, or the worker itself, is down.
"""
from datetime import datetime, timedelta

from django.conf import settings
from django.utils import timezone

from . import messages as msg
from . import ratelimit
from .errors import Message
from .models import Heartbeat

WORKER, SCHEDULER, BACKUP = "worker", "scheduler", "backup"
QUIET = timedelta(minutes=5)
BACKUP_EVERY = timedelta(hours=30)                # a daily backup may start and end at other times of the day

# What the scheduler runs, and the minutes between runs.
JOBS = {"sync_payments": 1, "expire_unpaid_orders": 5, "alert_overdue_slips": 60, "check_expiry": 60, "prune_web_events": 24 * 60, "forget_customers": 24 * 60}


def beat(name: str, *, now: datetime | None = None) -> None:
    Heartbeat.objects.update_or_create(name=name, defaults={"at": now or timezone.now()})


def _job(name: str) -> str:
    return f"job:{name}"


def job_done(name: str) -> None:
    beat(_job(name))


def problems(now: datetime | None = None) -> list[Message]:
    from maehai.notifications.models import Outbox

    found = []
    if settings.WATCH_BACKGROUND:
        now = now or timezone.now()
        last = dict(Heartbeat.objects.values_list("name", "at"))
        quiet = lambda name, limit: name not in last or now - last[name] > limit
        if quiet(WORKER, QUIET):
            found.append(msg.WORKER_STOPPED)
        if quiet(SCHEDULER, QUIET):
            found.append(msg.SCHEDULER_STOPPED)
        else:
            found += [msg.JOB_FAILING(job=job) for job, minutes in JOBS.items() if quiet(_job(job), timedelta(minutes=3 * minutes + 10))]
        if quiet(BACKUP, BACKUP_EVERY):
            found.append(msg.BACKUP_MISSING)
    if settings.RATE_LIMIT_ENABLED and not ratelimit.counting():
        found.append(msg.LIMITS_OFF)
    if failed := Outbox.objects.filter(status=Outbox.Status.FAILED).count():
        found.append(msg.LINE_NOT_SENT(count=failed))
    return found


def alert_staff() -> None:
    """Tell the staff's LINE once about each problem, and again only if it comes back. Run by the worker, so it never reports
    itself, and messages LINE refused are left out: the answer to those is not another message."""
    from maehai.notifications import events as notify

    current = {f"alert:{p.code}:{p.params.get('job', '')}": p for p in problems() if p.code not in (msg.WORKER_STOPPED.code, msg.LINE_NOT_SENT.code)}
    told = set(Heartbeat.objects.filter(name__startswith="alert:").values_list("name", flat=True))
    Heartbeat.objects.filter(name__in=told - set(current)).delete()
    for name in current.keys() - told:
        notify.background_problem(current[name])
        beat(name)
