# Spec: Trang quản trị, cách làm việc chung

Trạng thái: đã làm (U11–U16 của [báo cáo UX](../notes/2026-12-24-smoke-test-ux.md)). Cập nhật: 24/12/2026

Quyền theo vai trò: [staff-permissions.md](staff-permissions.md). Kho: [inventory.md](inventory.md).

## 1. Việc cần làm

- Ô "ต้องจัดการ" ở trang ภาพรวม: mỗi dòng mở đúng danh sách mà nó đếm. Con số và danh sách dùng chung một bộ lọc ở API, nên luôn khớp nhau.
- Ai không có quyền làm việc đó thì không thấy dòng đó.

## 2. Nhãn đơn hàng

Đơn chưa trả tiền có ba nhãn, vì mỗi nhãn là việc của một người khác:

| Nhãn | Ai phải làm |
|---|---|
| รอแจ้งค่าส่ง | Tiệm báo phí ship |
| รอชำระเงิน | Khách trả tiền |
| รอตรวจสลิป | Tiệm kiểm slip |

"รอตรวจสลิป" **không** phải trạng thái đơn: API gửi `slip_to_check`, trạng thái vẫn là `waiting_payment`. Đơn có slip chỉ nằm ở tab "สลิปรอตรวจ", không nằm ở tab "รอชำระเงิน".

## 3. Trang đơn hàng

- Việc phải làm ngay nằm trên cùng, viền xanh: báo phí, kiểm slip, hoặc bước giao hàng tiếp theo. Các ô khác giữ chỗ cũ.
- Đơn có slip chưa kiểm thì **không huỷ được** (`CHECK_SLIP_BEFORE_CANCEL`). Tiền đã vào: xác nhận rồi mới huỷ, đơn vào danh sách chờ hoàn tiền. Tiền chưa vào: trả slip lại rồi huỷ. Lý do: huỷ thẳng thì khoản tiền có thể đã nhận không còn hiện ở đâu.
- Ảnh slip thu nhỏ, bấm để xem lớn.
- Ô kiểm slip ghi tiền phải nằm ở tài khoản nào, cảnh báo slip đã dùng, và nói trước kết quả khi số nhận được khác số cần trả ([payments.md](payments.md), mục 13).
- Xác nhận tiền phải bấm hai lần, vì không hoàn tác được. Chưa có slip thì câu hỏi nói rõ điều đó.

## 4. Thông báo

- Mọi thao tác lưu thành công đều hiện thông báo ngắn ở góc màn hình (`mutationCache` trong `main.tsx`). Muốn câu riêng thì đặt `meta: { done: t("…") }`.
- Dùng `meta: { done: false }` khi trang đã tự hiện kết quả, hoặc khi đang ở trong ngăn trượt.

## 5. Không mất dữ liệu đang gõ

- `useUnsaved(dirty)` hỏi trước khi sang trang khác, bấm lùi, tải lại hoặc đóng thẻ. `confirmLeave()` dùng khi đóng form ngay trong trang hoặc đăng xuất.
- Đang áp dụng cho: tạo đơn, sản phẩm, chiến dịch, khuyến mãi, mã giảm giá, tạo phiếu, nhận phiếu, kiểm kê, chốt ngày. Form ngắn (nhân viên, danh mục, nguồn hàng) chưa có.
- Hết phiên khi đang làm: hộp đăng nhập hiện đè lên trang, form giữ nguyên. Chỉ người đó đăng nhập lại được; người khác thì phải đăng xuất trước. Đăng nhập xong phải bấm lưu lại, hệ thống không tự gửi.

## 6. Trang tồn trên điện thoại

Ô tìm kiếm ở trên cùng. Phần giải thích gập lại, ba ô số nằm một hàng.

## 7. Ngày nghỉ của tiệm (วันหยุดร้าน)

- Chủ tiệm và quản lý thêm ngày nghỉ, từng ngày hoặc một khoảng tối đa 31 ngày, kèm ghi chú (quyền `shop.closed_days`). Chủ nhật luôn nghỉ, không cần thêm.
- Có hiệu lực ngay: khách và nhân viên tạo đơn hộ không chọn được ngày đó; trang đặt hàng ghi trước tiệm nghỉ ngày nào. Áp cho cả ba chi nhánh, cả giao hàng lẫn nhận tại tiệm.
- Đơn đã hẹn vào ngày vừa đóng **không tự đổi**. Danh sách hiện số đơn để gọi cho khách, rồi đổi ngày ở trang đơn.
- **Đổi ngày hẹn:** ở ô "ลูกค้าและการจัดส่ง" của trang đơn, quyền `orders.fulfil`, khi hàng chưa rời tiệm. Chọn được từ hôm nay (giờ chốt 13:00 chỉ áp cho khách), trừ Chủ nhật và ngày nghỉ. Lịch sử đơn ghi ngày cũ và ngày mới, khách cũng thấy. Khách đã nối LINE thì nhận tin; chưa nối thì màn hình nhắc gọi điện trước. Khách không tự đổi được.
- Mỗi lần thêm và xoá đều ghi nhật ký. Không thêm được ngày đã qua.
- Biến `NON_WORKING_DATES` chỉ được đọc một lần, lúc chạy migration `shipping.0005`; sau đó sửa biến không có tác dụng.

## 8. `/django-admin/` chỉ để xem

- Chỉ chủ tiệm vào được, và **không sửa, thêm, xoá được gì**. Trước đây sửa giá hay trạng thái thanh toán ở đó sẽ bỏ qua lịch sử giá, nhật ký và các bước kiểm tra tiền.
- Không có ô đăng nhập riêng: đăng nhập ở trang quản trị trước, nên giới hạn số lần sai và bước hai áp cho cả đây.
- Đổi mật khẩu và quản lý nhân viên làm ở trang quản trị. Muốn xem thêm bảng nào thì đăng ký bằng `LookOnly` (`core/admin_site.py`); test chặn bảng nào sửa được.

## 9. Khách hàng (24/12/2026)

- Trang "ลูกค้า" gộp đơn theo **số điện thoại**; không có tài khoản khách. Chỉ gồm người đã trả ít nhất một đơn không bị huỷ. Tên lấy từ đơn mới nhất.
- Tìm theo tên hoặc số; sắp theo mua gần nhất, chi nhiều nhất, mua nhiều lần nhất. Trang từng khách có tổng chi, món hay mua và các đơn.
- Chỉ chủ tiệm và quản lý (`customers.view`). Địa chỉ trang dùng số đơn, không dùng số điện thoại, để số không nằm trong nhật ký máy chủ.
- Khách đã xoá dữ liệu thì không còn ở đây. Một người dùng hai số được tính là hai khách.
