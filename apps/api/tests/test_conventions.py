"""Keeps shared names shared: texts in messages.py, permissions and log actions in enums.py, and the front ends in step."""
import ast
import re
from importlib import import_module
from pathlib import Path

from django.core.management import call_command

SOURCES = [p for p in Path("maehai").rglob("*.py") if "migrations" not in p.parts]


def _calls(*names):
    for path in SOURCES:
        for node in ast.walk(ast.parse(path.read_text(encoding="utf-8"))):
            if isinstance(node, ast.Call) and (getattr(node.func, "id", None) or getattr(node.func, "attr", None)) in names:
                yield f"{path}:{node.lineno}", node


def _is_text(node) -> bool:
    return isinstance(node, ast.JoinedStr) or (isinstance(node, ast.Constant) and isinstance(node.value, str))


def test_texts_sent_to_people_are_constants():
    """HttpError(409, "…") or tr("…") with the text typed in place: put it in the app's messages.py instead."""
    inline = [where for where, call in _calls("HttpError", "CouponError", "tr") if any(_is_text(a) for a in call.args[:2])
              if getattr(call.func, "id", "") != "tr" or _is_text(call.args[0])]
    assert inline == []


def test_permissions_and_log_actions_are_enums():
    inline = [where for where, call in _calls("requires", "has", "check", "audit") if any(_is_text(a) for a in call.args[:2])]
    assert inline == []


def test_every_message_is_used_and_written_once():
    code = "\n".join(p.read_text(encoding="utf-8") for p in [*SOURCES, Path("config/api.py")])
    seen, problems = {}, []
    for path in Path("maehai").glob("*/messages.py"):
        app = path.parent.name
        for name, text in vars(import_module(f"maehai.{app}.messages")).items():
            if not name.isupper():
                continue
            if not re.search(rf"\b(msg|common)\.{name}\b", code):
                problems.append(f"{app}.{name} is not used")
            if text in seen:
                problems.append(f"{app}.{name} repeats {seen[text]}")
            seen[text] = f"{app}.{name}"
    assert problems == []


def test_the_front_ends_have_the_same_enums(tmp_path):
    fresh = tmp_path / "enums.ts"
    call_command("export_enums", output=str(fresh), verbosity=0)
    assert fresh.read_text(encoding="utf-8") == Path("../../packages/api-client/src/enums.ts").read_text(encoding="utf-8"), "run pnpm gen:api"
