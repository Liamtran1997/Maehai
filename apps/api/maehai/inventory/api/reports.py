"""Stock reconciliation report."""
import datetime as dt

from ninja import Router
from ninja.errors import HttpError

from maehai.core.auth import requires

from .. import reconcile
from ..access import branch_for
from ..schemas import ReconcileOut

router = Router()


@router.get("/reports/reconcile", response=ReconcileOut, auth=requires("inventory.view"))
def reconcile_report(request, branch: str, date_from: str, date_to: str):
    b = branch_for(request, branch)
    try:
        d1, d2 = dt.date.fromisoformat(date_from), dt.date.fromisoformat(date_to)
    except ValueError:
        raise HttpError(422, "วันที่ไม่ถูกต้อง") from None
    if d2 < d1 or (d2 - d1).days > 366:
        raise HttpError(422, "ช่วงวันที่ต้องไม่เกิน 1 ปี และวันสิ้นสุดต้องไม่ก่อนวันเริ่ม")
    out = reconcile.reconcile(b, d1, d2)
    return {"branch": out["branch"], "date_from": out["from"], "date_to": out["to"], "rows": out["rows"], "unbalanced": out["unbalanced"]}
