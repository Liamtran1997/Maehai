"""Messages about orders. How these work: core/messages.py."""

from maehai.core.errors import Message

ORDER_NOT_YOUR_BRANCH = Message("ORDER_NOT_YOUR_BRANCH", "You can only create orders that your own branch fills")
YOUR_BRANCH_IS_SHORT = Message("YOUR_BRANCH_IS_SHORT", "Your branch does not have enough stock for this order")
PICKUP_KEEPS_BRANCH = Message("PICKUP_KEEPS_BRANCH", "The branch of a pickup order cannot be changed")
DATE_PAST = Message("DATE_PAST", "Choose today or a later day")
ORDER_CLOSED = Message("ORDER_CLOSED", "This order is closed")
LOOKUP_FAILED = Message("LOOKUP_FAILED", "Order not found. Please check the order number and phone number")
ORDER_NOT_FOUND = Message("ORDER_NOT_FOUND", "Order not found")
BAD_PHONE = Message("BAD_PHONE", "This phone number is not valid")
BAD_POSTAL_CODE = Message("BAD_POSTAL_CODE", "The postal code must have 5 digits")
ADDRESS_INCOMPLETE = Message("ADDRESS_INCOMPLETE", "Please complete the delivery address")
ADDRESS_UNKNOWN = Message("ADDRESS_UNKNOWN", "There is no such subdistrict in this district and province. Choose them from the list")
BAD_STATUS_MOVE = Message("BAD_STATUS_MOVE", "The status cannot change from {from_status} to {to_status}")
MONEY_STATUS = Message("MONEY_STATUS", "This status only changes by setting the delivery fee or confirming the payment")
FEE_LOCKED = Message("FEE_LOCKED", "The delivery fee can no longer be changed")
FEE_WAIVED = Message("FEE_WAIVED", "This order has a free delivery code, so there is no fee to set")
PRICE_CHANGED = Message("PRICE_CHANGED", "The goods now cost {now_satang} satang, not {was_satang}. Show the new total and ask again")
PICKUP_NOT_SHIPPED = Message("PICKUP_NOT_SHIPPED", "A pickup order is handed over at the shop, it is not shipped")
ONLY_PICKUP_IS_READY = Message("ONLY_PICKUP_IS_READY", "Only an order the customer collects can be ready for pickup")
CHECK_SLIP_BEFORE_CANCEL = Message("CHECK_SLIP_BEFORE_CANCEL", "The customer has sent a slip. Confirm it or refuse it, then cancel")
CHECK_SLIP_FIRST = Message("CHECK_SLIP_FIRST", "The customer has sent a slip. Check it before changing the delivery fee")
