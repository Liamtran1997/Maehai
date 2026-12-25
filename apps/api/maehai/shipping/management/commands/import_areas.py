"""Makes data/areas/areas.json from the files of thailand-geography-json (data/areas/README.md)."""
import json
from pathlib import Path

from django.core.management.base import BaseCommand, CommandError

from maehai.shipping.areas import FILE


class Command(BaseCommand):
    help = "Rebuild the list of provinces, districts, subdistricts and postal codes from a folder with the downloaded files"

    def add_arguments(self, parser):
        parser.add_argument("folder", type=Path)

    def handle(self, folder: Path, **options):
        provinces, districts, subdistricts = (json.loads((folder / f"{n}.json").read_text(encoding="utf-8")) for n in ("provinces", "districts", "subdistricts"))
        subs, dists = {}, {}
        for s in subdistricts:
            codes = sorted(s["postalCodes"], key=lambda c: not c["isPrimary"])
            # One code needs no explanation. With several, each says which part of the subdistrict it is for.
            zips = [str(c["postalCode"]) for c in codes] if len(codes) == 1 else [[str(c["postalCode"]), c["detailTh"], c["detailEn"]] for c in codes]
            subs.setdefault(s["districtCode"], []).append([s["subdistrictNameTh"], s["subdistrictNameEn"], zips])
        for d in districts:
            if d["districtCode"] not in subs:
                raise CommandError(f"District {d['districtCode']} has no subdistricts")
            dists.setdefault(d["provinceCode"], []).append([d["districtNameTh"], d["districtNameEn"], sorted(subs[d["districtCode"]])])
        rows = [[p["provinceCode"], p["provinceNameTh"], p["provinceNameEn"], sorted(dists[p["provinceCode"]])] for p in sorted(provinces, key=lambda p: p["provinceNameTh"])]
        # A line for each province, so a later update shows what changed.
        FILE.write_text("[\n" + ",\n".join(json.dumps(r, ensure_ascii=False, separators=(",", ":")) for r in rows) + "\n]\n", encoding="utf-8")
        self.stdout.write(f"{len(rows)} provinces, {len(districts)} districts, {len(subdistricts)} subdistricts")
