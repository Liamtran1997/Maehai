"""Signing in with a code. docs/specs/staff-permissions.md, part 10."""
import base64
from io import StringIO

import pytest
from django.core.management import CommandError, call_command
from django.test import Client

from maehai.core import two_step
from maehai.core.models import AuditLog, TwoStep
from tests.conftest import login_as, make_staff

pytestmark = pytest.mark.django_db
PW = "pw-test-123"


@pytest.fixture
def clock(monkeypatch):
    now = [1_800_000_000]
    monkeypatch.setattr(two_step.time, "time", lambda: now[0])
    return now


def post(c, path, **body):
    return c.post(f"/api/auth/{path}", body, content_type="application/json")


def sign_in(code="", password=PW, username="boss"):
    c = Client()
    r = post(c, "login", username=username, password=password, code=code)
    return r.json().get("code") if r.status_code != 200 else c


@pytest.fixture
def on(clock):
    """(client, secret, recovery codes) of an owner who has turned it on."""
    make_staff("boss", "owner")
    c = login_as("boss")
    secret = post(c, "two-step/start", password=PW).json()["secret"]
    r = post(c, "two-step/on", code=two_step.code_at(secret, clock[0] // 30))
    assert r.status_code == 200 and r.json()["me"]["two_step"] is True
    clock[0] += 60
    return c, secret, r.json()["recovery_codes"]


def test_the_codes_are_those_of_the_standard():
    secret = base64.b32encode(b"12345678901234567890").decode()                  # RFC 6238, appendix B
    assert [two_step.code_at(secret, t // 30) for t in (59, 1111111109, 1234567890, 20000000000)] == ["287082", "081804", "005924", "353130"]


def test_password_then_code(on, clock):
    _, secret, _ = on
    code = lambda ago=0: two_step.code_at(secret, clock[0] // 30 - ago)
    assert sign_in() == "TWO_STEP_REQUIRED"
    assert sign_in(password="wrong", code=code()) == "WRONG_LOGIN"                # says nothing about the code
    assert sign_in("000000") == "TWO_STEP_WRONG"
    assert sign_in(code(5)) == "TWO_STEP_WRONG"
    c = sign_in(f"{code()[:3]} {code()[3:]}")
    assert c.get("/api/auth/me").json()["two_step"] is True and c.get("/api/admin/orders").status_code == 200
    assert sign_in(code()) == "TWO_STEP_WRONG"                                    # used
    assert sign_in(code(1)) == "TWO_STEP_WRONG"                                   # older than the one that was used
    clock[0] += 30
    assert isinstance(sign_in(code()), Client)


def test_a_phone_that_is_a_little_behind(on, clock):
    _, secret, _ = on
    assert isinstance(sign_in(two_step.code_at(secret, clock[0] // 30 - 1)), Client)


def test_a_recovery_code_works_once(on):
    _, _, codes = on
    assert len(set(codes)) == 10 and codes[0] not in str(TwoStep.objects.get().recovery)
    assert isinstance(sign_in(codes[0].upper().replace("-", " ")), Client)
    assert sign_in(codes[0]) == "TWO_STEP_WRONG" and isinstance(sign_in(codes[1]), Client)


def test_guessing_codes_is_limited(on, settings, clock):
    settings.RATE_LIMIT_ENABLED = True
    _, secret, _ = on
    assert [sign_in() for _ in range(6)] == ["TWO_STEP_REQUIRED"] * 6             # asking for the form is no guess
    assert [sign_in("000000") for _ in range(6)] == ["TWO_STEP_WRONG"] * 5 + ["TOO_MANY_REQUESTS"]
    assert sign_in(two_step.code_at(secret, clock[0] // 30)) == "TOO_MANY_REQUESTS"


def test_turning_it_on_needs_the_password_and_a_working_app(clock):
    make_staff("boss", "manager")
    c = login_as("boss")
    assert c.get("/api/auth/me").json()["two_step_advised"] is True
    assert post(c, "two-step/on", code="123456").json()["code"] == "TWO_STEP_NOT_STARTED"
    assert post(c, "two-step/start", password="wrong").json()["code"] == "WRONG_CURRENT_PASSWORD"
    start = post(c, "two-step/start", password=PW).json()
    assert start["link"] == f"otpauth://totp/Maehai:boss?secret={start['secret']}&issuer=Maehai"
    assert post(c, "two-step/on", code="000000").json()["code"] == "TWO_STEP_WRONG"
    assert isinstance(sign_in(), Client), "nothing changes until a code came back"
    assert post(c, "two-step/on", code=two_step.code_at(start["secret"], clock[0] // 30)).status_code == 200
    assert post(c, "two-step/start", password=PW).json()["code"] == "TWO_STEP_ALREADY_ON"
    assert c.get("/api/auth/me").json()["two_step_advised"] is False


def test_turning_it_off_needs_both(on, clock):
    c, secret, codes = on
    assert post(c, "two-step/off", password="wrong", code=codes[0]).json()["code"] == "WRONG_CURRENT_PASSWORD"
    assert post(c, "two-step/off", password=PW, code="000000").json()["code"] == "TWO_STEP_WRONG"
    assert post(c, "two-step/off", password=PW, code=codes[0]).json()["two_step"] is False
    assert isinstance(sign_in(), Client)
    assert list(AuditLog.objects.filter(action__startswith="two_step").order_by("id").values_list("action", flat=True)) == ["two_step.on", "two_step.off"]


def test_an_owner_helps_somebody_who_lost_the_phone(on, as_role, staff_client):
    boss = TwoStep.objects.get().user
    url = f"/api/admin/staff/{boss.pk}/reset-two-step"
    assert {s["username"]: s["two_step"] for s in staff_client.get("/api/admin/staff").json()} == {"boss": True, "owner": False}
    assert as_role("manager").post(url).status_code == 403
    assert on[0].post(url).json()["code"] == "OWN_TWO_STEP_ELSEWHERE"
    assert staff_client.post(url).json()["two_step"] is False
    assert isinstance(sign_in(), Client) and staff_client.post(url).json()["code"] == "TWO_STEP_OFF"
    assert AuditLog.objects.filter(action="two_step.reset", target="boss").count() == 1


def test_the_only_owner_is_helped_on_the_server(on):
    call_command("reset_two_step", "boss", stdout=StringIO())
    assert isinstance(sign_in(), Client)
    with pytest.raises(CommandError):
        call_command("reset_two_step", "boss")


def test_the_secret_is_never_shown_again(on):
    c, secret, _ = on
    for path in ("/api/auth/me", "/api/admin/staff", "/api/admin/audit"):
        assert secret not in c.get(path).content.decode()
