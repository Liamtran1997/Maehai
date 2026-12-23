"""Staff-only stock management: branches, stock levels, materials, sources and warehouse documents.

Every endpoint names the permission it needs (requires). On top of that, a person only sees and acts on the
branches assigned to them (see access.py). Owners and managers see every branch.
"""
from ninja import Router

from . import counts, documents, materials, reports, stock

router = Router(tags=["admin-inventory"])
for _part in (stock, materials, documents, counts, reports):
    router.add_router("", _part.router)
