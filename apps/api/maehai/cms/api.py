"""What the shop reads: the campaign on right now, or a preview of one that is not live yet."""
from django.db.models import F
from django.http import HttpResponseRedirect
from django.shortcuts import get_object_or_404
from ninja import Router, Schema

from maehai.core import ratelimit
from maehai.core.enums import CampaignStatus
from maehai.core.errors import ApiError
from maehai.core.i18n import localized
from maehai.core.urls import public_file_url

from . import messages as msg
from . import services
from .models import Campaign
from .signing import read_preview_token

router = Router(tags=["shop-campaigns"])


class PublicProductOut(Schema):
    id: int
    name: str
    slug: str


class PublicCampaignOut(Schema):
    id: int
    theme: str
    accent_color: str
    decorations: bool
    hero_kind: str
    hero_image_url: str | None
    hero_poster_url: str | None
    hero_video_url: str | None
    hero_video_mobile_url: str | None
    hero_title: str
    hero_subtitle: str
    hero_cta_label: str
    hero_cta_url: str
    bar_enabled: bool
    bar_text: str
    bar_url: str
    collection_title: str
    products: list[PublicProductOut]
    preview: bool


def _public(request, c: Campaign, preview: bool) -> dict:
    def url(f):
        return public_file_url(request, f)
    return {
        "id": c.pk, "theme": c.theme, "accent_color": c.accent_color, "decorations": c.decorations,
        "hero_kind": c.hero_kind, "hero_image_url": url(c.hero_image), "hero_poster_url": url(c.hero_poster),
        "hero_video_url": url(c.hero_video), "hero_video_mobile_url": url(c.hero_video_mobile),
        "hero_title": localized(c, "hero_title"), "hero_subtitle": localized(c, "hero_subtitle"),
        "hero_cta_label": localized(c, "hero_cta_label"),
        "hero_cta_url": c.hero_cta_url, "bar_enabled": c.bar_enabled, "bar_text": localized(c, "bar_text"), "bar_url": c.bar_url,
        "collection_title": localized(c, "collection_title"),
        "products": [{"id": cp.product.pk, "name": localized(cp.product, "name"), "slug": cp.product.slug} for cp in c.products.select_related("product")],
        "preview": preview,
    }


@router.get("/campaign/current", response=PublicCampaignOut | None)
def current_campaign(request, preview: str = ""):
    """The campaign to show now. With a valid preview token, that campaign even if it is a draft."""
    if preview:
        pk = read_preview_token(preview)
        if pk is None:
            raise ApiError(404, msg.BAD_PREVIEW_LINK)
        c = Campaign.objects.filter(pk=pk).first()
        if c is None:
            raise ApiError(404, msg.CAMPAIGN_NOT_FOUND)
        return _public(request, c, preview=True)
    c = services.current()
    return _public(request, c, preview=False) if c else None


def _counts(request) -> bool:
    """Pressing again and again must not make a campaign look better than it is."""
    try:
        ratelimit.hit("campaign_click_ip", ratelimit.client_ip(request))
        return True
    except ratelimit.RateLimited:
        return False


@router.get("/campaign/{campaign_id}/go", response={302: None})
def campaign_go(request, campaign_id: int, lang: str = ""):
    """The hero button. Counts one press for a campaign that is live now, then sends the customer on.
    No cookies and no personal data: only the count goes up. A link cannot send X-Language, so the English shop adds ?lang=en."""
    c = get_object_or_404(Campaign, pk=campaign_id)
    if services.status(c) == CampaignStatus.LIVE and _counts(request):
        Campaign.objects.filter(pk=c.pk).update(hero_clicks=F("hero_clicks") + 1)
    return HttpResponseRedirect(services.safe_redirect(c.hero_cta_url or "/", english=lang == "en"))
