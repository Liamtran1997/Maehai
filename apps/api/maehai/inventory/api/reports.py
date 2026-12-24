"""Stock reconciliation report."""
import datetime as dt

from ninja import Router

from maehai.core.auth import requires
from maehai.core.enums import Perm
from maehai.core.errors import ApiError

from .. import messages as msg
from .. import reconcile
from ..access import branch_for
from ..schemas import ReconcileOut

router = Router()


@router.get("/reports/reconcile", response=ReconcileOut, auth=requires(Perm.INVENTORY_VIEW))
def reconcile_report(request, branch: str, date_from: str, date_to: str):
    b = branch_for(request, branch)
    try:
        d1, d2 = dt.date.fromisoformat(date_from), dt.date.fromisoformat(date_to)
    except ValueError:
        raise ApiError(422, msg.BAD_DATE) from None
    if d2 < d1 or (d2 - d1).days > 366:
        raise ApiError(422, msg.BAD_DATE_RANGE)
    out = reconcile.reconcile(b, d1, d2)
    return {"branch": out["branch"], "date_from": out["from"], "date_to": out["to"], "rows": out["rows"], "unbalanced": out["unbalanced"]}
