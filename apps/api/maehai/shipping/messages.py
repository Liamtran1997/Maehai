"""Messages about delivery dates. How these work: core/messages.py."""

from maehai.core.errors import Message

DATE_TOO_SOON = Message("DATE_TOO_SOON", "Order before 13:00 to receive it the next day. Please choose another date")
SHOP_CLOSED_THAT_DAY = Message("SHOP_CLOSED_THAT_DAY", "The shop does not deliver on that date (Sundays and days the shop is closed)")
CLOSED_DAYS_REVERSED = Message("CLOSED_DAYS_REVERSED", "The last closed day must not be before the first")
CLOSED_DAYS_PAST = Message("CLOSED_DAYS_PAST", "Only today and later days can be closed")
CLOSED_DAYS_TOO_MANY = Message("CLOSED_DAYS_TOO_MANY", "Up to {days} days can be closed at once")
