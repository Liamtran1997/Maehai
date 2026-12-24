"""A new product is hidden, counted, and can get its first goods before customers see it. docs/specs/product-management.md"""
import pytest

from maehai.catalog.models import ProductVariant
from tests.warehouse import CENTRAL, stock_in

pytestmark = pytest.mark.django_db
JSON = "application/json"


def new(c, **over):
    body = {"category_slug": "moo-yo", "slug": "moo-yo-new", "name": "หมูยอใหม่", "is_active": False, "variants": [{"label": "เล็ก", "sku": "new-s", "price_satang": 5000}], **over}
    r = c.post("/api/admin/catalog/products", body, content_type=JSON)
    assert r.status_code == 201, r.content
    return r.json(), body


def test_from_new_to_sold(staff_client, client, seeded):
    p, body = new(staff_client)
    assert ProductVariant.objects.get(sku="new-s").track_stock is True and p["variants"][0]["available"] == 0
    assert client.get("/api/catalog/products/moo-yo-new").status_code == 404
    row = next(r for r in staff_client.get("/api/admin/inventory/stock").json() if r["sku"] == "new-s")
    assert row["is_hidden"] is True
    stock_in(staff_client, CENTRAL, "new-s", 5)
    assert client.get("/api/catalog/products/moo-yo-new").status_code == 404            # goods alone do not put it in the shop
    staff_client.put(f"/api/admin/catalog/products/{p['id']}", {**body, "is_active": True}, content_type=JSON)
    assert client.get("/api/catalog/products/moo-yo-new").json()["variants"][0]["available"] == 5


def test_made_to_order_is_chosen_on_purpose_and_only_once(staff_client, seeded):
    p, body = new(staff_client, variants=[{"label": "เล็ก", "sku": "new-s", "price_satang": 5000, "track_stock": False}])
    assert ProductVariant.objects.get(sku="new-s").track_stock is False
    staff_client.put(f"/api/admin/catalog/products/{p['id']}", {**body, "variants": [{**body["variants"][0], "track_stock": True}]}, content_type=JSON)
    assert ProductVariant.objects.get(sku="new-s").track_stock is False                 # later it is switched in the warehouse, with its own rules


def test_a_product_that_is_not_in_the_shop_is_not_sent_to_a_branch(staff_client, seeded):
    new(staff_client)
    stock_in(staff_client, CENTRAL, "new-s", 5)
    r = staff_client.post("/api/admin/inventory/documents/transfers", {"to_branch": "changsanit", "vehicle": "x", "lines": [{"sku": "new-s", "quantity": 1}]}, content_type=JSON)
    assert r.json()["code"] == "UNKNOWN_SKU"
