"""Keeps shared names shared, and Thai out of the API: messages in messages.py, permissions and log actions in enums.py, and the front ends in step."""
import ast
import re
from importlib import import_module
from pathlib import Path

from django.core.management import call_command

from maehai.core.errors import Message

SOURCES = [p for p in Path("maehai").rglob("*.py") if "migrations" not in p.parts]


def _calls(*names):
    for path in SOURCES:
        for node in ast.walk(ast.parse(path.read_text(encoding="utf-8"))):
            if isinstance(node, ast.Call) and (getattr(node.func, "id", None) or getattr(node.func, "attr", None)) in names:
                yield f"{path}:{node.lineno}", node


def _is_text(node) -> bool:
    return isinstance(node, ast.JoinedStr) or (isinstance(node, ast.Constant) and isinstance(node.value, str))


def test_the_api_speaks_english():
    """Thai belongs to the front ends. The exceptions are LINE messages, which go straight to people, and the shop's own content."""
    allowed = {"notifications/texts.py", "catalog/management/commands/seed_catalog.py", "catalog/management/commands/import_site_catalog.py",
               "shipping/management/commands/seed_shipping.py", "inventory/management/commands/seed_inventory.py"}
    thai = [str(p) for p in SOURCES if str(p.relative_to("maehai")) not in allowed
            and re.search("[\u0e01-\u0e3a\u0e40-\u0e7f]", p.read_text(encoding="utf-8"))]
    assert thai == []


def test_refusals_carry_a_message_with_a_code():
    """raise ApiError(409, msg.X). HttpError has no code, so the front ends could not put it into words."""
    plain = [f"{p}:{n.lineno}" for p in SOURCES if p.name != "errors.py" for n in ast.walk(ast.parse(p.read_text(encoding="utf-8")))
             if isinstance(n, ast.Raise) and isinstance(n.exc, ast.Call) and getattr(n.exc.func, "id", "") == "HttpError"]
    assert plain == []


def test_texts_sent_to_people_are_constants():
    inline = [where for where, call in _calls("ApiError", "CouponError") if any(_is_text(a) for a in call.args[:2])]
    assert inline == []


def test_permissions_and_log_actions_are_enums():
    inline = [where for where, call in _calls("requires", "has", "check", "audit") if any(_is_text(a) for a in call.args[:2])]
    assert inline == []


def test_every_message_is_used_and_has_its_own_code():
    code = "\n".join(p.read_text(encoding="utf-8") for p in [*SOURCES, Path("config/api.py")])
    seen, problems = {}, []
    for path in Path("maehai").glob("*/messages.py"):
        app = path.parent.name
        for name, message in vars(import_module(f"maehai.{app}.messages")).items():
            if not isinstance(message, Message):
                continue
            if message.code != name:
                problems.append(f"{app}.{name} has the code {message.code}")
            if message.code in seen:
                problems.append(f"{app}.{name} is also in {seen[message.code]}")
            if not re.search(rf"\b(msg|common)\.{name}\b", code):
                problems.append(f"{app}.{name} is not used")
            seen[message.code] = app
    assert problems == []


def test_the_front_ends_have_the_same_enums(tmp_path):
    fresh = tmp_path / "enums.ts"
    call_command("export_enums", output=str(fresh), verbosity=0)
    assert fresh.read_text(encoding="utf-8") == Path("../../packages/api-client/src/enums.ts").read_text(encoding="utf-8"), "run pnpm gen:api"


def test_the_wording_uses_the_values_the_api_sends():
    """A {name} in the front ends' text that the API does not send would be shown to people as {name}."""
    source = Path("../../packages/api-client/src/text/messages.ts").read_text(encoding="utf-8")
    wording = dict(re.findall(r"^  ([A-Z_]+): (\{ th: .* \}),$", source, re.M))
    problems = []
    for path in Path("maehai").glob("*/messages.py"):
        for message in vars(import_module(f"maehai.{path.parent.name}.messages")).values():
            if isinstance(message, Message):
                sent = set(re.findall(r"\{(\w+)\}", message.text))
                shown = [set(re.findall(r"\{(\w+)\}", half)) for half in wording[message.code].split(", en: ")]
                if any(s - sent for s in shown):
                    problems.append(f"{message.code}: {shown} but the API's own text has {sent}")
    assert problems == []
