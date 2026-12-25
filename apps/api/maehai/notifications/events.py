"""Turns order and payment changes into queued LINE messages. Call inside the transaction that made the change."""
from django.conf import settings

from . import texts
from .models import Outbox


def _queue(audience: str, recipient: str, kind: str, text: str, order) -> None:
    Outbox.objects.create(audience=audience, recipient=recipient, kind=kind, text=text, order=order)


def _staff(kind: str, text: str, order) -> None:
    for rid in settings.LINE_STAFF_IDS:
        _queue("staff", rid, kind, text, order)


def _customer(kind: str, text: str, order) -> None:
    if order.line_user_id:  # the customer has not connected LINE: nothing to send, the order page still shows status
        _queue("customer", order.line_user_id, kind, text, order)


def order_created(order) -> None:
    _staff("order_created", texts.staff_new_order(order), order)


def slip_submitted(order, amount_satang: int) -> None:
    _staff("slip_submitted", texts.staff_slip(order, amount_satang), order)


def fee_quoted(order) -> None:
    _customer("fee_quoted", texts.customer_fee_quoted(order), order)


def payment_confirmed(order) -> None:
    _customer("paid", texts.customer_paid(order), order)


def slip_rejected(order, reason: str) -> None:
    _customer("slip_rejected", texts.customer_slip_rejected(order, reason), order)


def paid_online(order) -> None:
    _staff("paid_online", texts.staff_paid_online(order), order)


def payment_short(order, received_satang: int, missing_satang: int) -> None:
    _customer("payment_short", texts.customer_payment_short(order, received_satang, missing_satang), order)


def qr_replaced(order, *, urgent: bool) -> None:
    _customer("qr_replaced", texts.customer_qr_replaced(order, urgent), order)


def account_changed(new, old, actor: str) -> None:
    _staff("account_changed", texts.staff_account_changed(new, old, actor), None)


def account_blocked(account, actor: str) -> None:
    _staff("account_blocked", texts.staff_account_blocked(account, actor), None)


def date_changed(order, was) -> None:
    _customer("date_changed", texts.customer_date_changed(order, was), order)


def ready(order) -> None:
    _customer("ready", texts.customer_ready(order), order)


def shipped(order) -> None:
    _customer("shipped", texts.customer_shipped(order), order)


def cancelled(order) -> None:
    _customer("cancelled", texts.customer_cancelled(order), order)


def background_problem(problem) -> None:
    _staff("background_problem", texts.staff_background_problem(problem), None)


def low_stock(variant, branch, available: int) -> None:
    _staff("low_stock", texts.staff_low_stock(variant, branch, available), None)


def restocked(variant, line_user_id: str) -> None:
    _queue("customer", line_user_id, "restocked", texts.customer_restocked(variant), None)


# ---- warehouse documents: a branch group gets its own alerts; without one, the shared staff group gets them

def _to_group(group_id: str, kind: str, text: str) -> None:
    Outbox.objects.create(audience="staff", recipient=group_id, kind=kind, text=text, order=None)


def _branch_group(branch) -> list[str]:
    return [branch.line_group_id] if branch.line_group_id else list(settings.LINE_STAFF_IDS)


def transfer_sent(doc) -> None:
    for rid in _branch_group(doc.to_branch):
        _to_group(rid, "transfer_sent", texts.staff_transfer_sent(doc))


def transfer_discrepancy(doc, return_doc) -> None:
    for rid in _branch_group(doc.from_branch):
        _to_group(rid, "transfer_discrepancy", texts.staff_transfer_discrepancy(doc, return_doc))


def return_sent(doc) -> None:
    for rid in _branch_group(doc.to_branch):
        _to_group(rid, "return_sent", texts.staff_return_sent(doc))


def expiring(branch, lots) -> None:
    for rid in _branch_group(branch):
        _to_group(rid, "expiring", texts.staff_expiring(branch, lots))


def stock_overdue(doc) -> None:
    for rid in settings.LINE_STAFF_IDS:
        _to_group(rid, "stock_overdue", texts.staff_stock_overdue(doc))
