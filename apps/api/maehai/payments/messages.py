"""Messages about payments and refunds. How these work: core/messages.py."""

from maehai.core.errors import Message

NOT_PAYABLE = Message("NOT_PAYABLE", "This order cannot be paid yet")
PROMPTPAY_NOT_SET = Message("PROMPTPAY_NOT_SET", "The shop has not set up PromptPay yet")
SLIP_TYPES = Message("SLIP_TYPES", "Only JPG, PNG or WebP images are accepted")
SLIP_TOO_BIG = Message("SLIP_TOO_BIG", "The file is over {max_mb} MB")
PAYMENT_CLOSED = Message("PAYMENT_CLOSED", "This payment is already closed")
NO_SLIP = Message("NO_SLIP", "There is no slip for this payment yet")
ORDER_NOT_WAITING = Message("ORDER_NOT_WAITING", "The order is not waiting for payment, so it cannot be confirmed")
AMOUNT_MISMATCH = Message("AMOUNT_MISMATCH", "The payment does not match the order total")
NOT_WAITING_FOR_REVIEW = Message("NOT_WAITING_FOR_REVIEW", "This payment is not waiting for a slip check")
NOTHING_TO_REFUND = Message("NOTHING_TO_REFUND", "A refund can only be recorded for an order that was paid and then cancelled")
ALREADY_REFUNDED = Message("ALREADY_REFUNDED", "The refund is already recorded")
REFUND_TOO_MUCH = Message("REFUND_TOO_MUCH", "The refund is more than the customer paid")
PARTIAL_REFUND_NEEDS_REASON = Message("PARTIAL_REFUND_NEEDS_REASON", "Write a reason when refunding less than the full amount")
BAD_REFUND_DATE = Message("BAD_REFUND_DATE", "The refund date must be between the payment date and today")
