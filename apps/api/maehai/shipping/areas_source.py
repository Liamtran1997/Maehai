"""Turns the files of thailand-geography-json into our list, and says what differs from it (data/areas/README.md)."""
import json
from pathlib import Path


def read(folder: Path) -> list:
    """[code, Thai, English, [[Thai, English, [[Thai, English, postal codes]]]]], sorted so that two versions can be compared."""
    provinces, districts, subdistricts = (json.loads((folder / f"{n}.json").read_text(encoding="utf-8")) for n in ("provinces", "districts", "subdistricts"))
    subs, dists = {}, {}
    for s in subdistricts:
        codes = sorted(s["postalCodes"], key=lambda c: not c["isPrimary"])
        # One code needs no explanation. With several, each says which part of the subdistrict it is for.
        zips = [str(c["postalCode"]) for c in codes] if len(codes) == 1 else [[str(c["postalCode"]), c["detailTh"], c["detailEn"]] for c in codes]
        subs.setdefault(s["districtCode"], []).append([s["subdistrictNameTh"], s["subdistrictNameEn"], zips])
    for d in districts:
        dists.setdefault(d["provinceCode"], []).append([d["districtNameTh"], d["districtNameEn"], sorted(subs[d["districtCode"]])])
    return [[p["provinceCode"], p["provinceNameTh"], p["provinceNameEn"], sorted(dists[p["provinceCode"]])] for p in sorted(provinces, key=lambda p: p["provinceNameTh"])]


def write(rows: list, file: Path) -> None:
    """A line for each province, so a later update shows what changed."""
    file.write_text("[\n" + ",\n".join(json.dumps(r, ensure_ascii=False, separators=(",", ":")) for r in rows) + "\n]\n", encoding="utf-8")


def _flat(rows: list) -> dict[tuple[str, ...], tuple[str, list]]:
    out = {}
    for _, p, p_en, districts in rows:
        out[(p,)] = (p_en, [])
        for d, d_en, subs in districts:
            out[(p, d)] = (d_en, [])
            for s, s_en, zips in subs:
                out[(p, d, s)] = (s_en, zips)
    return out


def _codes(zips: list) -> str:
    return ", ".join(z if isinstance(z, str) else f"{z[0]} ({z[1]})" for z in zips)


def differences(ours: list, theirs: list) -> dict[str, list[str]]:
    """What changes if theirs replaces ours. Only the topmost place is named when a whole province or district is new or gone."""
    a, b = _flat(ours), _flat(theirs)
    name = " / ".join
    only = lambda x, y: [name(k) + (f": {_codes(x[k][1])}" if x[k][1] else "") for k in x if k not in y and (len(k) == 1 or k[:-1] in y)]
    both = [k for k in a if k in b]
    found = {
        "Added": only(b, a), "Removed": only(a, b),
        "Postal code": [f"{name(k)}: {_codes(a[k][1])} -> {_codes(b[k][1])}" for k in both if a[k][1] != b[k][1]],
        "English name": [f"{name(k)}: {a[k][0]} -> {b[k][0]}" for k in both if a[k][0] != b[k][0]],
    }
    return {k: v for k, v in found.items() if v}
