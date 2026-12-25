# Spec: Dùng trên điện thoại và cài như app (PWA)

Trạng thái: đã làm cho shop và trang quản trị; chưa thử trên iPhone và Android thật. Cập nhật: 25/12/2026

## 1. Mục tiêu

- Khách và nhân viên đưa được web lên màn hình chính, mở ra toàn màn hình như app.
- Không thanh cố định nào che nội dung hoặc nút bấm, kể cả trên máy có thanh vuốt dưới.
- Mất mạng thì thấy trang báo rõ ràng, **không bao giờ thấy giá, tồn hay đơn hàng cũ**.

## 2. Cài lên màn hình chính

| | Shop | Trang quản trị |
|---|---|---|
| Tên dưới icon | แม่ฮาย (tiếng Anh: Mae Hai) | หลังบ้าน |
| Mở vào | Trang chủ, đúng ngôn ngữ lúc cài | `/admin/` |
| Khai báo | `/th/app.webmanifest`, `/en/app.webmanifest` | `/admin/manifest.webmanifest` |

- **iPhone:** mở bằng Safari → nút chia sẻ → "เพิ่มไปยังหน้าจอโฮม". **Android:** Chrome → menu → "เพิ่มลงในหน้าจอหลัก".
- Chỉ cài đủ tính năng khi web chạy HTTPS.
- Shop không tự hiện lời mời cài, để không thêm một khung nữa trước mắt khách.
- Trên iPhone, app đã cài có bộ nhớ riêng: giỏ hàng trong Safari không theo sang.
- Shop và trang quản trị chung tên miền, `/admin/` nằm trong phạm vi của shop. Máy đã cài shop có thể không được Chrome gợi ý cài thêm trang quản trị. Máy của nhân viên nên cài trang quản trị trước. Nếu vướng thì chuyển trang quản trị sang tên miền con.

## 3. Khi mất mạng

- `sw.js` chỉ giữ một trang báo mất mạng (shop thêm logo). Mọi thứ khác luôn lấy từ máy chủ. Có mạng lại thì trang tự tải lại.
- `sw.js` của shop bỏ qua `/admin`, `/api`, `/django-admin`, `/media`, `/static`.
- Không chạy khi phát triển, vì nó ở lại trên `localhost` và ảnh hưởng dự án khác dùng cùng cổng.
- Sửa trang báo mất mạng hoặc logo thì tăng `VERSION` trong `sw.js`.

## 4. Thanh cố định và vùng an toàn

- Trang xin dùng cả màn hình (`viewport-fit=cover`). Phần chừa cho thanh vuốt dưới là `--safe-b`; chiều cao thanh menu và thanh mua hàng là `--tabbar-h`, `--buybar-h` (`packages/ui/src/styles`). Thêm thanh cố định mới thì dùng các biến này.
- Cuối trang luôn cuộn lên khỏi các thanh dưới.
- **Trang thanh toán không có thanh menu dưới**, để không che nút xác nhận đơn. Đầu trang vẫn có logo và giỏ hàng.
- Footer trên điện thoại: hai nhóm link nằm cạnh nhau, mỗi link cao 44 px, số điện thoại bấm gọi được.
- Khung xin đồng ý thống kê được thu gọn; hai nút vẫn to và nổi như nhau. **Câu chữ vẫn chờ tiệm** ([web-analytics.md](web-analytics.md)).

## 5. Chưa làm

- Thông báo đẩy tới điện thoại; khách đang nhận tin qua LINE.
- Xem hoặc đặt hàng khi không có mạng (cố ý không làm, xem mục 1).
