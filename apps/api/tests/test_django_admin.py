"""/django-admin/ shows records to the owner and changes nothing. See core/admin_site.py."""
import pytest
from django.contrib import admin
from django.test import Client

from maehai.catalog.models import Product, ProductVariant
from maehai.core.admin_site import LookOnly, LookOnlyInline
from maehai.payments.models import Payment
from tests.conftest import login_as, make_staff
from tests.test_reports import paid_order

pytestmark = pytest.mark.django_db


@pytest.fixture
def owner(db):
    make_staff("boss", "owner")
    return login_as("boss")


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
def test_only_owners_get_in(role, settings):
    make_staff("someone", role)
    r = login_as("someone").get("/django-admin/orders/order/", follow=False)
    assert r.status_code == 302 and r.url.startswith("/django-admin/login/")


def test_a_superuser_who_was_given_a_lower_role_is_kept_out(django_user_model):
    from maehai.core.models import StaffProfile
    u = django_user_model.objects.create_superuser("former", password="pw-test-123")
    StaffProfile.objects.update_or_create(user=u, defaults={"role": "sales"})
    assert login_as("former").get("/django-admin/").status_code == 302


def test_a_temporary_password_is_replaced_first():
    make_staff("fresh", "owner", must_change=True)
    assert login_as("fresh").get("/django-admin/").status_code == 302


def test_there_is_no_second_place_to_guess_passwords(owner, settings):
    make_staff("victim", "owner")
    c = Client()
    for r in (c.get("/django-admin/login/"), c.post("/django-admin/login/", {"username": "victim", "password": "pw-test-123"})):
        assert r.status_code == 302 and r.url == settings.ADMIN_URL
    assert c.get("/django-admin/").status_code == 302                              # the right password did nothing here
    assert owner.get("/django-admin/login/").url == "/django-admin/"


def test_passwords_are_changed_in_the_back_office(owner, settings):
    r = owner.get("/django-admin/password_change/")
    assert r.status_code == 302 and r.url == f"{settings.ADMIN_URL}/account"
