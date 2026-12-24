"""Messages about products, categories and promotions. How these work: core/messages.py."""

from maehai.core.errors import Message

PHOTO_TYPES = Message("PHOTO_TYPES", "Only JPG, PNG or WebP is accepted")
BAD_PHOTO_ORDER = Message("BAD_PHOTO_ORDER", "The order must list every photo of this product exactly once")
TOO_MANY_PHOTOS = Message("TOO_MANY_PHOTOS", "A product can have up to {max} photos")
CATEGORY_SLUG_TAKEN = Message("CATEGORY_SLUG_TAKEN", "This slug is already used")
CATEGORY_IN_USE = Message("CATEGORY_IN_USE", "This category still has products. Move them first, or hide the category instead of deleting it")
PRICE_BELOW_DISCOUNT = Message("PRICE_BELOW_DISCOUNT", "{name} ({size}) costs no more than the discount, so it will not be discounted")
BAD_SCOPE = Message("BAD_SCOPE", "This discount scope is not valid")
CHOOSE_PRODUCTS = Message("CHOOSE_PRODUCTS", "Choose at least 1 product")
CHOOSE_CATEGORIES = Message("CHOOSE_CATEGORIES", "Choose at least 1 category")
PROMOTION_STARTED = Message("PROMOTION_STARTED", "This promotion has started. End it instead of deleting it, so its history is kept")
BAD_BANDS = Message("BAD_BANDS", "Bands must be among: {allowed}")
BAD_BADGE = Message("BAD_BADGE", "The badge must be one of: {allowed}")
DUPLICATE_SIZES = Message("DUPLICATE_SIZES", "SKU and size name must be unique within a product")
UNKNOWN_CATEGORY = Message("UNKNOWN_CATEGORY", "Unknown category")
PRODUCT_SLUG_TAKEN = Message("PRODUCT_SLUG_TAKEN", "This slug is already used")
