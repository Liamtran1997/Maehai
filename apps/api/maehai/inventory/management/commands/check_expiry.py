from django.core.management.base import BaseCommand

from maehai.inventory import lots


class Command(BaseCommand):
    help = "Take goods that expired off the online shop, and tell each branch once about what is expired or nearly."

    def handle(self, *args, **opts):
        if told := lots.new_day():
            self.stdout.write(f"told branches about {told} lots")
