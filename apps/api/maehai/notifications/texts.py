"""Thai wording of LINE messages. Short, one action per message, always with the link to act on.

The only Thai in the API: LINE messages go straight to people, so there is no front end to put them into words.
Everything else leaves the API as codes and values (core/errors.py)."""
import re
from datetime import date
from urllib.parse import quote

from django.conf import settings

from maehai.core.money import format_thb
from maehai.core.numbering import BE_OFFSET

RESTOCK_PREFIX = "แจ้งเตือนสินค้า"            # customers send "<prefix> <sku>" from the product page
RESTOCK_RE = re.compile(rf"^{RESTOCK_PREFIX}\s+([A-Za-z0-9._-]{{1,40}})$")
LINK_RE = re.compile(r"(MH-\d{4}-\d{6})\s+(?:รหัส\s*)?([A-Z2-9]{8})", re.IGNORECASE)
MONTHS = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."]
RECEIVED = {"received_full": "รับครบ", "received_partial": "รับบางส่วน", "received_none": "ไม่รับทั้งหมด"}
PROBLEMS = {"SCHEDULER_STOPPED": "โปรแกรมที่ยกเลิกออเดอร์ค้างชำระและตรวจเงิน TrueMoney หยุดทำงาน", "JOB_FAILING": "งานอัตโนมัติ {job} ทำงานไม่สำเร็จ",
            "LIMITS_OFF": "Redis ไม่ตอบ การจำกัดการส่งคำขอถี่ไม่ทำงาน และพนักงานเข้าสู่ระบบไม่ได้",
            "BACKUP_MISSING": "ไม่มีการสำรองข้อมูลเกินหนึ่งวัน"}
UNKNOWN_PRODUCT = "ไม่พบสินค้านี้ ลองกดปุ่มจากหน้าสินค้าบนเว็บอีกครั้ง"


def thai_date(d: date) -> str:
    """12 ต.ค. 2569 (Buddhist era)."""
    return f"{d.day} {MONTHS[d.month - 1]} {d.year + BE_OFFSET}"


def line_link_url(order) -> str:
    """Opens LINE with a prefilled message to the shop's OA. Sending it connects this order to the customer's LINE."""
    text = f"{order.number} รหัส {order.line_link_code}"
    return f"https://line.me/R/oaMessage/{settings.LINE_OA_ID}/?{quote(text)}"


def order_url(order) -> str:
    return f"{settings.PUBLIC_SHOP_URL}/orders/{order.number}?t={order.public_token}"


def receipt_url(order) -> str:
    return f"{settings.PUBLIC_SHOP_URL}/orders/{order.number}/receipt?t={order.public_token}"


def _admin_url(order) -> str:
    return f"{settings.ADMIN_URL}/orders/{order.number}"


def _slip_url(doc) -> str:
    return f"{settings.ADMIN_URL}/warehouse/documents/{doc.number}"


def staff_new_order(order) -> str:
    action = "ต้องแจ้งค่าจัดส่ง" if order.shipping_fee_satang is None else "รอลูกค้าชำระเงิน"
    where = "\nลูกค้าพิมพ์ที่อยู่เอง ไม่ตรงกับรายการ ตรวจก่อนส่ง" if order.address_unlisted else ""
    return (f"คำสั่งซื้อใหม่ {order.number}\n{order.customer_name} · {order.shipping_method.name}\n"
            f"สินค้า {format_thb(order.subtotal_satang)} · นัดรับ {thai_date(order.requested_date)}{where}\n{action}\n{_admin_url(order)}")


def staff_slip(order, amount_satang: int) -> str:
    return f"ลูกค้าแนบสลิป {order.number}\nยอด {format_thb(amount_satang)}\nตรวจสลิป: {_admin_url(order)}"


def staff_paid_online(order) -> str:
    return f"ได้รับเงินทาง TrueMoney แล้ว {format_thb(order.total_satang)}\nคำสั่งซื้อ {order.number} พร้อมจัดเตรียม\n{_admin_url(order)}"


def staff_low_stock(variant, branch, available: int) -> str:
    what = "หมดแล้ว" if available <= 0 else f"เหลือ {available}"
    return f"สต็อกใกล้หมด {branch.name}\n{variant} {what}\nเติมสต็อกที่: {settings.ADMIN_URL}/warehouse?tab=stock"


def staff_background_problem(problem) -> str:
    return f"ระบบมีปัญหา: {PROBLEMS[problem.code].format(**problem.params)}\nแจ้งผู้ดูแลเซิร์ฟเวอร์: {settings.ADMIN_URL}"


def customer_fee_quoted(order) -> str:
    return (f"ร้านแม่ฮายแจ้งค่าจัดส่งแล้ว\nคำสั่งซื้อ {order.number}\nค่าจัดส่ง {format_thb(order.shipping_fee_satang)} "
            f"· รวมทั้งสิ้น {format_thb(order.total_satang)}\nเปิดลิงก์เพื่อชำระเงิน:\n{order_url(order)}")


def customer_paid(order) -> str:
    return f"ได้รับการชำระเงินแล้ว {format_thb(order.total_satang)}\nคำสั่งซื้อ {order.number} ร้านกำลังจัดเตรียมสินค้า นัดรับ {thai_date(order.requested_date)}\n{order_url(order)}"


def customer_slip_rejected(order, reason: str) -> str:
    return f"สลิปของคำสั่งซื้อ {order.number} ไม่ผ่าน{f': {reason}' if reason else ''}\nกรุณาตรวจสอบและแนบใหม่:\n{order_url(order)}"


def customer_payment_short(order, received_satang: int, missing_satang: int) -> str:
    return (f"ร้านได้รับเงิน {format_thb(received_satang)} สำหรับคำสั่งซื้อ {order.number} ยังขาดอีก {format_thb(missing_satang)}\n"
            f"เปิดลิงก์เพื่อโอนส่วนที่ขาด:\n{order_url(order)}")


def customer_qr_replaced(order, urgent: bool) -> str:
    warning = "อย่าโอนเงินด้วย QR เดิม ร้านหยุดใช้บัญชีนั้นแล้ว" if urgent else "ร้านเปลี่ยนบัญชีรับเงิน QR เดิมใช้ไม่ได้แล้ว"
    return f"{warning}\nคำสั่งซื้อ {order.number} เปิดลิงก์เพื่อดูวิธีชำระเงินล่าสุด ถ้าโอนไปแล้วให้แนบสลิปที่ลิงก์นี้:\n{order_url(order)}"


def staff_account_changed(new, old, actor: str) -> str:
    was = f"\nบัญชีเดิม {old} ยังต้องดูสลิปต่อ อย่าเพิ่งปิดบัญชีที่ธนาคาร" if old else ""
    return f"เปลี่ยนบัญชีรับเงินเป็น {new} โดย {actor}{was}\nถ้าไม่ใช่คนในร้านทำ ให้หยุดใช้ทันที: {settings.ADMIN_URL}/payments"


def staff_account_blocked(account, actor: str) -> str:
    return f"หยุดใช้บัญชีรับเงิน {account} โดย {actor}\nลูกค้าจ่าย PromptPay ไม่ได้จนกว่าจะเปิดบัญชีอื่น: {settings.ADMIN_URL}/payments"


def customer_date_changed(order, was: date) -> str:
    return (f"ร้านเปลี่ยนวันนัดรับของคำสั่งซื้อ {order.number}\nจาก {thai_date(was)} เป็น {thai_date(order.requested_date)}\n"
            f"ถ้าไม่สะดวกวันนี้ ตอบกลับทาง LINE นี้ได้เลย\n{order_url(order)}")


def customer_ready(order) -> str:
    return (f"สินค้าพร้อมให้รับแล้ว\nคำสั่งซื้อ {order.number} · {order.shipping_method.name}\nนัดรับ {thai_date(order.requested_date)}\n"
            f"แจ้งเลขที่สั่งซื้อกับพนักงานที่ร้าน\n{order_url(order)}")


def customer_shipped(order) -> str:
    ref = f"\nเลขใบฝากส่ง/พัสดุ: {order.tracking_ref}" if order.tracking_ref else ""
    return f"ร้านจัดส่งสินค้าแล้ว\nคำสั่งซื้อ {order.number} ผ่าน {order.shipping_method.name}{ref}\nดูรายละเอียด: {order_url(order)}"


def customer_cancelled(order) -> str:
    return f"คำสั่งซื้อ {order.number} ถูกยกเลิก\nหากชำระเงินแล้วหรือมีข้อสงสัย ติดต่อร้านทาง LINE นี้ได้เลย"


def link_ok(order) -> str:
    return f"เชื่อมต่อ LINE กับคำสั่งซื้อ {order.number} แล้ว\nร้านจะแจ้งเมื่อมีค่าจัดส่ง ได้รับเงิน และสินค้าพร้อมรับหรือจัดส่งแล้ว"


def customer_restocked(variant) -> str:
    return (f"{variant} กลับมามีของแล้ว\nสั่งได้เลยที่: "
            f"{settings.PUBLIC_SHOP_URL}/products/{variant.product.slug}\n(จำนวนจำกัด ร้านไม่ได้กันของไว้ให้)")


def restock_ok(variant) -> str:
    return f"รับทราบ ร้านจะแจ้งทาง LINE นี้เมื่อ {variant} กลับมามีของ"


def restock_in_stock(variant) -> str:
    return f"{variant} ตอนนี้มีของอยู่แล้ว สั่งได้เลยที่ {settings.PUBLIC_SHOP_URL}/products/{variant.product.slug}"


LINK_HELP = "ส่งข้อความจากหน้าคำสั่งซื้อบนเว็บเพื่อเชื่อมต่อ LINE (กดปุ่ม “รับแจ้งเตือนทาง LINE”)"


def _items_summary(doc, limit: int = 4) -> str:
    lines = list(doc.lines.select_related("variant__product", "material"))
    names = [(ln.variant.product.name if ln.variant_id else ln.material.name) for ln in lines]
    more = f" และอีก {len(names) - limit} รายการ" if len(names) > limit else ""
    return ", ".join(names[:limit]) + more


def staff_transfer_sent(doc) -> str:
    vehicle = f" · รถ {doc.vehicle}" if doc.vehicle else ""
    return (f"มีของส่งมาถึง {doc.to_branch.name}\nใบส่ง {doc.number}{vehicle}\n{_items_summary(doc)}\n"
            f"กรุณาตรวจรับในระบบ: {_slip_url(doc)}")


def staff_transfer_discrepancy(doc, return_doc) -> str:
    back = f"\nของที่ไม่รับกลับคลังกลาง: ใบคืน {return_doc.number}" if return_doc else ""
    return (f"การรับของไม่ครบ {doc.number} ({doc.to_branch.name})\n"
            f"สถานะ: {RECEIVED.get(doc.status, doc.status)}{back}\nดูรายละเอียด: {_slip_url(doc)}")


def staff_return_sent(doc) -> str:
    return (f"มีของส่งคืนคลังกลาง {doc.number} จาก {doc.from_branch.name}\n{_items_summary(doc)}\n"
            f"กรุณารับในระบบ: {_slip_url(doc)}")


def staff_stock_overdue(doc) -> str:
    return (f"ใบ {doc.number} ยังไม่ได้รับยืนยันเกิน 24 ชั่วโมง\n"
            f"{doc.from_branch.name} → {doc.to_branch.name}\nตรวจสอบ: {_slip_url(doc)}")


def staff_expiring(branch, lots, limit: int = 10) -> str:
    lines = [f"{x.variant.product.name} ({x.variant.label}) {x.quantity} ชิ้น ถึง {thai_date(x.expires_on)}" for x in lots[:limit]]
    more = [f"และอีก {len(lots) - limit} รายการ"] if len(lots) > limit else []
    return "\n".join([f"ของหมดอายุหรือใกล้หมดอายุ {branch.name}", *lines, *more, f"ดูและตัดของเสีย: {settings.ADMIN_URL}/warehouse?tab=expiry"])
