"""Texts about discount codes.

How these work: core/messages.py.
"""

BAD_CODE = "โค้ดใช้ตัวอักษร A-Z ตัวเลข และขีดกลาง ยาว 2 ถึง 24 ตัว"
CAP_ONLY_FOR_PERCENT = "เพดานส่วนลดใช้กับโค้ดแบบเปอร์เซ็นต์เท่านั้น"
FREE_SHIPPING_HAS_NO_CAP = "โค้ดส่งฟรีไม่มีเพดานส่วนลด"
CODE_TAKEN = "โค้ดนี้มีอยู่แล้ว"
USED_CODE_CANNOT_CHANGE = "โค้ดนี้ถูกใช้แล้ว เปลี่ยนตัวโค้ดไม่ได้ ให้สร้างโค้ดใหม่แทน"
USED_CODE_CANNOT_GO = "โค้ดนี้ถูกใช้แล้ว ลบไม่ได้ ใช้ “ปิดโค้ด” แทนเพื่อเก็บประวัติ"
ITEMS_UNAVAILABLE = "สินค้าบางรายการหมดหรือไม่มีในระบบ"
FREE_SHIPPING = "ส่งฟรี"
DISCOUNT_OFF_CAPPED = "ลด {amount} (สูงสุด {cap})"
USED_UP = "โค้ดนี้ถูกใช้ครบจำนวนแล้ว"
PHONE_USED_UP = "เบอร์โทรนี้ใช้โค้ดนี้ครบสิทธิ์แล้ว"
NOT_FOR_DISCOUNTED = "โค้ดนี้ใช้กับสินค้าที่ลดราคาอยู่แล้วไม่ได้"
NOT_FOR_THIS_TOTAL = "โค้ดนี้ใช้กับยอดนี้ไม่ได้"
BELOW_MINIMUM = "ซื้อครบ {minimum} เพื่อใช้โค้ดนี้ (ขาดอีก {short})"
FREE_SHIPPING_NEEDS_DELIVERY = "โค้ดส่งฟรีใช้กับการจัดส่งถึงที่หรือฝากขนส่งเท่านั้น รับที่ร้านไม่มีค่าจัดส่งอยู่แล้ว"
