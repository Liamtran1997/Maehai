"""/django-admin/ shows records to the owner and changes nothing. See core/admin_site.py."""
import pytest
from django.contrib import admin
from django.test import Client

from maehai.catalog.models import Product, ProductVariant
from maehai.core.admin_site import LookOnly, LookOnlyInline
from maehai.payments.models import Payment
from tests.conftest import make_staff
from tests.test_reports import paid_order

pytestmark = pytest.mark.django_db
LOGIN = "/django-admin/login/"


def sign_in(username, password="pw-test-123", client=None):
    c = client or Client()
    return c, c.post(LOGIN, {"username": username, "password": password})


@pytest.fixture
def owner(db):
    make_staff("boss", "owner")
    c, r = sign_in("boss")
    assert r.status_code == 302
    return c


def test_nothing_registered_can_be_edited():
    assert admin.site._registry
    for model, site in admin.site._registry.items():
        assert isinstance(site, LookOnly), f"{model.__name__} can be edited: register it with LookOnly"
        assert all(issubclass(i, LookOnlyInline) for i in site.inlines), model.__name__
        assert not site.actions, model.__name__
    assert not {"User", "Group"} & {m.__name__ for m in admin.site._registry}


def test_the_owner_can_look_but_not_change(owner, place, staff_client):
    paid_order(place, staff_client)
    for model in admin.site._registry:
        path = f"/django-admin/{model._meta.app_label}/{model._meta.model_name}/"
        assert owner.get(path).status_code == 200, path
        assert owner.get(f"{path}add/").status_code == 403, path
        row = model.objects.first()
        if row:
            assert owner.get(f"{path}{row.pk}/change/").status_code == 200, path
            assert owner.post(f"{path}{row.pk}/change/", {"status": "x"}).status_code == 403, path
            assert owner.post(f"{path}{row.pk}/delete/", {"post": "yes"}).status_code == 403, path
    product, price, payment = Product.objects.first(), ProductVariant.objects.first().price_satang, Payment.objects.get()
    owner.post(f"/django-admin/payments/payment/{payment.pk}/change/", {"status": "rejected"})
    owner.post("/django-admin/catalog/product/", {"action": "delete_selected", "_selected_action": product.pk, "post": "yes"})
    payment.refresh_from_db()
    assert payment.status == "confirmed" and Product.objects.filter(pk=product.pk).exists() and ProductVariant.objects.first().price_satang == price


def test_the_link_to_the_customers_order_page_is_not_shown(owner, place, seeded):
    o = place().json()
    from maehai.orders.models import Order
    page = owner.get(f"/django-admin/orders/order/{Order.objects.get(number=o['number']).pk}/change/")
    assert o["number"] in page.content.decode() and o["token"] not in page.content.decode()


@pytest.mark.parametrize("role", ["manager", "sales", "warehouse", "branch_manager", "content"])
def test_only_owners_get_in(role):
    make_staff("someone", role)
    c, r = sign_in("someone")
    assert r.status_code == 200 and "Only the owner" in r.content.decode()
    assert c.get("/django-admin/").status_code == 302


def test_a_back_office_session_of_another_role_does_not_open_it(as_role):
    assert as_role("manager").get("/django-admin/orders/order/").status_code == 302


def test_a_superuser_who_was_given_a_lower_role_is_kept_out(django_user_model):
    from maehai.core.models import StaffProfile
    u = django_user_model.objects.create_superuser("former", password="pw-test-123")
    StaffProfile.objects.update_or_create(user=u, defaults={"role": "sales"})
    assert sign_in("former")[1].status_code == 200


def test_a_temporary_password_is_replaced_first():
    make_staff("fresh", "owner", must_change=True)
    assert sign_in("fresh")[1].status_code == 200


def test_wrong_passwords_are_limited_and_count_together_with_the_back_office(settings):
    settings.RATE_LIMIT_ENABLED = True
    make_staff("boss", "owner")
    for _ in range(3):
        assert "Too many" not in sign_in("boss", "wrong")[1].content.decode()
    api = lambda pw: Client().post("/api/auth/login", {"username": "boss", "password": pw}, content_type="application/json").status_code
    assert [api("wrong"), api("wrong"), api("pw-test-123")] == [401, 401, 429]
    c, r = sign_in("BOSS")                                                       # the right password, too late
    assert r.status_code == 200 and "Too many wrong passwords" in r.content.decode()
    assert c.get("/django-admin/").status_code == 302


def test_passwords_are_changed_in_the_back_office(owner, settings):
    r = owner.get("/django-admin/password_change/")
    assert r.status_code == 302 and r.url == f"{settings.ADMIN_URL}/account"
