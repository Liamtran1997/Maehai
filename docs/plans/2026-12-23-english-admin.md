# Kế hoạch: tiếng Anh cho trang quản trị (giai đoạn 2)

> **Cho AI thực hiện:** dùng superpowers:executing-plans, làm lần lượt từng việc, đánh dấu `- [x]` khi xong.

**Mục tiêu:** nhân viên đổi trang quản trị sang tiếng Anh; tiếng Thái vẫn là mặc định.

**Cách làm:** `t("chữ Thái")` tra bảng `src/i18n/en.ts`; khoá có kiểu nên thiếu bản dịch thì không build được. Đổi ngôn ngữ sẽ tải lại trang. API nhận `X-Language: en` như shop.

**Trạng thái:** đã xong 23/12/2026.

**Spec:** [docs/specs/english.md](../specs/english.md), mục 5

## Ràng buộc chung

- Nội dung nhân viên gõ, tên sản phẩm, chi nhánh, nhật ký thao tác và phiếu in giữ tiếng Thái.
- Một từ Thái có hai nghĩa thì thêm `##ngữ cảnh`, ví dụ `t("ยกเลิก##status")`.

## Điểm dễ sai cần có kiểm tra

1. Lưu form khi đang dùng tiếng Anh không được ghi chữ Anh vào ô tiếng Thái.
2. Nhật ký thao tác ghi bằng tiếng Thái dù người thao tác dùng tiếng Anh.
3. Phiếu in và gợi ý lễ hội (so khớp theo tên Thái) không đổi theo ngôn ngữ.

## Việc

- [x] **API:** nhãn và mọi câu lỗi qua `tr()`; test quét mã nguồn để không sót câu nào.
- [x] **Quản trị:** bọc chuỗi, từ điển, nút `TH | EN` ở thanh trên và màn hình đăng nhập, ngày theo ngôn ngữ.
- [x] **Kiểm tra:** đi qua mọi trang ở hai ngôn ngữ; cập nhật spec và nhật ký; push.
