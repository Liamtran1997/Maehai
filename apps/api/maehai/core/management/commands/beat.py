from django.core.management.base import BaseCommand

from maehai.core import health


class Command(BaseCommand):
    help = "Record that something outside the app has done its work. deploy/backup.sh runs `beat backup` when a backup is complete."

    def add_arguments(self, parser):
        parser.add_argument("name", choices=[health.BACKUP])

    def handle(self, *args, name, **opts):
        health.beat(name)
