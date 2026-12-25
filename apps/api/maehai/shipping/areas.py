"""Provinces, districts, subdistricts and their postal codes. Read from a file, not the database: they are the same everywhere
and change about once a year. An order stores the Thai names, which is what goes on the parcel."""
import json
from functools import cache

from django.conf import settings

FILE = settings.BASE_DIR / "data" / "areas" / "areas.json"


def _codes(rows) -> list[dict]:
    return [{"code": r, "where": "", "where_en": ""} if isinstance(r, str) else {"code": r[0], "where": r[1], "where_en": r[2]} for r in rows]


@cache
def _all() -> dict[int, dict]:
    return {code: {"code": code, "name": th, "name_en": en, "districts": [
        {"name": dth, "name_en": den, "subdistricts": [{"name": sth, "name_en": sen, "postal_codes": _codes(zips)} for sth, sen, zips in subs]}
        for dth, den, subs in districts]} for code, th, en, districts in json.loads(FILE.read_text(encoding="utf-8"))}


def provinces() -> list[dict]:
    return list(_all().values())


def districts(province_code: int) -> list[dict] | None:
    found = _all().get(province_code)
    return found and found["districts"]


def exists(province: str, district: str, subdistrict: str) -> bool:
    """Whether these Thai names belong together. The postal code is not looked at: the customer may know better than the list."""
    named = lambda rows, name: next((r for r in rows if r["name"] == name), None)
    p = named(provinces(), province)
    d = p and named(p["districts"], district)
    return bool(d and named(d["subdistricts"], subdistrict))
