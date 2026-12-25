"""Addresses are chosen from a list, and the postal code follows (docs/specs/checkout.md, part 10)."""
import pytest

pytestmark = pytest.mark.django_db
GOOD = {"address_line": "99/1", "subdistrict": "บุ่งหวาย", "district": "วารินชำราบ", "province": "อุบลราชธานี", "postal_code": "34310"}


def areas(client, province):
    code = next(p["code"] for p in client.get("/api/shipping/areas").json() if p["name"] == province)
    return {d["name"]: {s["name"]: s for s in d["subdistricts"]} for d in client.get(f"/api/shipping/areas/{code}").json()}


def test_the_whole_country_is_there(client):
    provinces = client.get("/api/shipping/areas").json()
    assert len(provinces) == 77 and {"code": 34, "name": "อุบลราชธานี", "name_en": "Ubon Ratchathani"} in provinces
    from maehai.shipping.areas import provinces as every
    subs = [s for p in every() for d in p["districts"] for s in d["subdistricts"]]
    assert len(subs) > 7400 and all(s["name"] and s["name_en"] and s["postal_codes"] for s in subs)
    assert all(len(z["code"]) == 5 and z["code"].isdigit() for s in subs for z in s["postal_codes"])


def test_a_subdistrict_brings_its_postal_code(client):
    assert areas(client, "อุบลราชธานี")["วารินชำราบ"]["บุ่งหวาย"]["postal_codes"] == [{"code": "34310", "where": "", "where_en": ""}]


def test_several_postal_codes_say_which_part_each_is_for(client):
    codes = areas(client, "กรุงเทพมหานคร")["บางเขน"]["ท่าแร้ง"]["postal_codes"]
    assert [c["code"] for c in codes] == ["10220", "10230"] and all(c["where"] and c["where_en"] for c in codes)


def test_browsers_may_keep_the_lists_and_an_unknown_province_is_refused(client):
    assert "max-age" in client.get("/api/shipping/areas/34")["Cache-Control"]
    r = client.get("/api/shipping/areas/999")
    assert r.status_code == 404 and "max-age" not in r.get("Cache-Control", "")


@pytest.mark.parametrize("missing", GOOD)
def test_a_parcel_needs_every_part(place, missing):
    r = place(shipping_method="parcel", address={**GOOD, missing: " "})
    assert r.status_code == 422 and r.json()["code"] == "ADDRESS_INCOMPLETE"


@pytest.mark.parametrize("wrong", [{"province": "Ubon"}, {"province": "ศรีสะเกษ"}, {"district": "เมืองอุบลราชธานี"}, {"subdistrict": "ไม่มีจริง"}])
def test_parts_that_do_not_belong_together_are_refused(place, wrong):
    r = place(shipping_method="parcel", address={**GOOD, **wrong})
    assert r.status_code == 422 and r.json()["code"] == "ADDRESS_UNKNOWN"


def test_the_customer_may_correct_the_postal_code(place):
    o = place(shipping_method="parcel", address={**GOOD, "postal_code": "34190"})
    assert o.status_code == 201 and o.json()["postal_code"] == "34190" and o.json()["subdistrict"] == "บุ่งหวาย"


def test_picking_up_needs_no_address(place):
    assert place(address={"province": "x"}).status_code == 201


# ---------- the list may be behind
NEW = {**GOOD, "district": "อำเภอใหม่", "subdistrict": "ตำบลใหม่", "unlisted": True}


def test_a_place_the_list_does_not_have_can_still_be_ordered_to(place, staff_client, settings):
    from maehai.notifications.models import Outbox

    settings.LINE_STAFF_IDS = ["Cstaff"]
    r = place(shipping_method="parcel", address=NEW)
    assert r.status_code == 201 and r.json()["subdistrict"] == "ตำบลใหม่"
    seen = staff_client.get(f"/api/admin/orders/{r.json()['number']}").json()
    assert seen["address_unlisted"] is True and "ตรวจก่อนส่ง" in Outbox.objects.get(kind="order_created").text


def test_typing_a_place_that_is_on_the_list_needs_no_second_look(place, settings):
    from maehai.notifications.models import Outbox

    settings.LINE_STAFF_IDS = ["Cstaff"]
    assert place(shipping_method="parcel", address={**GOOD, "unlisted": True}).json()["address_unlisted"] is False
    assert "ตรวจก่อนส่ง" not in Outbox.objects.get(kind="order_created").text


@pytest.mark.parametrize(("change", "status"), [({"district": ""}, 422), ({"postal_code": "123"}, 422), ({"province": "x" * 81}, 422)])
def test_typing_by_hand_does_not_switch_off_the_other_checks(place, change, status):
    assert place(shipping_method="parcel", address={**NEW, **change}).status_code == status


def test_a_newer_list_says_what_changed():
    from maehai.shipping.areas_source import differences

    ours = [[34, "อุบล", "Ubon", [["ก", "Ko", [["ก1", "K1", ["34000"]], ["ก2", "K2", ["34001"]]]], ["ข", "Kho", [["ข1", "Kh1", ["34002"]]]]]]]
    theirs = [[34, "อุบล", "Ubon", [["ก", "Kor", [["ก1", "K1", ["34009"]], ["ก3", "K3", [["34003", "ม.1", "Moo 1"], ["34004", "ม.2", "Moo 2"]]]]], ["ค", "Khor", [["ค1", "C1", ["34005"]]]]]]]
    assert differences(ours, ours) == {}
    assert differences(ours, theirs) == {
        "Added": ["อุบล / ก / ก3: 34003 (ม.1), 34004 (ม.2)", "อุบล / ค"], "Removed": ["อุบล / ก / ก2: 34001", "อุบล / ข"],
        "Postal code": ["อุบล / ก / ก1: 34000 -> 34009"], "English name": ["อุบล / ก: Ko -> Kor"]}
