"""Makes data/areas/areas.json from the files of thailand-geography-json (data/areas/README.md)."""
from pathlib import Path

from django.core.management.base import BaseCommand

from maehai.shipping import areas_source
from maehai.shipping.areas import FILE


class Command(BaseCommand):
    help = "Rebuild the list of provinces, districts, subdistricts and postal codes from a folder with the downloaded files"

    def add_arguments(self, parser):
        parser.add_argument("folder", type=Path)

    def handle(self, folder: Path, **options):
        rows = areas_source.read(folder)
        areas_source.write(rows, FILE)
        self.stdout.write(f"{len(rows)} provinces, {sum(len(p[3]) for p in rows)} districts, {sum(len(d[2]) for p in rows for d in p[3])} subdistricts")
