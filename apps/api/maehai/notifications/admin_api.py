"""LINE messages that could not be sent: somebody has to tell the customer another way, or send them again."""
from datetime import datetime

from django.shortcuts import get_object_or_404
from django.utils import timezone
from ninja import Router, Schema

from maehai.core.auth import requires
from maehai.core.enums import Audit, Perm
from maehai.core.models import audit

from .models import Outbox

router = Router(tags=["admin-messages"])
SHOWN = 100


class FailedMessageOut(Schema):
    id: int
    created_at: datetime
    audience: str
    text: str
    error: str
    order: str | None


def _failed():
    return Outbox.objects.filter(status=Outbox.Status.FAILED).select_related("order")


def _list() -> list[dict]:
    return [{"id": m.id, "created_at": m.created_at, "audience": m.audience, "text": m.text, "error": m.last_error,
             "order": m.order.number if m.order else None} for m in _failed().order_by("-id")[:SHOWN]]


@router.get("/failed-messages", response=list[FailedMessageOut], auth=requires(Perm.SYSTEM_HEALTH))
def failed_messages(request):
    return _list()


def _settle(request, message_id: int, action: str, **changes) -> list[dict]:
    m = get_object_or_404(_failed(), pk=message_id)
    _failed().filter(pk=m.pk).update(**changes)
    audit(request, action, m.order.number if m.order else m.kind)
    return _list()


@router.post("/failed-messages/{message_id}/retry", response=list[FailedMessageOut], auth=requires(Perm.SYSTEM_HEALTH))
def retry_message(request, message_id: int):
    return _settle(request, message_id, Audit.MESSAGE_RETRY, status=Outbox.Status.PENDING, attempts=0, send_after=timezone.now())


@router.post("/failed-messages/{message_id}/dismiss", response=list[FailedMessageOut], auth=requires(Perm.SYSTEM_HEALTH))
def dismiss_message(request, message_id: int):
    return _settle(request, message_id, Audit.MESSAGE_DISMISS, status=Outbox.Status.DISMISSED)
