"""Back office for campaigns. Drafts: campaigns.edit. Publishing, changing a live campaign, ending it: campaigns.publish."""
import uuid
from datetime import timedelta

from django.conf import settings
from django.db import transaction
from django.db.models import Count, Sum
from django.shortcuts import get_object_or_404
from django.utils import timezone
from ninja import File, Router
from ninja.errors import HttpError
from ninja.files import UploadedFile

from maehai.catalog.models import Product
from maehai.core import messages as common
from maehai.core.auth import actor_of, requires
from maehai.core.enums import Audit, Perm
from maehai.core.i18n import tr
from maehai.core.images import EXTENSION, STILL, check_image
from maehai.core.models import audit
from maehai.core.permissions import check
from maehai.core.urls import public_file_url

from . import messages as msg
from . import services
from .models import Campaign, CampaignProduct
from .schemas import (
    CampaignIn,
    CampaignListOut,
    CampaignOut,
    CampaignSummaryListOut,
    PreviewTokenOut,
)
from .signing import make_preview_token

router = Router(tags=["admin-campaigns"])

HERO_MAX_MB = 8
THEMES = {c for c, _ in Campaign.Theme.choices}
HERO_KINDS = {c for c, _ in Campaign.HeroKind.choices}
ENGLISH_FIELDS = ("hero_title_en", "hero_subtitle_en", "hero_cta_label_en", "bar_text_en", "collection_title_en")


def _url(request, f) -> str | None:
    return public_file_url(request, f)


def _out(request, c: Campaign) -> dict:
    st = services.status(c)
    return {
        "id": c.pk, "name": c.name, "theme": c.theme, "accent_color": c.accent_color, "decorations": c.decorations,
        "starts_at": c.starts_at, "ends_at": c.ends_at, "published_at": c.published_at, "ended_at": c.ended_at,
        "status": st, "status_label": tr(services.STATUS_LABEL[st]),
        "hero_kind": c.hero_kind, "hero_image_url": _url(request, c.hero_image), "hero_poster_url": _url(request, c.hero_poster),
        "hero_video_url": _url(request, c.hero_video), "hero_video_mobile_url": _url(request, c.hero_video_mobile),
        "hero_title": c.hero_title, "hero_subtitle": c.hero_subtitle, "hero_cta_label": c.hero_cta_label, "hero_cta_url": c.hero_cta_url,
        "bar_enabled": c.bar_enabled, "bar_text": c.bar_text, "bar_url": c.bar_url, "collection_title": c.collection_title,
        **{f: getattr(c, f) for f in ENGLISH_FIELDS},
        "products": [{"id": cp.product.pk, "name": cp.product.name} for cp in c.products.select_related("product")],
        "created_by": c.created_by, "updated_by": c.updated_by, "hero_clicks": c.hero_clicks,
    }


def _get(pk: int) -> Campaign:
    return get_object_or_404(Campaign, pk=pk)


def _guard_edit(request, c: Campaign) -> None:
    """A draft can be edited by anyone who may edit campaigns. Changing a published one needs the publish permission."""
    if services.status(c) != services.DRAFT:
        check(request, Perm.CAMPAIGNS_PUBLISH)


def _apply(c: Campaign, data: CampaignIn, request) -> None:
    if data.theme not in THEMES:
        raise HttpError(422, msg.UNKNOWN_THEME)
    if data.hero_kind not in HERO_KINDS:
        raise HttpError(422, msg.UNKNOWN_HERO_KIND)
    services.check_accent(data.accent_color)
    services.check_window(data.starts_at, data.ends_at, exclude_id=c.pk if c.published_at else None,
                          publishing=bool(c.published_at))
    for field in ("name", "theme", "accent_color", "decorations", "starts_at", "ends_at", "hero_kind", "hero_title",
                  "hero_subtitle", "hero_cta_label", "hero_cta_url", "bar_enabled", "bar_text", "bar_url", "collection_title", *ENGLISH_FIELDS):
        setattr(c, field, getattr(data, field))
    if c.hero_kind == Campaign.HeroKind.NONE:
        c.hero_image = c.hero_poster = c.hero_video = c.hero_video_mobile = None
    c.updated_by = actor_of(request)
    if not c.pk:
        c.created_by = c.updated_by
    c.save()
    ids = list(dict.fromkeys(data.product_ids))
    found = set(Product.objects.filter(pk__in=ids).values_list("pk", flat=True))
    if found != set(ids):
        raise HttpError(422, msg.UNKNOWN_PRODUCTS)
    c.products.all().delete()
    CampaignProduct.objects.bulk_create([CampaignProduct(campaign=c, product_id=pid, sort_order=i) for i, pid in enumerate(ids)])


@router.get("/campaigns", response=CampaignListOut, auth=requires(Perm.CAMPAIGNS_EDIT))
def list_campaigns(request):
    qs = Campaign.objects.prefetch_related("products__product")
    return {"items": [_out(request, c) for c in qs]}


@router.post("/campaigns", response=CampaignOut, auth=requires(Perm.CAMPAIGNS_EDIT))
def create_campaign(request, data: CampaignIn):
    c = Campaign()
    with transaction.atomic():
        _apply(c, data, request)
    audit(request, Audit.CAMPAIGN_CREATE, str(c.pk), c.name)
    return _out(request, c)


@router.get("/campaigns/{campaign_id}", response=CampaignOut, auth=requires(Perm.CAMPAIGNS_EDIT))
def get_campaign(request, campaign_id: int):
    return _out(request, _get(campaign_id))


@router.put("/campaigns/{campaign_id}", response=CampaignOut, auth=requires(Perm.CAMPAIGNS_EDIT))
def update_campaign(request, campaign_id: int, data: CampaignIn):
    c = _get(campaign_id)
    _guard_edit(request, c)
    with transaction.atomic():
        _apply(c, data, request)
    audit(request, Audit.CAMPAIGN_UPDATE, str(c.pk), c.name)
    return _out(request, c)


@router.post("/campaigns/{campaign_id}/publish", response=CampaignOut, auth=requires(Perm.CAMPAIGNS_PUBLISH))
def publish_campaign(request, campaign_id: int):
    c = _get(campaign_id)
    if c.published_at is not None:
        raise HttpError(422, msg.ALREADY_PUBLISHED)
    services.check_publishable(c)
    services.check_window(c.starts_at, c.ends_at, exclude_id=c.pk, publishing=True)
    if services.effective_end(c) <= timezone.now():
        raise HttpError(422, msg.END_PASSED)
    c.published_at = timezone.now()
    c.updated_by = actor_of(request)
    c.save(update_fields=["published_at", "updated_by", "updated_at"])
    audit(request, Audit.CAMPAIGN_PUBLISH, str(c.pk), c.name)
    return _out(request, c)


@router.post("/campaigns/{campaign_id}/end", response=CampaignOut, auth=requires(Perm.CAMPAIGNS_PUBLISH))
def end_campaign(request, campaign_id: int):
    """Stops a live campaign now. On a scheduled one it cancels the schedule. Its time is kept for the record."""
    c = _get(campaign_id)
    if c.published_at is None:
        raise HttpError(422, msg.STILL_DRAFT)
    if services.status(c) == services.ENDED:
        raise HttpError(422, msg.ALREADY_ENDED)
    c.ended_at = timezone.now()
    c.updated_by = actor_of(request)
    c.save(update_fields=["ended_at", "updated_by", "updated_at"])
    audit(request, Audit.CAMPAIGN_END, str(c.pk), c.name)
    return _out(request, c)


@router.delete("/campaigns/{campaign_id}", response={204: None}, auth=requires(Perm.CAMPAIGNS_EDIT))
def delete_campaign(request, campaign_id: int):
    """Only drafts can be deleted. Anything that was shown to customers stays on record."""
    c = _get(campaign_id)
    if c.published_at is not None:
        raise HttpError(422, msg.ONLY_DRAFTS_DELETED)
    name = c.name
    c.delete()
    audit(request, Audit.CAMPAIGN_DELETE, str(campaign_id), name)
    return 204, None


@router.post("/campaigns/{campaign_id}/hero", response=CampaignOut, auth=requires(Perm.CAMPAIGNS_EDIT))
def upload_hero(request, campaign_id: int, image: File[UploadedFile]):
    """A still image (JPG, PNG, WebP) or an animation (GIF, animated WebP). An animation gets a still poster made from its first frame."""
    c = _get(campaign_id)
    _guard_edit(request, c)
    fmt, animated = check_image(image, max_bytes=HERO_MAX_MB * 1024 * 1024, too_big=msg.HERO_TOO_BIG,
                                allowed=EXTENSION, wrong_type=msg.HERO_TYPES)
    if fmt == "GIF" or (fmt == "WEBP" and animated):
        kind = Campaign.HeroKind.ANIMATION
        poster = services.poster_from_first_frame(image)
        c.hero_poster.save(f"{c.pk}-poster.jpg", poster, save=False)
    else:
        kind = Campaign.HeroKind.IMAGE
        c.hero_poster.delete(save=False)
    c.hero_image.save(f"{uuid.uuid4().hex}{EXTENSION[fmt]}", image, save=False)
    c.hero_kind = kind
    c.updated_by = actor_of(request)
    c.save()
    audit(request, Audit.CAMPAIGN_HERO, str(c.pk), kind)
    return _out(request, c)


@router.post("/campaigns/{campaign_id}/hero-video", response=CampaignOut, auth=requires(Perm.CAMPAIGNS_EDIT))
def upload_hero_video(request, campaign_id: int, video: File[UploadedFile]):
    """The hero video (MP4 or WebM). The poster is uploaded separately: it is what shows before the video loads."""
    c = _get(campaign_id)
    _guard_edit(request, c)
    ext = services.check_video(video, settings.VIDEO_MAX_BYTES)
    c.hero_video.save(f"{uuid.uuid4().hex}{ext}", video, save=False)
    c.hero_kind = Campaign.HeroKind.VIDEO
    c.updated_by = actor_of(request)
    c.save()
    audit(request, Audit.CAMPAIGN_HERO_VIDEO, str(c.pk), c.hero_video.name)
    return _out(request, c)


@router.post("/campaigns/{campaign_id}/hero-video-mobile", response=CampaignOut, auth=requires(Perm.CAMPAIGNS_EDIT))
def upload_hero_video_mobile(request, campaign_id: int, video: File[UploadedFile]):
    """A vertical version for phones. Optional: without it, phones play the main video."""
    c = _get(campaign_id)
    _guard_edit(request, c)
    ext = services.check_video(video, settings.VIDEO_MAX_BYTES)
    c.hero_video_mobile.save(f"{uuid.uuid4().hex}-mobile{ext}", video, save=False)
    c.updated_by = actor_of(request)
    c.save()
    audit(request, Audit.CAMPAIGN_HERO_VIDEO_MOBILE, str(c.pk), c.hero_video_mobile.name)
    return _out(request, c)


@router.post("/campaigns/{campaign_id}/hero-poster", response=CampaignOut, auth=requires(Perm.CAMPAIGNS_EDIT))
def upload_hero_poster(request, campaign_id: int, image: File[UploadedFile]):
    """A still picture (JPG, PNG or WebP) shown before a video loads, on slow connections, or when motion is reduced."""
    c = _get(campaign_id)
    _guard_edit(request, c)
    fmt, _ = check_image(image, max_bytes=settings.IMAGE_MAX_BYTES, too_big=tr(common.IMAGE_TOO_BIG, settings.IMAGE_MAX_MB),
                         allowed=STILL, wrong_type=msg.POSTER_TYPES)
    c.hero_poster.save(f"{uuid.uuid4().hex}-poster{EXTENSION[fmt]}", image, save=False)
    c.updated_by = actor_of(request)
    c.save()
    audit(request, Audit.CAMPAIGN_HERO_POSTER, str(c.pk), c.hero_poster.name)
    return _out(request, c)


@router.post("/campaigns/{campaign_id}/duplicate", response=CampaignOut, auth=requires(Perm.CAMPAIGNS_EDIT))
def duplicate_campaign(request, campaign_id: int):
    """A new draft with the same look, text, products and media, moved one year later. Typical for a festival that repeats yearly."""
    src = _get(campaign_id)
    shift = timedelta(days=365)
    with transaction.atomic():
        c = Campaign.objects.create(
            name=f"{src.name} (ทำซ้ำ)"[:120], theme=src.theme, accent_color=src.accent_color, decorations=src.decorations,
            starts_at=src.starts_at + shift, ends_at=src.ends_at + shift,
            hero_kind=src.hero_kind, hero_image=src.hero_image.name, hero_poster=src.hero_poster.name,
            hero_video=src.hero_video.name, hero_video_mobile=src.hero_video_mobile.name,
            hero_title=src.hero_title, hero_subtitle=src.hero_subtitle, hero_cta_label=src.hero_cta_label,
            hero_cta_url=src.hero_cta_url, bar_enabled=src.bar_enabled, bar_text=src.bar_text, bar_url=src.bar_url,
            collection_title=src.collection_title, **{f: getattr(src, f) for f in ENGLISH_FIELDS}, created_by=actor_of(request), updated_by=actor_of(request),
        )
        CampaignProduct.objects.bulk_create([CampaignProduct(campaign=c, product_id=cp.product_id, sort_order=cp.sort_order)
                                             for cp in src.products.all()])
    audit(request, Audit.CAMPAIGN_DUPLICATE, str(c.pk), f"จาก {src.pk}")
    return _out(request, c)


@router.get("/campaign-summary", response=CampaignSummaryListOut, auth=requires(Perm.REPORTS_VIEW))
def campaign_summary(request):
    """Per campaign: orders, goods sold, and how many customers pressed its hero button."""
    items = []
    for c in Campaign.objects.order_by("-starts_at"):
        agg = services.campaign_orders(c).aggregate(n=Count("id"), goods=Sum("subtotal_satang"))
        items.append({
            "id": c.pk, "name": c.name, "status": services.status(c), "status_label": tr(services.STATUS_LABEL[services.status(c)]),
            "starts_at": c.starts_at, "ends_at": c.ends_at, "orders": agg["n"] or 0,
            "goods_satang": agg["goods"] or 0, "hero_clicks": c.hero_clicks,
        })
    return {"items": items}


@router.post("/campaigns/{campaign_id}/preview-token", response=PreviewTokenOut, auth=requires(Perm.CAMPAIGNS_EDIT))
def preview_token(request, campaign_id: int):
    """A short-lived token the shop accepts to show this campaign before it goes live."""
    _get(campaign_id)
    return {"token": make_preview_token(campaign_id), "expires_in": 30 * 60}
