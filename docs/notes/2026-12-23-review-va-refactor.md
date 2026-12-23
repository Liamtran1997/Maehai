# Review cấu trúc và refactor phần kho, sản phẩm

**Kết luận review:** cấu trúc monorepo và cách chia theo domain ổn, giữ nguyên. Vấn đề tập trung ở phần kho: `inventory/api.py` (866 dòng) và `Warehouse.tsx` (572 dòng) gộp quá nhiều việc.

**Đã làm, không đổi nghiệp vụ, đường dẫn API hay giao diện:**
- API kho: endpoint theo nhóm trong `inventory/api/`; `schemas.py` là dạng dữ liệu, `access.py` là quyền theo chi nhánh, `serializers.py` là chuyển đổi dữ liệu trả về.
- Trang quản trị: mỗi tab kho một file trong `pages/warehouse/`; form sản phẩm ở `pages/products/`; hàm ngày giờ dùng chung ở `lib/datetime.ts`.
- Kiểm tra tự động: `ruff check` chỉ bắt lỗi thật và đang sạch; TypeScript báo lỗi khi có biến hoặc import thừa.

**Cố ý để nguyên:**
- Một số import nằm trong hàm giữa `orders`, `payments`, `inventory`, `notifications`: các domain này gọi lẫn nhau, đưa lên đầu file có thể gây import vòng.
- Các hàm dài về tiền và tồn kho (`create_order`, `receive_transfer`, `parse_import`): đã có test, chia nhỏ thêm rủi ro mà lợi ích ít.

**Lỗi có từ trước, phát hiện khi review, chưa sửa:**
- Báo cáo kho: ngày mặc định lấy theo giờ UTC (`today()` trong `pages/warehouse/shared.tsx`), nên từ 0 đến 7 giờ sáng giờ Thái sẽ ra ngày hôm trước.
- Form vật tư: trình duyệt mới bỏ qua `pattern` của ô mã vì regex không hợp lệ. Máy chủ vẫn kiểm tra mã.
