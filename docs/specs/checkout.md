# Spec: Đặt hàng và trả tiền trên shop

Trạng thái: đã làm (U1–U5, U8 của [báo cáo UX](../notes/2026-12-24-smoke-test-ux.md)). Cập nhật: 25/12/2026

Mã giảm giá: [coupons.md](coupons.md). Tồn và giữ hàng: [inventory.md](inventory.md).

## 1. Chọn cách nhận

- Hỏi hai bước: trước hết "รับที่ร้าน / ฝากขนส่ง / พัสดุถึงบ้าน", rồi mới tới chi nhánh hoặc nhà xe. Nhóm chỉ có một lựa chọn thì không hỏi bước hai.
- Đổi nhóm rồi quay lại thì giữ lựa chọn cũ trong nhóm đó. Lần đầu vào nhóm: chọn sẵn nơi đủ hàng.
- Mỗi chi nhánh ghi "มีของครบ" hoặc món nào thiếu và còn bao nhiêu (`POST /api/shipping/stock`). Với hàng giao, chỉ báo khi không chi nhánh nào đủ cả đơn.
- Đây là gợi ý, không giữ hàng. Khi đặt, API kiểm tra lại; chi nhánh khách chọn bị thiếu thì trả `BRANCH_IS_SHORT` kèm tên chi nhánh. Không tải được tồn thì không hiện gì, vẫn đặt được.

## 2. Báo lỗi

- Nút đặt hàng luôn bấm được. Thiếu hoặc sai thì báo ngay dưới từng ô và đưa con trỏ tới ô sai đầu tiên.
- Lỗi từ API cũng về đúng ô nếu biết là ô nào (`FIELD_OF` trong `apps/shop/src/lib/checkout.ts`). Lỗi khác hiện cạnh nút.

## 3. Nhớ thông tin đang gõ

- Lưu trong `sessionStorage`: chỉ trong thẻ đang mở, mất khi đóng thẻ, xoá khi đặt xong. Lý do: có tên, số điện thoại và địa chỉ, mà điện thoại có thể dùng chung.
- Ô đồng ý điều khoản **không** được nhớ: khách phải tự tích mỗi lần.

## 4. Trả tiền

- Có hai cách khi chủ tiệm bật cả hai: PromptPay (gửi slip) và TrueMoney (không cần slip). Xem [payments.md](payments.md), mục 14.
- QR là ảnh thật, nên giữ tay để lưu được. Nút "บันทึกรูป QR" lưu ảnh có số tiền và số đơn. Trên iPhone, nút mở bảng chia sẻ để lưu vào album; máy khác thì tải xuống.
- Trình duyệt chặn đọc canvas thì hiện QR dạng SVG và ẩn nút lưu, để không bao giờ đưa ra ảnh QR hỏng.
- Trang ghi rõ giờ giữ hàng (`held_until` của API, cùng cách tính với `expire_unpaid_orders`). QR hết hạn, hoặc slip bị từ chối, thì có nút tạo QR mới.
- Qua giờ giữ hàng thì không đưa QR nữa và dặn khách đừng chuyển tiền; ô gửi slip vẫn còn cho người đã chuyển.

## 6. Biên lai (24/12/2026)

- Đơn đã trả và không bị huỷ có trang "ใบเสร็จรับเงิน" để in hoặc lưu PDF. Khách mở từ trang đơn, nhân viên mở từ trang đơn hàng.
- Chỉ hiện khi máy chủ có đủ `SHOP_LEGAL_NAME`, `SHOP_ADDRESS`, `SHOP_TAX_ID`. Thiếu một thứ thì không có biên lai.
- Số biên lai là số đơn. Có ghi rõ **không phải hoá đơn thuế** (ใบกำกับภาษี). Kế toán cần xác nhận mẫu và cách đánh số trước khi dùng.

## 7. Đơn gần đây và đặt lại (25/12/2026)

- Trang "ติดตาม" hiện tối đa 5 đơn gần nhất **đã đặt hoặc đã tra trên máy này**, theo trạng thái hiện tại. Máy chỉ nhớ số đơn và mã của link; tên, số điện thoại và địa chỉ không lưu ở đây. Có nút "ลบออกจากเครื่องนี้" cho máy dùng chung.
- Mở đơn bằng link không làm máy nhớ đơn đó, để máy của nhân viên không giữ đơn của khách.
- "สั่งซ้ำ" có ở danh sách này và ở trang đơn, trừ khi đơn còn chờ trả tiền. Nút bỏ các món vào giỏ theo **giá hôm nay**, không quá số còn bán, và ghi rõ món nào thiếu hoặc không còn bán. Khách vẫn đặt và chọn ngày như bình thường.
- Trang đơn tự cập nhật mỗi 5 giây khi chờ tiền, mỗi phút khi tiệm đang chuẩn bị.

## 8. Danh sách món và giỏ hàng (25/12/2026)

- **Món một cỡ:** nút "+" trên thẻ bỏ thẳng một cái vào giỏ, không mở trang. Nút mờ đi khi giỏ đã có hết số còn bán.
- **Món nhiều cỡ:** thẻ có nút "เลือก" mở trang món. Ghi "เริ่มต้น" chỉ khi các cỡ khác giá. Món hết hàng có nút "ดู".
- Giỏ hàng và trang món: gõ được số lượng, tối đa 99 và không quá số còn bán ở trang món. Số không giảm xuống dưới 1; xoá món bằng nút thùng rác, có "เลิกทำ" để lấy lại.

## 9. Ảnh slip (25/12/2026)

- Chọn ảnh xong thì thấy ngay ảnh đó, đổi được trước khi gửi.
- Ảnh quá 5 MB bị báo ngay trên máy, không phải chờ tải lên. API vẫn kiểm tra lại.

## 10. Địa chỉ giao hàng (25/12/2026)

- Khách **chọn** tỉnh → huyện → xã, không gõ tự do. Mỗi ô gõ để tìm được, bằng tên Thái hoặc tên tiếng Anh. Đổi tỉnh thì huyện, xã và mã bưu điện bị xoá.
- Chọn xã thì **mã bưu điện tự điền**. 86 xã có nhiều mã: khách chọn theo khu vực. Mã tự điền vẫn sửa được, vì khách có thể biết rõ hơn danh sách.
- Giao tận nhà phải đủ cả năm phần. Thiếu thì API trả `ADDRESS_INCOMPLETE`; tỉnh, huyện, xã không khớp nhau thì trả `ADDRESS_UNKNOWN`, trừ khi khách nói rõ là tự nhập (dòng dưới).
- **Không tìm thấy thì tự nhập được** ("ไม่พบที่อยู่ของฉัน พิมพ์เอง"), vì danh sách có thể chậm hơn thay đổi của nhà nước. API ghi `address_unlisted` khi địa chỉ đúng là không có trong danh sách: trang đơn và tin LINE nhắc nhân viên kiểm tra trước khi báo phí. Danh sách không tải được thì khách cũng dùng cách này.
- Đơn luôn lưu **tên tiếng Thái**, kể cả khi khách dùng trang tiếng Anh, vì tên này ghi lên kiện hàng.
- Form nhân viên tạo đơn hộ khách dùng cùng cách chọn (`useAreas`, `<Combobox>` trong `packages/ui`).
- Danh sách nằm trong dự án (`apps/api/data/areas`, có ghi nguồn và cách cập nhật), không gọi dịch vụ ngoài. Trình duyệt tải danh sách tỉnh, rồi chỉ tải tỉnh được chọn, và giữ lại một ngày.
- Mỗi tháng GitHub Actions so danh sách với nguồn và báo chỗ khác ([operations.md](operations.md), mục 5).
- Đơn cũ giữ nguyên địa chỉ đã gõ.
