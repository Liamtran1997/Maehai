# Kế hoạch: dashboard ภาพรวม và so sánh hai mốc thời gian

> **Cho AI thực hiện:** dùng superpowers:executing-plans, làm lần lượt từng việc, đánh dấu `- [x]` khi xong.

**Mục tiêu:** chủ tiệm, quản lý và quản lý chi nhánh thấy số bán hàng của mình và so được với một mốc khác.

**Cách làm:** `reports/windows.py` đổi lựa chọn kỳ thành hai khoảng thời gian; `reports/overview.py` tính cùng một bộ số cho từng khoảng; một API `GET /reports/overview` thay cho `/reports/summary`. Phạm vi chi nhánh lấy từ `visible_branch_ids`.

**Spec:** [docs/specs/dashboard.md](../specs/dashboard.md).

## Điểm dễ sai cần có kiểm tra

1. Kỳ đang dở: tiền vào hôm qua sau giờ hiện tại không được tính vào kỳ so sánh.
2. Quản lý chi nhánh thấy số của nơi khác ở một khối phụ (chờ hoàn, hàng hỏng, khách).
3. Tổng của một bảng chi tiết không bằng doanh thu.
4. Cuối tháng và năm nhuận: 31/03 lùi một tháng, 29/02 lùi một năm, trọn tháng so với trọn tháng.
5. Đổi kỳ khi mạng chậm: tiêu đề kỳ mới đi với số cũ.

## Việc

- [x] **Kỳ và kỳ so sánh:** `windows.py`, mã lỗi, test từng lựa chọn.
- [x] **API:** `overview.py`, quyền `reports.branch`, bỏ `/reports/summary`, chuyển test cũ, test phạm vi và tổng.
- [x] **Màn hình:** bộ chọn trên địa chỉ trang, sáu số, biểu đồ hai kỳ, các bảng; tiếng Thái và tiếng Anh.
- [x] **Kiểm tra:** toàn bộ test, 50.000 đơn trên Postgres, trình duyệt 375 px và 1280 px; tài liệu; push.
