"""Compares our list of places with a newer download. Run every month by .github/workflows/areas.yml."""
import json
from pathlib import Path

from django.core.management.base import BaseCommand

from maehai.shipping import areas_source
from maehai.shipping.areas import FILE

SHOWN = 100            # of each kind; an issue on GitHub has a size limit


class Command(BaseCommand):
    help = "Print what differs between our list of places and a folder with the downloaded files, as Markdown. Nothing when they are the same"
    requires_system_checks = []

    def add_arguments(self, parser):
        parser.add_argument("folder", type=Path)

    def handle(self, folder: Path, **options):
        found = areas_source.differences(json.loads(FILE.read_text(encoding="utf-8")), areas_source.read(folder))
        for kind, lines in found.items():
            self.stdout.write(f"### {kind} ({len(lines)})\n")
            for line in lines[:SHOWN]:
                self.stdout.write(f"- {line}")
            if len(lines) > SHOWN:
                self.stdout.write(f"- ... and {len(lines) - SHOWN} more")
            self.stdout.write("")
