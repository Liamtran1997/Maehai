"""Checking uploaded pictures. The file's own bytes decide what it is, never its name."""
from collections.abc import Collection

from ninja.errors import HttpError
from PIL import Image, UnidentifiedImageError

from . import messages as msg

EXTENSION = {"JPEG": ".jpg", "PNG": ".png", "WEBP": ".webp", "GIF": ".gif"}
STILL = ("JPEG", "PNG", "WEBP")


def check_image(upload, *, max_bytes: int, too_big: str, allowed: Collection[str], wrong_type: str) -> tuple[str, bool]:
    """Refuses anything that is not a real picture of an allowed kind and size. Returns its format and whether it moves."""
    if upload.size > max_bytes:
        raise HttpError(422, too_big)
    try:
        with Image.open(upload) as im:
            fmt = im.format
            animated = bool(getattr(im, "is_animated", False))
            im.verify()
    except (UnidentifiedImageError, OSError):
        raise HttpError(422, msg.NOT_AN_IMAGE) from None
    if fmt not in allowed:
        raise HttpError(422, wrong_type)
    upload.seek(0)
    return fmt, animated
