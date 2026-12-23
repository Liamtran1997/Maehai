"""Puts the draft English texts of data/english.json into the shop's content. Only empty English boxes are filled, and
only while the Thai text is still the one that was translated, so nothing staff wrote is ever changed."""
import json

from django.conf import settings
from django.core.management.base import BaseCommand
from django.db import transaction

from maehai.catalog.models import Category, Product, ProductVariant
from maehai.inventory.models import Branch
from maehai.shipping.models import ShippingMethod

MODELS = {"category": Category, "product": Product, "variant": ProductVariant, "shipping": ShippingMethod, "branch": Branch}


class Command(BaseCommand):
    help = "Fill empty English texts from data/english.json"

    def add_arguments(self, parser):
        parser.add_argument("--dry-run", action="store_true", help="Show what would be filled, write nothing")

    @transaction.atomic
    def handle(self, *, dry_run=False, **_):
        drafts = json.loads((settings.BASE_DIR / "data" / "english.json").read_text(encoding="utf-8"))
        total = 0
        for key, texts in drafts.items():
            if key.startswith("_"):
                continue
            kind, field = key.split(".")
            for thai, english in texts.items():
                rows = MODELS[kind].objects.filter(**{field: thai, f"{field}_en": ""})
                n = rows.count() if dry_run else rows.update(**{f"{field}_en": english})
                if n:
                    self.stdout.write(f"{key}: {thai} -> {english} ({n})")
                total += n
        self.stdout.write(f"{'Would fill' if dry_run else 'Filled'} {total}")
