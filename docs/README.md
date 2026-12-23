# Tài liệu dự án

| Cần ghi gì | Ở đâu | Tên file |
|---|---|---|
| **Spec**: làm gì, vì sao, chủ tiệm đã quyết gì | [`specs/`](specs/) | `<chủ-đề>.md`, mỗi chủ đề một file, cập nhật tại chỗ |
| **Kế hoạch**: các bước triển khai một spec | [`plans/`](plans/) | `YYYY-MM-DD-<tính-năng>.md` |
| **Ghi chú**: quyết định, kết quả tìm hiểu, sự cố và cách xử lý | [`notes/`](notes/) | `YYYY-MM-DD-<chủ-đề>.md` |
| **Nhật ký**: đã đổi gì, ngày nào | [`changelog.md`](changelog.md) | một file, mới nhất ở trên |

Chuẩn bị mở web cho khách: [`go-live-checklist.md`](go-live-checklist.md).

## Một thay đổi đi qua các bước nào

1. **Tính năng mới hoặc đổi nghiệp vụ:** viết hoặc cập nhật spec, chờ duyệt, rồi viết kế hoạch và làm theo.
2. **Sửa lỗi, chỉnh nhỏ:** không cần spec hay kế hoạch. Nếu nguyên nhân khó tìm hoặc dễ gặp lại thì thêm một ghi chú.
3. **Khi làm xong:** cập nhật dòng "Trạng thái" của spec và thêm một dòng vào nhật ký, trong cùng commit với code.

Nhật ký chỉ ghi thay đổi mà khách, nhân viên hoặc người vận hành nhận thấy. Chi tiết kỹ thuật nằm trong nội dung commit (`git log`).
