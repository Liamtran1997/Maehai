from ninja import Field, Schema

from maehai.core.schemas import DiscountOut


class ProductImageOut(Schema):
    id: int
    url: str


class CategoryOut(Schema):
    name: str
    slug: str


class VariantOut(Schema):
    id: int
    label: str
    sku: str
    price_satang: int                       # selling price now (after promotion). Admin endpoints return the list price here.
    original_price_satang: int | None = None  # list price, only when a promotion lowers it
    discount: DiscountOut | None = None
    weight_grams: int | None
    available: int | None = None   # units still buyable; null = not counted (always available)
    restock_alert_url: str | None = None  # LINE link to ask for a back-in-stock message (sold-out tracked variants only)


class OnlySizeOut(Schema):
    """The one size of a product that has a single size: enough to put it in the cart from a list."""
    sku: str
    label: str
    price_satang: int
    available: int | None         # None = not counted


class ProductListOut(Schema):
    slug: str
    name: str
    subtitle: str
    category: CategoryOut
    badge: str
    bands: list[str]
    image_url: str | None = None
    thumb_url: str | None = None
    price_from_satang: int
    original_price_from_satang: int | None = None
    discount: DiscountOut | None = None
    in_stock: bool = True
    price_varies: bool = False    # sizes at different prices: price_from_satang is the lowest
    only_size: OnlySizeOut | None = None


class PromotionBrief(Schema):
    name: str
    discount: DiscountOut
    ends_at: str | None


class ProductOut(ProductListOut):
    description: str
    ingredients: str
    fda_number: str
    storage_note: str
    variants: list[VariantOut]
    images: list[ProductImageOut] = []
    promotion: PromotionBrief | None = None


class VariantIn(Schema):
    label: str = Field(min_length=1, max_length=60)
    label_en: str = Field(default="", max_length=60)
    sku: str = Field(min_length=1, max_length=40)
    price_satang: int = Field(gt=0)
    weight_grams: int | None = Field(default=None, gt=0)
    is_active: bool = True
    track_stock: bool = True       # only for a new size. False = made to order, sold without counting


class ProductIn(Schema):
    category_slug: str
    slug: str = Field(pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$", max_length=120)
    name: str = Field(min_length=1, max_length=150)
    name_en: str = Field(default="", max_length=150)
    subtitle: str = ""
    subtitle_en: str = Field(default="", max_length=150)
    description: str = ""
    description_en: str = ""
    ingredients: str = Field(default="", max_length=2000)
    ingredients_en: str = Field(default="", max_length=2000)
    bands: list[str] = []
    badge: str = ""
    fda_number: str = ""
    storage_note: str = ""
    storage_note_en: str = Field(default="", max_length=200)
    is_active: bool = True
    is_featured: bool = False
    sort_order: int = Field(default=0, ge=0, le=32767)
    shelf_life_days: int | None = Field(default=None, ge=1, le=3650)
    variants: list[VariantIn] = Field(min_length=1)


class AdminVariantOut(VariantOut):
    label_en: str


class AdminProductOut(ProductOut):
    variants: list[AdminVariantOut]
    id: int
    is_active: bool
    is_featured: bool
    sort_order: int
    shelf_life_days: int | None
    name_en: str
    subtitle_en: str
    description_en: str
    ingredients_en: str
    storage_note_en: str
