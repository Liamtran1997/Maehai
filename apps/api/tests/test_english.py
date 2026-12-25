"""The shop's own content in two languages, and messages that do not depend on one (docs/specs/english.md)."""
from datetime import timedelta

import pytest
from django.core.management import call_command
from django.utils import timezone

from maehai.analytics.api import clean_path
from maehai.catalog.models import Category, Product, ProductVariant, Promotion
from maehai.inventory.models import Branch
from maehai.notifications.models import Outbox
from maehai.orders.models import Order
from maehai.shipping.models import ShippingMethod
from tests.test_campaigns import body as campaign_body
from tests.warehouse import PEPPER

pytestmark = pytest.mark.django_db
JSON = "application/json"
EN = {"HTTP_X_LANGUAGE": "en"}
SLUG = "moo-yo-black-pepper"


@pytest.fixture
def translated(seeded):
    Product.objects.filter(slug=SLUG).update(name_en="Black Pepper Moo Yo", subtitle_en="Yellow band", description_en="Made fresh")
    Category.objects.filter(slug="moo-yo").update(name_en="Moo Yo")
    ProductVariant.objects.filter(sku=PEPPER).update(label_en="Medium")
    ShippingMethod.objects.filter(code="pickup-srinarong").update(name_en="Pickup, Srinarong branch", description_en="173 Srinarong Rd")


def product(client, **headers):
    return client.get(f"/api/catalog/products/{SLUG}", **headers).json()


# ---------- what customers read ----------
def test_thai_is_the_default_and_the_browser_language_is_ignored(client, translated):
    thai = product(client)
    assert thai["name"] == "หมูยอพริกไทยดำ" and thai["category"]["name"] == "หมูยอ"
    assert product(client, HTTP_ACCEPT_LANGUAGE="en-US,en;q=0.9") == thai
    assert product(client, HTTP_X_LANGUAGE="fr") == thai


def test_english_catalog(client, translated):
    p = product(client, **EN)
    assert (p["name"], p["subtitle"], p["description"], p["category"]["name"]) == ("Black Pepper Moo Yo", "Yellow band", "Made fresh", "Moo Yo")
    assert next(v for v in p["variants"] if v["sku"] == PEPPER)["label"] == "Medium"
    listed = client.get("/api/catalog/products?category=moo-yo", **EN).json()
    assert "Black Pepper Moo Yo" in [x["name"] for x in listed]
    assert "Moo Yo" in [c["name"] for c in client.get("/api/catalog/categories", **EN).json()]
    methods = {m["code"]: m for m in client.get("/api/shipping/methods", **EN).json()}
    assert methods["pickup-srinarong"]["name"] == "Pickup, Srinarong branch"
    assert methods["pickup-srinarong"]["description"] == "173 Srinarong Rd"


def test_missing_english_falls_back_to_thai(client, seeded):
    assert product(client, **EN)["name"] == "หมูยอพริกไทยดำ"


def test_the_language_does_not_leak_into_the_next_request(client, translated):
    assert product(client, **EN)["name"] == "Black Pepper Moo Yo"
    assert product(client)["name"] == "หมูยอพริกไทยดำ"


@pytest.mark.parametrize("headers", [{}, EN])
def test_search_finds_both_languages(client, translated, headers):
    for q in ("พริกไทยดำ", "black pepper"):
        assert [p["slug"] for p in client.get("/api/catalog/products", {"q": q}, **headers).json()] == [SLUG]


def test_promotions_say_what_they_take_off_as_data(client, translated):
    Promotion.objects.create(name="ลดสงกรานต์", name_en="Songkran sale", kind="percent", value=10, scope="all", starts_at=timezone.now())
    ten = {"kind": "percent", "value": 10, "max_satang": None}
    assert product(client)["promotion"]["discount"] == ten and product(client)["promotion"]["name"] == "ลดสงกรานต์"
    p = product(client, **EN)
    assert (p["promotion"]["discount"], p["promotion"]["name"], p["discount"]) == (ten, "Songkran sale", ten)


# ---------- messages: the same code whatever the language ----------
def post(client, url, data, **headers):
    return client.post(url, data, content_type=JSON, **headers)


def test_errors_do_not_depend_on_the_language(client, seeded, order_payload):
    bad = order_payload(phone="123")
    r = post(client, "/api/orders", bad).json()
    assert r == {"code": "BAD_PHONE", "detail": "This phone number is not valid", "params": {}} == post(client, "/api/orders", bad, **EN).json()
    r = post(client, "/api/orders", order_payload(items=[{"sku": PEPPER, "quantity": 100}])).json()
    assert r == {"code": "ITEM_QUANTITY_RANGE", "detail": "Quantity must be between 1 and 99", "params": {"max": 99}}


def test_product_names_inside_an_error_follow_the_language(client, translated, stocked, order_payload):
    body = order_payload(items=[{"sku": PEPPER, "quantity": 9}], shipping_method="pickup-srinarong")
    r = post(client, "/api/orders", body, **EN)
    assert r.status_code == 409 and r.json()["params"]["items"] == [{"name": "Black Pepper Moo Yo", "size": "Medium", "left": 5}]
    assert post(client, "/api/orders", body).json()["params"]["items"][0]["name"] == "หมูยอพริกไทยดำ"


# ---------- orders ----------
def test_an_english_order_is_stored_in_thai_and_shown_in_english(client, translated, order_payload):
    r = post(client, "/api/orders", order_payload(items=[{"sku": PEPPER, "quantity": 1}], shipping_method="pickup-srinarong"), **EN)
    assert r.status_code == 201, r.content
    o = r.json()
    assert (o["items"][0]["product_name"], o["items"][0]["variant_label"]) == ("Black Pepper Moo Yo", "Medium")
    assert o["status"] == "waiting_payment" and o["shipping_method"]["name"] == "Pickup, Srinarong branch"
    item = Order.objects.get().items.get()
    assert (item.product_name, item.variant_label) == ("หมูยอพริกไทยดำ", "กลาง")          # what the shop packs from
    assert not any("Black Pepper" in row.text for row in Outbox.objects.all())
    thai = client.get(f"/api/orders/{o['number']}?token={o['token']}").json()
    assert thai["items"][0]["product_name"] == "หมูยอพริกไทยดำ"


def test_order_history_is_data(client, translated, place, staff_client):
    o = place(shipping_method="parcel", address={"address_line": "99/1 ถ.ชยางกูร", "subdistrict": "ในเมือง", "district": "เมืองอุบลราชธานี", "province": "อุบลราชธานี", "postal_code": "34000"}).json()
    r = post(staff_client, f"/api/admin/orders/{o['number']}/fee", {"fee_satang": 5000})
    assert r.status_code == 200, r.content
    post(staff_client, f"/api/admin/orders/{o['number']}/status", {"status": "cancelled"})
    events = client.get(f"/api/orders/{o['number']}?token={o['token']}").json()["events"]
    assert [(e["kind"], e["data"]) for e in events[1:]] == [("fee_quoted", {"amount_satang": 5000, "changed": False}), ("status", {"to": "cancelled"})]
    assert events[0]["data"]["lines"] == 2 and all(e["detail"] == "" for e in events)


# ---------- the back office always gets both ----------
def test_staff_edit_both_languages_and_never_see_english_in_the_thai_box(staff_client, translated):
    p = next(x for x in staff_client.get("/api/admin/catalog/products", **EN).json() if x["slug"] == SLUG)
    assert (p["name"], p["name_en"], p["subtitle_en"]) == ("หมูยอพริกไทยดำ", "Black Pepper Moo Yo", "Yellow band")
    assert p["category"]["name"] == "หมูยอ"
    assert next(v for v in p["variants"] if v["sku"] == PEPPER)["label_en"] == "Medium"
    data = {k: p[k] for k in ("slug", "name", "name_en", "subtitle", "description", "bands", "badge")}
    data |= {"category_slug": "moo-yo", "description_en": "New text", "ingredients_en": "Pork", "storage_note_en": "Keep cold",
             "variants": [{k: v[k] for k in ("label", "label_en", "sku", "price_satang", "weight_grams")} for v in p["variants"]]}
    r = staff_client.put(f"/api/admin/catalog/products/{p['id']}", data, content_type=JSON)
    assert r.status_code == 200, r.content
    row = Product.objects.get(slug=SLUG)
    assert (row.description_en, row.ingredients_en, row.storage_note_en) == ("New text", "Pork", "Keep cold")
    assert ProductVariant.objects.get(sku=PEPPER).label_en == "Medium"


def test_category_english_name(staff_client, translated):
    c = next(x for x in staff_client.get("/api/admin/catalog/categories").json() if x["slug"] == "moo-yo")
    assert c["name_en"] == "Moo Yo"
    body = {"name": c["name"], "name_en": "Vietnamese sausage", "slug": c["slug"]}
    assert staff_client.put(f"/api/admin/catalog/categories/{c['id']}", body, content_type=JSON).json()["name_en"] == "Vietnamese sausage"


# ---------- campaigns ----------
def test_campaign_texts_and_button(client, staff_client, settings):
    settings.SHOP_PUBLIC_URL = "https://shop.test"
    r = post(staff_client, "/api/admin/campaigns", campaign_body(
        bar_enabled=True, bar_text="ส่งฟรี", bar_text_en="Free delivery week", hero_title="สงกรานต์", hero_cta_url="/products",
        starts_at=(timezone.now() - timedelta(hours=1)).isoformat()))
    assert r.status_code in (200, 201), r.content
    c = r.json()
    assert c["bar_text_en"] == "Free delivery week"
    copy = post(staff_client, f"/api/admin/campaigns/{c['id']}/duplicate", {}).json()
    assert copy["bar_text_en"] == "Free delivery week"
    assert post(staff_client, f"/api/admin/campaigns/{c['id']}/publish", {}).status_code == 200
    live = client.get("/api/shop/campaign/current", **EN).json()
    assert live["bar_text"] == "Free delivery week" and live["hero_title"] == "สงกรานต์"     # no English title: Thai
    go = f"/api/shop/campaign/{c['id']}/go"
    assert client.get(go)["Location"] == "https://shop.test/products"
    assert client.get(f"{go}?lang=en")["Location"] == "https://shop.test/en/products"


# ---------- usage statistics ----------
def test_order_numbers_stay_out_of_english_paths():
    assert clean_path("/en/orders/MH-2569-000001?t=secret") == "/en/orders/:number"
    assert clean_path("/orders/MH-2569-000001") == "/orders/:number"


# ---------- the draft translations ----------
def test_fill_english_only_fills_empty_boxes(seeded, capsys):
    Product.objects.filter(slug=SLUG).update(name_en="Owner's own name")
    call_command("fill_english", dry_run=True)
    assert Category.objects.get(slug="moo-yo").name_en == ""                       # a dry run writes nothing
    call_command("fill_english")
    p = Product.objects.get(slug=SLUG)
    assert p.name_en == "Owner's own name" and p.subtitle_en == "Yellow band"
    assert ProductVariant.objects.get(sku=PEPPER).label_en == "Medium"
    assert ShippingMethod.objects.get(code="train").name_en == "Train station"
    for model, field in ((Product, "name"), (Product, "subtitle"), (ProductVariant, "label"), (Category, "name"), (Branch, "name"),
                         (ShippingMethod, "name"), (ShippingMethod, "description")):       # everything seeded has a draft
        missing = model.objects.filter(**{f"{field}_en": ""}).exclude(**{field: ""})
        assert list(missing.values_list(field, flat=True)) == [], (model.__name__, field)
    capsys.readouterr()
    call_command("fill_english")
    assert "0" in capsys.readouterr().out.splitlines()[-1]                         # running it again changes nothing


def test_fill_english_does_not_translate_a_text_staff_have_changed(seeded):
    """The drafts belong to the Thai text they were made from. New Thai text must not get an old translation."""
    Product.objects.filter(slug=SLUG).update(name="หมูยอสูตรใหม่")
    call_command("fill_english")
    assert Product.objects.get(slug=SLUG).name_en == ""
