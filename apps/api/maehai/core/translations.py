"""English for the Thai texts customers can receive from the API. Key = the exact Thai text in the code."""

EN: dict[str, str] = {
    # order status
    "รอร้านแจ้งค่าจัดส่ง": "Waiting for the shop to confirm the delivery fee",
    "รอชำระเงิน": "Waiting for payment",
    "ชำระแล้ว": "Paid",
    "กำลังจัดเตรียม": "Being prepared",
    "จัดส่งแล้ว": "Shipped",
    "สำเร็จ": "Completed",
    "ยกเลิก": "Cancelled",
    # order events
    "ค่าจัดส่ง": "Delivery fee",
    "(แก้ไข)": "(updated)",
    "จัดจากสาขา": "Prepared at",
    "ยืนยันการชำระเงิน": "payment confirmed",
    # placing an order
    "เบอร์โทรศัพท์ไม่ถูกต้อง": "This phone number is not valid",
    "เลขไปรษณีย์ต้องมี 5 หลัก": "The postal code must have 5 digits",
    "กรุณายอมรับนโยบายความเป็นส่วนตัวและเงื่อนไขการสั่งซื้อก่อน": "Please accept the privacy policy and the order terms first",
    "ตะกร้าว่างหรือมีรายการมากเกินไป": "The cart is empty or has too many items",
    "จำนวนต้องอยู่ระหว่าง 1 ถึง {max}": "Quantity must be between 1 and {max}",
    "สินค้าบางรายการหมดหรือไม่มีในระบบ": "Some items are sold out or no longer available",
    "สินค้าบางรายการหมดหรือไม่มีในระบบ: {items}": "Some items are sold out or no longer available: {items}",
    "วิธีรับสินค้าไม่ถูกต้อง": "This delivery option is not valid",
    "กรุณากรอกที่อยู่จัดส่งให้ครบ": "Please complete the delivery address",
    "สั่งก่อน 13:00 น. รับของได้วันถัดไป เลือกวันที่ใหม่": "Order before 13:00 to receive it the next day. Please choose another date",
    "วันที่เลือกร้านไม่มีรอบจัดส่ง (วันอาทิตย์และวันหยุดนักขัตฤกษ์)": "The shop does not deliver on that date (Sundays and public holidays)",
    "สินค้าไม่พอสำหรับคำสั่งซื้อนี้: {items}": "Not enough stock for this order: {items}",
    "{name} ({size}) เหลือ {left}": "{name} ({size}): {left} left",
    # finding an order
    "ไม่พบคำสั่งซื้อ": "Order not found",
    "ไม่พบคำสั่งซื้อ ตรวจสอบเลขที่และเบอร์โทรอีกครั้ง": "Order not found. Please check the order number and phone number",
    "ส่งคำขอถี่เกินไป กรุณารอสักครู่แล้วลองใหม่": "Too many requests. Please wait a moment and try again",
    # payment
    "คำสั่งซื้อนี้ยังชำระเงินไม่ได้": "This order cannot be paid yet",
    "ร้านยังไม่ได้ตั้งค่า PromptPay": "The shop has not set up PromptPay yet",
    "รองรับเฉพาะรูป JPG, PNG หรือ WebP": "Only JPG, PNG or WebP images are accepted",
    "ไฟล์ใหญ่เกิน 5 MB": "The file is larger than 5 MB",
    "การชำระเงินนี้ปิดแล้ว": "This payment is already closed",
    "สลิปไม่ผ่านการตรวจสอบ": "The slip could not be verified",
    # discount codes
    "ไม่พบโค้ดนี้หรือหมดอายุแล้ว": "This code does not exist or has expired",
    "โค้ดนี้ถูกใช้ครบจำนวนแล้ว": "This code has been fully used",
    "เบอร์โทรนี้ใช้โค้ดนี้ครบสิทธิ์แล้ว": "This phone number has already used this code",
    "โค้ดนี้ใช้กับสินค้าที่ลดราคาอยู่แล้วไม่ได้": "This code cannot be used on items already on sale",
    "ซื้อครบ {minimum} เพื่อใช้โค้ดนี้ (ขาดอีก {short})": "Spend {minimum} to use this code ({short} to go)",
    "โค้ดส่งฟรีใช้กับการจัดส่งถึงที่หรือฝากขนส่งเท่านั้น รับที่ร้านไม่มีค่าจัดส่งอยู่แล้ว": "Free delivery codes only apply to delivery. Pickup is already free",
    "โค้ดนี้ใช้กับยอดนี้ไม่ได้": "This code cannot be used on this order",
    "ส่งฟรี": "Free delivery",
    "ลด {amount}": "{amount} off",
    "ลด {amount} (สูงสุด {cap})": "{amount} off (up to {cap})",
    # campaign preview
    "ลิงก์ตัวอย่างหมดอายุหรือไม่ถูกต้อง": "This preview link has expired or is not valid",
    "ไม่พบแคมเปญนี้": "Campaign not found",
}
