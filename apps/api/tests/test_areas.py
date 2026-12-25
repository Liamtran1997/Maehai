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
