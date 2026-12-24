"""Messages about discount codes. How these work: core/messages.py."""

from maehai.core.errors import Message

BAD_CODE = Message("BAD_CODE", "A code uses A-Z, numbers and hyphens, 2 to 24 characters")
CAP_ONLY_FOR_PERCENT = Message("CAP_ONLY_FOR_PERCENT", "A maximum discount only applies to percent codes")
FREE_SHIPPING_HAS_NO_CAP = Message("FREE_SHIPPING_HAS_NO_CAP", "Free delivery codes have no maximum discount")
COUPON_CODE_TAKEN = Message("COUPON_CODE_TAKEN", "This code already exists")
USED_CODE_CANNOT_CHANGE = Message("USED_CODE_CANNOT_CHANGE", "This code has been used and cannot be renamed. Create a new one instead")
USED_CODE_CANNOT_GO = Message("USED_CODE_CANNOT_GO", "This code has been used and cannot be deleted. End it instead, so its history is kept")
USED_UP = Message("USED_UP", "This code has been fully used")
PHONE_USED_UP = Message("PHONE_USED_UP", "This phone number has already used this code")
NOT_FOR_DISCOUNTED = Message("NOT_FOR_DISCOUNTED", "This code cannot be used on items already on sale")
NOT_FOR_THIS_TOTAL = Message("NOT_FOR_THIS_TOTAL", "This code cannot be used on this order")
BELOW_MINIMUM = Message("BELOW_MINIMUM", "Spend {minimum_satang} to use this code ({short_satang} to go)")
FREE_SHIPPING_NEEDS_DELIVERY = Message("FREE_SHIPPING_NEEDS_DELIVERY", "Free delivery codes only apply to delivery. Pickup is already free")
COUPON_NOT_FOUND = Message("COUPON_NOT_FOUND", "This code does not exist or has expired")
