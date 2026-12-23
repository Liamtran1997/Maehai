# Spec: Bản tiếng Anh cho shop và trang quản trị

Trạng thái: **đã làm xong cả hai giai đoạn** (23/12/2026); còn các mục chờ chủ tiệm xác nhận (mục 9). Cập nhật: 23/12/2026.

Mục tiêu: khách và nhân viên không đọc được tiếng Thái vẫn dùng được hệ thống. **Tiếng Thái luôn là mặc định**; ai không chọn tiếng Anh thì không thấy gì thay đổi, trừ nút đổi ngôn ngữ.

## 1. Hiện trạng

| Chỗ | Hiện trạng |
|---|---|
| Shop | Khoảng 290 dòng có chữ Thái, 26 file, viết thẳng trong code |
| Quản trị | Khoảng 760 dòng, 41 file, viết thẳng trong code |
| API | Thông báo lỗi, tên trạng thái và nhãn đều là tiếng Thái |
| Sản phẩm | Có ô "tên tiếng Anh" nhưng shop chưa dùng. Database local: 0/28 sản phẩm đã điền |
| Mô tả, cỡ, danh mục, cách nhận hàng, chi nhánh, chiến dịch | Chưa có chỗ nhập tiếng Anh |

## 2. Shop

- **Địa chỉ:** tiếng Thái giữ nguyên mọi link (`/products`); tiếng Anh thêm `/en` (`/en/products`). Link cũ, link LINE và kết quả tìm kiếm không hỏng.
- **Đổi ngôn ngữ:** nút `TH | EN` ở đầu trang, giữ đúng trang đang xem và giỏ hàng. Đang ở `/en` thì mọi link bên trong vẫn là tiếng Anh.
- **Không tự chuyển theo ngôn ngữ trình duyệt.** Nhiều máy ở Thái cài tiếng Anh, tự chuyển sẽ trái với yêu cầu mặc định tiếng Thái.
- **Ngày và tiền:** tiếng Thái như cũ (`12 ต.ค. 2569`); tiếng Anh dùng năm dương lịch (`12 Oct 2026`). Tiền vẫn là baht.
- **Tìm kiếm:** tìm được cả tên tiếng Thái và tiếng Anh, ở cả hai bản.
- **Máy tìm kiếm:** `lang`, tiêu đề, mô tả và thẻ `hreflang` đúng theo từng bản.

## 3. Nội dung do cửa hàng nhập

Thêm ô tiếng Anh, không bắt buộc:

| Đối tượng | Ô tiếng Anh |
|---|---|
| Sản phẩm | tên (đã có), mô tả ngắn, mô tả, thành phần, cách bảo quản |
| Cỡ sản phẩm, danh mục, chi nhánh | tên |
| Cách nhận hàng | tên, mô tả |
| Khuyến mãi | tên |
| Chiến dịch | tiêu đề, phụ đề, nút, thanh thông báo, tên nhóm sản phẩm |

- **Ô nào trống thì shop hiện tiếng Thái**, không để trống và không ẩn sản phẩm.
- Bản dịch nháp nằm ở `apps/api/data/english.json`. Lệnh `manage.py fill_english` **chỉ điền ô đang trống**, và chỉ khi chữ Thái vẫn đúng là câu đã dịch. Chủ tiệm xem lại trong trang quản trị, nhất là thành phần (liên quan dị ứng).
- Chi nhánh và cách nhận hàng chưa có màn hình sửa tên trong quản trị (kể cả tiếng Thái), nên tiếng Anh cũng chỉ điền bằng lệnh trên.

## 4. API

- Shop và trang quản trị gửi header `X-Language: en` khi cần tiếng Anh. Không có header thì trả tiếng Thái. Không dựa vào `Accept-Language`, cùng lý do như mục 2.
- Lỗi và nhãn trả về theo ngôn ngữ này. Câu chưa dịch thì trả tiếng Thái.
- Đơn hàng vẫn lưu tên sản phẩm tiếng Thái để cửa hàng soạn hàng. Trang theo dõi đơn bản tiếng Anh hiện tên tiếng Anh nếu có.

## 5. Trang quản trị

- Nút `TH | EN` ở thanh trên và ở màn hình đăng nhập; nhớ theo trình duyệt, mặc định tiếng Thái. Không đổi địa chỉ.
- Dịch toàn bộ menu, form, bảng, thông báo và lỗi.
- Tên sản phẩm, ghi chú và nội dung nhân viên gõ giữ nguyên như đã nhập.
- Phiếu kho in ra giữ tiếng Thái.
- Đổi ngôn ngữ sẽ tải lại trang, nên lưu form đang nhập trước khi đổi.
- Thêm chữ mới: viết `t("chữ Thái")` rồi thêm vào `apps/admin/src/i18n/en.ts` (thiếu thì không build được). Câu lỗi mới của API thêm vào `apps/api/maehai/core/translations.py` (thiếu thì test báo lỗi).

## 6. Giữ tiếng Thái

- **Điều khoản và chính sách bảo mật:** bản tiếng Anh cần pháp lý duyệt. Trước đó `/en/terms` và `/en/privacy` hiện khung và ghi chú tiếng Anh, nội dung vẫn là tiếng Thái có hiệu lực. Ở bước thanh toán, khách bản tiếng Anh được báo rõ điều này trước khi đồng ý.
- **Tin nhắn LINE** cho khách và nhân viên.
- **Nhật ký thao tác đã lưu** và lý do nhân viên gõ.

## 7. Cách làm đã cân nhắc

| Cách | Đánh đổi |
|---|---|
| **`/en` + từ điển trong code (đề xuất)** | Link chia sẻ được, máy tìm kiếm đọc được, không thêm thư viện. Thiếu một câu dịch thì TypeScript báo lỗi ngay. Phải chuyển các trang shop vào thư mục theo ngôn ngữ |
| Lưu lựa chọn bằng cookie, không đổi địa chỉ | Ít sửa hơn, nhưng gửi link cho người khác sẽ ra sai ngôn ngữ và Google chỉ thấy tiếng Thái |
| Dịch tự động bằng widget | Nhanh nhất, nhưng dễ dịch sai tên món và gửi nội dung trang cho bên thứ ba |

## 8. Giai đoạn

| Giai đoạn | Nội dung | Kiểm tra |
|---|---|---|
| **1. Shop** | Mục 2, 3, 4 (phần khách thấy) và ô nhập tiếng Anh trong quản trị; bản dịch nháp | Test API: mặc định Thái, có header thì Anh, ô trống thì lùi về Thái. Trình duyệt: đặt đơn trọn luồng ở cả hai bản, trên điện thoại và máy tính |
| **2. Quản trị** | Mục 5 và lỗi API phía nhân viên | Đi qua mọi trang ở tiếng Anh, không còn chữ Thái ngoài nội dung cửa hàng nhập; tiếng Thái không đổi |

Mỗi giai đoạn dùng được độc lập và push riêng.

## 9. Cần chủ tiệm xác nhận

1. Tên cửa hàng bằng tiếng Anh. Đề xuất: **Mae Hai Moo Yo**.
2. Bản dịch nháp của sản phẩm, nhất là thành phần. Riêng **แหนมหมูใบมะยม**: tên Thái là lá chùm ruột (star gooseberry) nên dịch theo đó, nhưng slug lại ghi `makrut-leaf` (lá chanh Thái). Cần chủ tiệm xác nhận là lá nào.
3. Bản tiếng Anh của điều khoản và chính sách, qua pháp lý.

4. Câu xin đồng ý đo thống kê (ô `[ระบุ]`) cần cả bản tiếng Anh.

Các mục này không chặn việc triển khai.

## 10. Không làm

Ngôn ngữ thứ ba, đổi tiền tệ, tin nhắn LINE tiếng Anh, tự động dịch nội dung mới.
