from django.db import transaction

from maehai.core.errors import ApiError

from . import messages as msg
from .models import Badge, Band, Category, PriceChange, Product, ProductVariant
from .schemas import ProductIn


def _validate(data: ProductIn) -> Category:
    valid_bands = set(Band.values)
    if not set(data.bands) <= valid_bands:
        raise ApiError(422, msg.BAD_BANDS(allowed=sorted(valid_bands)))
    if data.badge not in Badge.values:
        raise ApiError(422, msg.BAD_BADGE(allowed=Badge.values))
    skus = [v.sku for v in data.variants]
    labels = [v.label for v in data.variants]
    if len(set(skus)) != len(skus) or len(set(labels)) != len(labels):
        raise ApiError(422, msg.DUPLICATE_SIZES)
    try:
        return Category.objects.get(slug=data.category_slug)
    except Category.DoesNotExist:
        raise ApiError(422, msg.UNKNOWN_CATEGORY) from None


@transaction.atomic
def save_product(data: ProductIn, product: Product | None = None, actor: str = "system") -> Product:
    category = _validate(data)
    fields = data.model_dump(exclude={"category_slug", "variants"})
    if product is None:
        if Product.objects.filter(slug=data.slug).exists():
            raise ApiError(409, msg.PRODUCT_SLUG_TAKEN)
        product = Product.objects.create(category=category, **fields)
    else:
        if Product.objects.filter(slug=data.slug).exclude(pk=product.pk).exists():
            raise ApiError(409, msg.PRODUCT_SLUG_TAKEN)
        for k, v in fields.items():
            setattr(product, k, v)
        product.category = category
        product.save()

    # Replace variants by sku: update existing, create new, deactivate removed ones (keeps order history intact).
    existing = {v.sku: v for v in product.variants.all()}
    for i, v in enumerate(data.variants):
        values = {"label": v.label, "label_en": v.label_en, "price_satang": v.price_satang, "weight_grams": v.weight_grams,
                  "is_active": v.is_active, "sort_order": i}
        if v.sku in existing:
            row = existing[v.sku]
            if row.price_satang != v.price_satang:
                PriceChange.objects.create(variant=row, old_price_satang=row.price_satang, new_price_satang=v.price_satang, actor=actor)
            for k, val in values.items():
                setattr(row, k, val)
            row.save()
        else:
            new = ProductVariant.objects.create(product=product, sku=v.sku, track_stock=v.track_stock, **values)
            PriceChange.objects.create(variant=new, old_price_satang=None, new_price_satang=v.price_satang, actor=actor)
    incoming = {v.sku for v in data.variants}
    product.variants.exclude(sku__in=incoming).update(is_active=False)
    return product
