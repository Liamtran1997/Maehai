# Kế hoạch: ghi nhận hoàn tiền và tạo đơn hộ khách

> **Cho AI thực hiện:** dùng superpowers:executing-plans, làm lần lượt từng việc, đánh dấu `- [x]` khi xong.

**Mục tiêu:** không quên trả tiền cho đơn đã huỷ; đơn LINE và điện thoại vào cùng sổ với đơn online.

**Cách làm:** bảng `payments.Refund` gắn 1–1 với thanh toán đã xác nhận. Đơn tạo hộ đi qua đúng `orders.services.create_order` của shop, thêm `channel` và `created_by`.

**Spec:** [docs/specs/day-close.md](../specs/day-close.md), phần B (mục 4) và C (mục 5). Phần A chờ chủ tiệm trả lời.

## Điểm dễ sai cần có kiểm tra

1. Khách chưa đồng ý điều khoản thì API không tạo QR, không chỉ ẩn trên màn hình.
2. Khách không thấy mã giao dịch hoàn tiền, ghi chú và tên nhân viên.
3. Đơn mà chi nhánh khác phải xuất hàng: không để lại đơn hay hàng bị giữ.
4. Đơn huỷ từ lâu chưa hoàn tiền vẫn hiện trên dashboard.

## Việc

- [x] **API hoàn tiền:** ghi nhận, kiểm số tiền và ngày, danh sách chờ hoàn, dashboard.
- [x] **API đơn hộ:** quyền `orders.create`, lựa chọn cho form, tạo đơn, đồng ý điều khoản, giữ hàng 24 giờ.
- [x] **Màn hình:** form tạo đơn, link cho khách, khung hoàn tiền, lọc theo kênh; trang đơn của khách.
- [x] **Kiểm tra:** toàn bộ test, trình duyệt máy tính và điện thoại, tiếng Thái và tiếng Anh; tài liệu; push.
