import pytest
from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.test import Client
from django.utils import timezone

from maehai.shipping.schedule import earliest_fulfillment_date


@pytest.fixture(autouse=True)
def _isolate(settings, tmp_path):
    from django.core.cache import cache

    cache.clear()
    settings.PASSWORD_HASHERS = ["django.contrib.auth.hashers.MD5PasswordHasher"]   # the real one is slow on purpose; tests sign in all the time
    settings.RATE_LIMIT_ENABLED = False   # most tests place many orders from one address; rate limit tests switch it on
    settings.MEDIA_ROOT = tmp_path
    settings.PRIVATE_MEDIA_ROOT = tmp_path / "private"


@pytest.fixture
def seeded(db):
    call_command("seed_catalog")
    call_command("seed_shipping")
    call_command("seed_inventory")
    receiving_account()


def receiving_account(number="0812345678", bank="SCB", status="active"):
    """The account customers pay into. An active one replaces what the migration made from this computer's own settings."""
    from maehai.payments.models import ReceivingAccount

    if status == "active":
        ReceivingAccount.objects.all().delete()
    return ReceivingAccount.objects.create(id_type="phone", promptpay_id=number, bank=bank, account_name="Mae Hai", status=status,
                                           name_checked_at=timezone.now(), activated_at=timezone.now() if status == "active" else None)


def make_staff(username="owner", role="owner", password="pw-test-123", must_change=False):
    from maehai.core.models import StaffProfile

    u = get_user_model().objects.create_user(username, password=password, is_staff=True)
    StaffProfile.objects.create(user=u, role=role, must_change_password=must_change)
    return u


def login_as(username, password="pw-test-123"):
    c = Client()
    r = c.post("/api/auth/login", {"username": username, "password": password}, content_type="application/json")
    assert r.status_code == 200, r.content
    return c


@pytest.fixture
def staff_client(db):
    """Logged in as the owner: can do everything. Role-specific tests use `as_role`."""
    make_staff("owner", "owner")
    return login_as("owner")


@pytest.fixture
def as_role(db):
    """as_role("sales") -> a client logged in as a new staff member with that role."""
    from maehai.inventory.models import Branch

    made = {}

    def go(role):
        if role not in made:                      # asking for the same role twice returns the same person
            u = make_staff(f"user-{role}", role)
            if role in ("sales", "warehouse"):       # works at every branch there is
                u.staff_profile.branches.set(Branch.objects.all())
            made[role] = login_as(f"user-{role}")
        return made[role]
    return go


@pytest.fixture
def order_payload():
    def make(**over):
        base = {
            "items": [{"sku": "moo-yo-black-pepper-2", "quantity": 1}, {"sku": "naem-pork-1", "quantity": 2}],
            "customer_name": "สมชาย ใจดี", "phone": "081-234-5678", "shipping_method": "pickup-srinarong",
            "requested_date": earliest_fulfillment_date().isoformat(), "accepted_terms": True,
        }
        return {**base, **over}
    return make


@pytest.fixture
def place(client, order_payload, seeded):
    def go(**over):
        return client.post("/api/orders", order_payload(**over), content_type="application/json")
    return go


@pytest.fixture
def stocked(seeded, staff_client):
    """Track both items; Srinarong has 5 pepper + 5 naem, Changsanit has 5 naem and no pepper."""
    from maehai.catalog.models import ProductVariant
    from tests.warehouse import NAEM, PEPPER, stock_in

    ProductVariant.objects.filter(sku__in=[PEPPER, NAEM]).update(track_stock=True)
    stock_in(staff_client, "srinarong", PEPPER, 5)
    stock_in(staff_client, "srinarong", NAEM, 5)
    stock_in(staff_client, "changsanit", NAEM, 5)
    return staff_client
