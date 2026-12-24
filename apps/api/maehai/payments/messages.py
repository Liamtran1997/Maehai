"""Texts about payments and refunds.

How these work: core/messages.py.
"""

NOT_PAYABLE = "คำสั่งซื้อนี้ยังชำระเงินไม่ได้"
PROMPTPAY_NOT_SET = "ร้านยังไม่ได้ตั้งค่า PromptPay"
SLIP_TYPES = "รองรับเฉพาะรูป JPG, PNG หรือ WebP"
SLIP_TOO_BIG = "ไฟล์ใหญ่เกิน 5 MB"
PAYMENT_CLOSED = "การชำระเงินนี้ปิดแล้ว"
NO_SLIP = "ยังไม่มีสลิปสำหรับรายการนี้"
ORDER_NOT_WAITING = "สถานะคำสั่งซื้อไม่ตรง ยืนยันการชำระไม่ได้"
AMOUNT_MISMATCH = "ยอดชำระไม่ตรงกับยอดคำสั่งซื้อ"
NOT_WAITING_FOR_REVIEW = "รายการนี้ไม่ได้รอตรวจสลิป"
NOTHING_TO_REFUND = "บันทึกการคืนเงินได้เฉพาะคำสั่งซื้อที่ชำระเงินแล้วและถูกยกเลิก"
ALREADY_REFUNDED = "บันทึกการคืนเงินไปแล้ว"
REFUND_TOO_MUCH = "ยอดคืนมากกว่ายอดที่ลูกค้าชำระ"
PARTIAL_REFUND_NEEDS_REASON = "คืนไม่เต็มจำนวน ต้องเขียนเหตุผล"
BAD_REFUND_DATE = "วันที่คืนเงินต้องอยู่ระหว่างวันที่รับชำระกับวันนี้"
