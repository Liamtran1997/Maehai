"""Bugs found in docs/notes/2026-12-24-smoke-test-ux.md. The names carry their numbers."""
from pathlib import Path

import pytest
from django.utils import timezone

from maehai.catalog.models import ProductVariant
from maehai.coupons.models import Coupon
from maehai.notifications import texts
from maehai.orders.models import Order
from tests.test_reports import paid_order
from tests.warehouse import PEPPER, send_and_confirm

pytestmark = pytest.mark.django_db
ONE = [{"sku": PEPPER, "quantity": 1}]


def test_b2_an_order_is_refused_when_the_customer_saw_another_price(place, seeded):
    price = ProductVariant.objects.get(sku=PEPPER).price_satang
    r = place(items=ONE, expected_goods_satang=price - 1500)
    assert r.status_code == 409 and r.json()["code"] == "PRICE_CHANGED"
    assert r.json()["params"] == {"was_satang": price - 1500, "now_satang": price} and Order.objects.count() == 0
    assert place(items=ONE, expected_goods_satang=price).status_code == 201
    assert place(items=ONE).status_code == 201                                   # a page opened before this field existed


def test_b2_the_expected_total_is_the_one_after_the_code(place, seeded):
    Coupon.objects.create(code="TEN", name="x", kind="amount", value=1000, starts_at=timezone.now())
    price = ProductVariant.objects.get(sku=PEPPER).price_satang
    assert place(items=ONE, coupon_code="TEN", expected_goods_satang=price).status_code == 409
    assert place(items=ONE, coupon_code="TEN", expected_goods_satang=price - 1000).status_code == 201


def test_b5_a_pickup_order_is_handed_over_not_shipped(place, staff_client):
    n, _ = paid_order(place, staff_client)
    move = lambda to: staff_client.post(f"/api/admin/orders/{n}/status", {"status": to}, content_type="application/json")
    move("packing")
    r = move("shipped")
    assert r.status_code == 409 and r.json()["code"] == "PICKUP_NOT_SHIPPED" and Order.objects.get(number=n).status == "packing"
    assert move("done").status_code == 200


def test_b7_messages_about_a_slip_open_that_slip(stocked, settings):
    from maehai.inventory.models import Document

    settings.ADMIN_URL = "https://shop.test/admin"
    doc = Document.objects.get(number=send_and_confirm(stocked, "changsanit", [(PEPPER, 1)])["number"])
    link = f"https://shop.test/admin/warehouse/documents/{doc.number}"
    for text in (texts.staff_transfer_sent(doc), texts.staff_transfer_discrepancy(doc, None), texts.staff_return_sent(doc), texts.staff_stock_overdue(doc)):
        assert link in text


def test_b1_the_shop_image_carries_its_public_folder():
    dockerfile = Path("../../deploy/Dockerfile.shop").read_text(encoding="utf-8")
    assert "/repo/apps/shop/public ./apps/shop/public" in dockerfile
