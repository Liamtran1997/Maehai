# Gom message, enum và hàm dùng chung

Quy ước nằm ở `AGENTS.md`, mục "Shared names". Ghi chú này chỉ nêu lý do.

## Trước đó

- 179 câu thông báo gõ thẳng trong hơn 20 file; 23 câu bị viết từ hai lần trở lên.
- Tên quyền, vai trò, hành động nhật ký và trạng thái là chuỗi gõ tay ở cả API lẫn quản trị. Gõ sai thì không báo lỗi, chỉ âm thầm không khớp.
- Kiểm tra ảnh, khoảng ngày, thời hạn giảm giá, số lượng, nút "đang lưu" và danh sách cần tải lại đều bị chép nhiều nơi.

## Đã chọn

> **Cập nhật cùng ngày:** hai dòng đầu dưới đây đã đổi. API giờ chỉ có tiếng Anh và mã; câu Thái, Anh nằm ở frontend. Xem [english.md](../specs/english.md) mục 4.

- **Mỗi app một `messages.py`**, không gom một file chung cho cả hệ thống: câu nằm cạnh nghiệp vụ dùng nó, file không phình quá to. Chỉ câu dùng ở nhiều app mới vào `core`.
- **Bản dịch vẫn tra theo câu tiếng Thái** trong `translations.py`. Đổi sang mã khoá phải sửa cả dữ liệu đã lưu (lịch sử đơn lưu câu Thái), mà không được thêm gì.
- **Enum của giao diện sinh từ API** bằng `pnpm gen:api`, có test báo khi quên chạy lại. Không giữ hai bản chép tay.
- **Test giữ quy ước**, vì quy ước chỉ ghi trong tài liệu sẽ bị quên.

## Cố ý chưa làm

- Gộp sổ kho thành phẩm và nguyên liệu: rủi ro cao, xem [review](2026-12-23-review-luong-hang-ban-ton.md) mục 5.
- Câu gửi qua LINE đã nằm chung ở `notifications/texts.py`. Câu trong nhật ký hoạt động để tại chỗ vì mỗi câu chỉ dùng một lần.

## Cách kiểm chứng không đổi hành vi

Schema OpenAPI trước và sau giống nhau từng byte; tập câu tiếng Thái trong code giống nhau, trừ dấu ฿ nay do `format_thb` thêm; toàn bộ test đạt.

Khác biệt nhỏ có chủ ý: nhật ký hoạt động hiện tên cho 15 hành động trước đây chỉ hiện mã; ô ngày giờ khuyến mãi và mã giảm giá luôn hiểu theo giờ Thái, kể cả khi trình duyệt đặt múi giờ khác; sau khi sửa kho, mọi màn hình liên quan đều tải lại.
