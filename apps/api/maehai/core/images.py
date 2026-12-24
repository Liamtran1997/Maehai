"""Checking uploaded pictures. The file's own bytes decide what it is, never its name."""
from collections.abc import Collection

from PIL import Image, UnidentifiedImageError

from maehai.core.errors import ApiError, Message

from . import messages as msg

EXTENSION = {"JPEG": ".jpg", "PNG": ".png", "WEBP": ".webp", "GIF": ".gif"}
STILL = ("JPEG", "PNG", "WEBP")


def check_image(upload, *, max_bytes: int, too_big: Message, allowed: Collection[str], wrong_type: Message) -> tuple[str, bool]:
    """Refuses anything that is not a real picture of an allowed kind and size. Returns its format and whether it moves."""
    if upload.size > max_bytes:
        raise ApiError(422, too_big)
    try:
        with Image.open(upload) as im:
            fmt = im.format
            animated = bool(getattr(im, "is_animated", False))
            im.verify()
    except (UnidentifiedImageError, OSError):
        raise ApiError(422, msg.NOT_AN_IMAGE) from None
    if fmt not in allowed:
        raise ApiError(422, wrong_type)
    upload.seek(0)
    return fmt, animated
