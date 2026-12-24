# Kế hoạch: chống thất thoát, đợt 0

> **Cho AI thực hiện:** dùng superpowers:executing-plans, làm lần lượt từng việc, đánh dấu `- [x]` khi xong.

**Mục tiêu:** hàng không biến mất mà không ai duyệt; doanh thu không tính đơn đã huỷ.

**Cách làm:** một module `inventory/limits.py` giữ hạn mức theo ngày, đọc từ sổ kho (cờ `self_approved` và `value_satang` trên dòng sổ). Mọi đường giảm tồn không có người duyệt đều đi qua đó. Đơn hàng lọc qua một hàm `staff_orders(request)`.

**Spec:** [docs/specs/loss-prevention.md](../specs/loss-prevention.md)

## Điểm dễ sai cần có kiểm tra

1. Hai người bấm cùng lúc không cùng lọt hạn mức (thử trên Postgres, SQLite không khoá dòng).
2. Phiếu kiểm kê do quản lý tự gửi cũng phải tính vào hạn mức, nếu không quản lý chia nhỏ phiếu được.
3. Hạn mức sang ngày mới theo giờ Thái, không theo UTC.
4. Đếm mù: phiếu kiểm kê không được lộ số hệ thống qua trường `sent`.
5. Lọc đơn phải áp cho cả thanh toán và slip, không chỉ danh sách.

## Việc

- [x] **API kho:** `limits.py`; ghi hỏng có lý do; bỏ sửa tồn trực tiếp; kiểm kê từng phần; duyệt chéo; tắt theo dõi; CSV; món ẩn còn hàng; giao nhận hai người.
- [x] **API đơn và báo cáo:** doanh thu, "ยกเลิกหลังชำระเงิน", phạm vi đơn, việc cần làm theo chi nhánh, giá nhập, lệnh `check_staff_branches`.
- [x] **Quản trị:** trang tồn, nguyên liệu, kiểm kê, phiếu nhập, dashboard, nhân viên; tiếng Thái và tiếng Anh.
- [x] **Kiểm tra:** toàn bộ test, đua song song trên Postgres, trình duyệt; tài liệu; push.
