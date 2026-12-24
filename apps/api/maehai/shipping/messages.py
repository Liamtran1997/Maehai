"""Messages about delivery dates. How these work: core/messages.py."""

from maehai.core.errors import Message

DATE_TOO_SOON = Message("DATE_TOO_SOON", "Order before 13:00 to receive it the next day. Please choose another date")
SHOP_CLOSED_THAT_DAY = Message("SHOP_CLOSED_THAT_DAY", "The shop does not deliver on that date (Sundays and public holidays)")
