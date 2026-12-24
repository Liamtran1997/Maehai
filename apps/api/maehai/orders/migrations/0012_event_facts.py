"""Turns the Thai sentences of older order events into data the front ends can show in either language.

A sentence it does not recognise stays as it is, in `detail`: the front ends then show that text.
Orders cancelled by the timer had the reason in the tracking number box; that is cleared, the reason is in the event.
"""
import re

from django.db import migrations

STATUS = {"รอร้านแจ้งค่าจัดส่ง": "pending_quote", "รอชำระเงิน": "waiting_payment", "ชำระแล้ว": "paid", "กำลังจัดเตรียม": "packing",
          "จัดส่งแล้ว": "shipped", "สำเร็จ": "done", "ยกเลิก": "cancelled"}
AMOUNT = r"฿([\d,]+\.\d\d)"
TIMED_OUT = re.compile(r"^หมดเวลาชำระเงิน (\d+) (นาที|ชั่วโมง)$")


def satang(text):
    return round(float(text.replace(",", "")) * 100)


def facts(kind, detail, branches):
    """(data, detail left over), or None when the sentence is not one the system wrote."""
    if kind == "terms":
        return {}, ""
    if kind == "created" and (m := re.match(rf"^(\d+) รายการ {AMOUNT}$", detail)):
        return {"lines": int(m[1]), "subtotal_satang": satang(m[2])}, ""
    if kind == "slip_submitted" and (m := re.match(rf"^{AMOUNT}$", detail)):
        return {"amount_satang": satang(m[1])}, ""
    if kind == "refunded" and (m := re.match(rf"^คืนเงินแล้ว {AMOUNT}$", detail)):
        return {"amount_satang": satang(m[1])}, ""
    if kind == "fee_quoted" and (m := re.match(rf"^ค่าจัดส่ง {AMOUNT}( \(แก้ไข\))?$", detail)):
        return {"amount_satang": satang(m[1]), "changed": bool(m[2])}, ""
    if kind == "branch" and (m := re.match(r"^จัดจากสาขา (.+)$", detail)):
        return {"branch": branches.get(m[1], ""), "name": m[1]}, ""
    if kind == "status":
        label, _, rest = detail.partition(": ")
        if label in STATUS:
            data = {"to": STATUS[label]}
            if m := TIMED_OUT.match(rest):
                return {**data, "reason": "unpaid", "minutes": int(m[1]) * (60 if m[2] == "ชั่วโมง" else 1)}, ""
            return data, "" if rest == "ยืนยันการชำระเงิน" else rest
    return None


def forwards(apps, schema_editor):
    Order, OrderEvent = apps.get_model("orders", "Order"), apps.get_model("orders", "OrderEvent")
    branches = dict(apps.get_model("inventory", "Branch").objects.values_list("name", "code"))
    changed = []
    for e in OrderEvent.objects.filter(data={}).iterator(chunk_size=1000):
        found = facts(e.kind, e.detail, branches)
        if found:
            e.data, e.detail = found
            changed.append(e)
        if len(changed) >= 500:
            OrderEvent.objects.bulk_update(changed, ["data", "detail"])
            changed = []
    OrderEvent.objects.bulk_update(changed, ["data", "detail"])
    Order.objects.filter(tracking_ref__startswith="หมดเวลาชำระเงิน").update(tracking_ref="")


class Migration(migrations.Migration):
    dependencies = [("orders", "0011_english_names"), ("inventory", "0008_english_names")]

    operations = [migrations.RunPython(forwards, migrations.RunPython.noop)]
