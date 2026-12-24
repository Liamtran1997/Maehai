# Spec: Chốt ngày và tiền bán tại quầy

Trạng thái: đã duyệt. **Phần B và C đã triển khai** (24/12/2026, [kế hoạch](../plans/2026-12-24-refunds-and-staff-orders.md)); **phần A chưa làm**, chờ chủ tiệm trả lời câu 1 và 2 ở mục 10. Cập nhật: 24/12/2026.

Mục tiêu: mỗi tối, mỗi chi nhánh biết đã bán gì tại quầy, thu bao nhiêu, và **lệch bao nhiêu**. Hàng mất không còn trốn được dưới tên "đã bán".

Nguồn: [báo cáo review](../notes/2026-12-23-review-luong-hang-ban-ton.md) mục 4.2, và mục 9 của [loss-prevention.md](loss-prevention.md) (L6, S2, S5).

Đợt 1 có ba phần, làm và đưa lên riêng được, theo thứ tự:

| Phần | Nội dung |
|---|---|
| **A** | Chốt ngày (`DC-`), "หมดหน้าร้าน" kiểu mới |
| **B** | Ghi nhận đã hoàn tiền cho đơn huỷ sau khi trả |
| **C** | Tạo đơn hộ khách (LINE, điện thoại) |

## 1. Hiện trạng

| Chỗ | Hiện trạng |
|---|---|
| "ปิดยอดหน้าร้าน" | Nhân viên gõ *số đã bán*. Không có tiền, không số phiếu, gửi hai lần thì trừ hai lần, không sửa được |
| "หมดหน้าร้าน" | Đưa tồn về số đang giữ cho đơn và ghi phần còn lại là **đã bán**, dù có thể là mất |
| Tồn trong ngày | Hàng bán quầy chỉ bị trừ khi chốt, nên giữa ngày tồn trên hệ thống **cao hơn thật** |
| Doanh thu | Chỉ có online |
| Đơn huỷ sau khi trả tiền *(trước phần B)* | Dashboard có đếm, nhưng không biết đơn nào đã hoàn tiền |
| Đơn LINE, điện thoại *(trước phần C)* | Không ghi ở đâu |

## 2. Cách tính

```
bán quầy      = tồn hệ thống lúc chốt − số đếm được
tiền phải có  = bán quầy × giá
tiền thu được = (tiền mặt đếm được − tiền lẻ đầu ngày) + tiền đã chi từ ngăn kéo + chuyển khoản + kênh khác
lệch          = tiền thu được − tiền phải có
```

Đơn online đã giao, hàng nhận, chuyển và hỏng đã trừ hoặc cộng vào tồn trước đó, nên không phải tính lại.

**Ví dụ**, món ฿85:

| | |
|---|--:|
| Tồn hệ thống lúc chốt (đầu ngày 40 + nhận 20 − online 5 − hỏng 2) | 53 |
| Đếm được | 18 |
| **Bán quầy** | **35** |
| Tiền phải có (35 × ฿85) | ฿2,975 |
| Tiền mặt ฿2,300 − tiền lẻ ฿500 + đã chi ฿100 + chuyển khoản ฿905 | ฿2,805 |
| **Lệch** | **−฿170** (khoảng 2 cái) |

Kỳ tính là **từ lần chốt trước đến lần chốt này**. Bán thêm sau khi chốt thì hàng và tiền cùng rơi vào ngày sau, nên vẫn khớp.

## 3. Phần A: chốt ngày

### 3.1 Bắt đầu dùng ở một chi nhánh

1. Chủ tiệm hoặc quản lý bấm "เริ่มใช้การปิดยอด" cho từng chi nhánh, nhập **tiền lẻ đầu ngày** cố định của ngăn kéo.
2. Điều kiện: chi nhánh đã có phiếu kiểm kê `CNT-` **cả kho** được ghi trong ngày hôm đó. Không có mốc đúng thì lần chốt đầu sẽ lệch vô nghĩa.
3. Màn hình "ปิดยอดหน้าร้าน" cũ (gõ số đã bán) bỏ hẳn. Dữ liệu cũ giữ nguyên.

### 3.2 Các bước mỗi tối

1. **Kiểm trước khi đếm.** Màn hình liệt kê việc còn treo làm sai số: đơn online đã đưa khách mà chưa bấm giao, phiếu chuyển đã đến mà chưa nhận. Xử lý xong, hoặc xác nhận "chưa giao / chưa đến", rồi mới đếm.
2. **Đếm hàng.** Mọi món đang theo dõi tồn tại chi nhánh, **gồm cả hàng đã gói cho đơn online còn nằm ở tiệm**. Phải điền đủ, hết hàng thì gõ 0. Lưu nháp được.
3. **Món không theo dõi tồn** (làm theo đơn): gõ số đã bán.
4. **Tiền:** tiền mặt đếm được, chuyển khoản/QR, kênh khác (có ghi chú, ví dụ app giao đồ ăn). Tiền đã chi từ ngăn kéo thì ghi từng khoản và lý do.
5. **Gửi.** Màn hình không hiện số hệ thống và tiền phải có.
   - Lệch trong ngưỡng: xong.
   - Vượt ngưỡng: báo "ยอดไม่ตรง กรุณาตรวจนับอีกครั้ง", **không nói lệch bao nhiêu hay lệch chiều nào**. Được sửa **một lần** rồi gửi lại. Hệ thống giữ cả hai lần nhập.
6. Tồn được cập nhật ngay theo số đếm ở lần gửi cuối, không chờ duyệt, để sáng hôm sau online bán đúng. Chỉ **khoản lệch** chờ quản lý kết luận.

### 3.3 Quy tắc

1. Mỗi chi nhánh, mỗi ngày đúng **một** phiếu, số `DC-2569-000001`. Bấm hai lần không trừ hai lần.
2. Ngày của phiếu là hôm nay. Hôm qua chưa chốt thì được chốt bù cho hôm qua trước, nhưng không lùi xa hơn. Nghỉ quên nhiều ngày thì phiếu kế tiếp gộp cả kỳ và ghi rõ "รวม N วัน".
3. Món có biến động (giao đơn, ghi hỏng, nhận hàng) sau khi đếm thì phải đếm lại món đó, như phiếu kiểm kê hiện nay.
4. **Đếm ít hơn số đang giữ cho đơn online:** không gửi được. Màn hình nêu món và các đơn liên quan để đổi chi nhánh hoặc huỷ trước. Cần quản lý thì để sáng hôm sau chốt bù.
5. **Đếm nhiều hơn hệ thống:** ghi tăng với lý do "นับสต็อก", **không** trừ vào tiền phải có, và phiếu phải có người xem dù tiền khớp. Thường do hôm trước đếm thiếu, hoặc nhận hàng chưa ghi phiếu.
6. **Giá** là giá niêm yết lúc chốt. Khuyến mãi online mặc định không áp tại quầy (câu hỏi 2, mục 10). Tiệm tự giảm cho khách thì hiện thành lệch, chọn lý do "ลดราคาให้ลูกค้า".

### 3.4 Kết luận khoản lệch

1. **Ngưỡng: ฿100 mỗi phiếu**, cả thiếu lẫn thừa, đổi bằng `DAY_CLOSE_TOLERANCE_BAHT`. Trong ngưỡng vẫn lưu và cộng vào báo cáo, để lộ kiểu lệch đều mỗi ngày ฿90.
2. Vượt ngưỡng: phiếu ở trạng thái "รอตรวจสอบ", báo LINE cho chủ tiệm và quản lý. Người xem chọn: `ทอนเงินผิด`, `ลดราคาให้ลูกค้า`, `นับผิด`, `ลูกค้าค้างจ่าย`, `ไม่ทราบสาเหตุ`, `อื่นๆ` (phải ghi chú).
3. Người chốt không tự kết luận phiếu của mình, trừ chủ tiệm.
4. Kết luận không xoá con số lệch.

### 3.5 Sửa phiếu

- Chủ tiệm và quản lý sửa được, bắt buộc ghi lý do; số cũ vẫn lưu.
- **Số đếm:** chỉ sửa được phiếu mới nhất, khi món đó chưa có biến động nào sau khi chốt. Sổ kho ghi dòng bù, không sửa dòng cũ. Sau đó thì dùng phiếu kiểm kê.
- **Tiền:** sửa được bất cứ lúc nào, ví dụ khi đối chiếu sao kê thấy thiếu một lần chuyển khoản.

### 3.6 "หมดหน้าร้าน" kiểu mới (L6)

- Bấm nút: **tạm dừng bán online** món đó ở chi nhánh đó. Tồn không đổi, không ghi "đã bán". Đơn đã đặt vẫn giữ hàng.
- Tự mở lại khi chốt ngày mà đếm được lớn hơn 0, hoặc khi chi nhánh nhận thêm hàng. Mở lại bằng tay cũng được.
- Trang tồn hiện nhãn "หยุดขายออนไลน์". Số còn thiếu sẽ lộ ra ở lần chốt.

### 3.7 Kiểm kê ở chi nhánh đã chốt ngày

Giữa ngày, phiếu `CNT-` không phân biệt được hàng đã bán với hàng mất. Nếu vẫn cho tự duyệt, một phiếu −3 cái sẽ làm "tiền phải có" giảm đúng 3 cái. Vì vậy với thành phẩm ở chi nhánh đã chốt ngày:

1. Mọi phiếu `CNT-` có lệch **luôn cần người khác duyệt**, không dùng hạn mức ฿300.
2. Màn hình nhắc: đếm trước giờ mở cửa hoặc ngay sau khi chốt. Người duyệt thấy lần chốt gần nhất là lúc nào, do ai.
3. **"สุ่มนับ":** chủ tiệm hoặc quản lý bấm để tạo phiếu với 5 món ngẫu nhiên, ưu tiên món có giá trị tồn cao, giao cho người **không** chốt hôm trước. Đây là cách bắt lỗi khai khống số còn lại.

Nguyên liệu, vật tư không nằm trong chốt ngày và giữ quy tắc đợt 0.

### 3.8 Nhắc và theo dõi

- Chi nhánh chưa chốt sau **20:30** thì nhắc nhóm LINE của chi nhánh; sau 22:00 báo chủ tiệm. Giờ đặt riêng từng chi nhánh, có thể đánh dấu ngày nghỉ.
- Ô "ต้องจัดการ" thêm: chi nhánh chưa chốt, phiếu chờ kết luận.
- Trang danh sách phiếu chốt: ngày, chi nhánh, bán quầy, tiền thu, lệch, người chốt, kết luận; tổng lệch theo chi nhánh và theo người.
- Dashboard thêm doanh thu tại quầy (= tiền thu được) cạnh online, và tổng. Bảng so sánh ba chi nhánh để đợt 2.

## 4. Phần B: ghi nhận hoàn tiền

1. Đơn huỷ sau khi trả tiền có ô "บันทึกการคืนเงิน": số tiền, ngày, cách trả, mã giao dịch hoặc ghi chú. Hệ thống **chỉ ghi nhận**, không chuyển tiền.
2. Cần quyền `orders.cancel_paid` (chủ tiệm, quản lý). Mỗi khoản nợ hoàn một lần (một đơn có thể có nhiều khoản, xem [payments.md](payments.md), mục 13); ít hơn số đang nợ thì phải ghi lý do; không được nhiều hơn. Ngày hoàn nằm giữa ngày nhận tiền và hôm nay.
3. Dashboard: "ยกเลิกหลังชำระเงิน: N ออเดอร์, ฿X · **รอคืนเงิน M ออเดอร์, ฿Y**", bấm vào ra danh sách. Đơn chưa hoàn vẫn hiện dù đã ngoài kỳ đang xem.
4. Ghi vào lịch sử đơn và nhật ký hoạt động. Khách thấy số tiền và ngày hoàn ở trang đơn, không thấy mã giao dịch và ghi chú.

## 5. Phần C: tạo đơn hộ khách

1. Nút "สร้างออเดอร์แทนลูกค้า" ở trang คำสั่งซื้อ: món, tên, số điện thoại, cách nhận, ngày, mã giảm giá, và kênh `LINE` hoặc `โทรศัพท์`.
2. Dùng **chung** luồng đơn online: cùng cách tính giá, khuyến mãi, giữ hàng, hạn mức online, phí ship. Không có ô sửa giá.
3. Xong thì có nút sao chép link đơn để gửi khách. Khách mở link, tự đồng ý điều khoản, rồi mới thấy QR để trả. Nhân viên không đồng ý thay khách.
4. Giữ hàng **24 giờ** thay vì 60 phút, đổi bằng `STAFF_ORDER_EXPIRY_HOURS`. Hạn tính từ lúc khách **trả được tiền**, tức là sau khi báo phí ship, và áp cho cả đơn online. Cách tính này đã có từ 24/12/2026 cho đơn online.
5. Nhân viên chỉ tạo được đơn do chi nhánh mình xuất hàng, cùng phạm vi với xem đơn (đợt 0). Đơn giao tận nơi cần được gán kho tổng.
6. Đơn lưu kênh và người tạo; danh sách đơn lọc theo kênh. Đơn từ shop mang kênh `ออนไลน์`, kể cả đơn cũ.

## 6. Quyền

Thêm hai quyền: `counter.close` (chốt ngày) và `orders.create` (tạo đơn hộ).

| Việc | Bán hàng | Quản lý chi nhánh | Kho | Quản lý | Chủ tiệm |
|---|---|---|---|---|---|
| Chốt ngày | ✓ | ✓ | — | ✓ | ✓ |
| Thấy số tiền lệch, kết luận, sửa phiếu | — | — | — | ✓, không phải phiếu mình | ✓ |
| "หมดหน้าร้าน" | ✓ | ✓ | ✓ | ✓ | ✓ |
| Tạo đơn hộ khách | ✓ | — | — | ✓ | ✓ |
| Ghi nhận hoàn tiền | — | — | — | ✓ | ✓ |

- "หมดหน้าร้าน" kiểu mới chỉ dừng bán, không đổi tồn, nên mở thêm cho nhân viên bán hàng.
- Nhân viên kho **mất** quyền chốt đang có: người giữ hàng không nên là người đếm tiền. Vì vậy ศรีณรงค์ cần ít nhất một nhân viên bán hàng được gán.
- Quản lý chi nhánh vẫn không thấy tiền đơn online và slip; họ chỉ nhập tiền của quầy mình.
- Mọi việc theo chi nhánh được gán. Ngoài phạm vi: 403 với kho, 404 với đơn, như hiện nay.

## 7. Dữ liệu

| Phần | Thay đổi |
|---|---|
| Phiếu kho | Thêm loại `close`, số `DC-`, dùng lại dòng phiếu và liên kết từ sổ kho |
| Chốt ngày (mới) | Gắn 1–1 với phiếu: chi nhánh + ngày (**duy nhất ở mức database**), các khoản tiền, tiền phải có, lệch, các lần gửi, kết luận, lịch sử sửa |
| Dòng chốt | Số hệ thống, số đếm, bán, **giá lúc chốt** |
| Tồn chi nhánh | Cờ tạm dừng bán online |
| Chi nhánh | Ngày bắt đầu chốt, tiền lẻ đầu ngày, giờ nhắc |
| Đơn hàng | Kênh, người tạo, hạn trả tiền |
| Hoàn tiền (mới) | Gắn 1–1 với thanh toán đã xác nhận |

Sổ kho vẫn ghi `counter_sale` cho hàng bán quầy, giờ có số phiếu đi kèm. API chốt kiểu cũ bỏ.

## 8. Cách làm đã cân nhắc

| Cách | Được | Mất |
|---|---|---|
| **Chốt ngày bằng đếm (đề xuất)** | Không cần thiết bị, không chậm lúc đông khách | Chỉ biết theo ngày; mỗi tối phải đếm đủ món |
| Màn hình bán hàng từng hoá đơn | Biết theo giờ, theo người bán; tồn đúng cả trong ngày | Quên bấm là sai; cần thiết bị. Quyết định sau khi có vài tuần số lệch |
| Nối máy bán hàng có sẵn | Phần quầy đã hoàn chỉnh | Phụ thuộc bên ngoài, đồng bộ món và giá hai nơi |
| Giữ cách gõ số đã bán, thêm ô tiền | Ít việc nhất | Không đếm hàng thì hàng mất vẫn không lộ |

**Vì sao không chờ duyệt rồi mới cập nhật tồn** như phiếu kiểm kê: số đếm là hàng thật đang có. Giữ số cũ qua đêm thì online bán món đã hết. Phần thiếu không bị giấu, vì đã thành tiền lệch.

## 9. Tiêu chí nghiệm thu

1. Ví dụ ở mục 2: bán 35, phải có ฿2,975, thu ฿2,805, lệch −฿170, phiếu chờ kết luận, tồn còn 18.
2. Gửi hai lần cùng lúc cho cùng chi nhánh và ngày: một phiếu, trừ tồn một lần (thử trên Postgres).
3. Lần gửi đầu lệch quá ngưỡng: tồn chưa đổi, câu trả lời của API không có số lệch, chiều lệch hay số hệ thống. Lần hai: ghi, giữ cả hai lần nhập.
4. Lệch ฿90: tự xong, vẫn có trong tổng lệch của người đó.
5. Đếm 20 khi hệ thống ghi 18: sổ ghi `+2` lý do `count`, tiền phải có không giảm, phiếu chờ xem.
6. Đếm 3 khi đang giữ 4 cho đơn: 409, nêu số đơn, không ghi gì.
7. Giao một đơn online sau khi đã đếm món đó: phải đếm lại món đó.
8. Hôm qua chưa chốt: chốt bù được cho hôm qua. Hôm kia: không. Bỏ hai ngày rồi mới chốt: phiếu ghi "รวม 3 วัน".
9. Bấm "หมดหน้าร้าน": khách không đặt được ở chi nhánh đó, tồn không đổi, không có dòng `counter_sale`. Nhận thêm hàng: bán lại được.
10. Chi nhánh đã chốt ngày, `CNT-` lệch 1 cái: chờ duyệt. Chi nhánh chưa bắt đầu: như đợt 0.
11. Quản lý tự chốt rồi tự kết luận: 403. Chủ tiệm: được.
12. Sửa số đếm của phiếu cũ hơn phiếu mới nhất: từ chối. Sửa tiền: được, có số cũ và lý do.
13. Nhân viên kho chốt ngày: 403. Quản lý แจ้งสนิท chốt cho ศรีณรงค์: 403.
14. 20:30 chưa chốt: đúng một tin nhắc. Đã chốt hoặc ngày nghỉ: không có tin.
15. Hoàn ฿170 cho đơn huỷ: ô "รอคืนเงิน" giảm 1; ghi lần hai: 409; ghi ฿200: 422.
16. Đơn tạo hộ cho cùng giỏ hàng ra đúng số tiền như đặt trên shop; sau 60 phút chưa trả vẫn còn, sau 24 giờ thì huỷ và trả hàng. Đơn được báo phí sau 2 giờ vẫn có đủ thời hạn để trả tiền.
17. Dashboard: quầy + online = tổng; đơn đã trả online và nhận tại tiệm không bị tính hai lần.
18. Mọi câu mới có tiếng Thái và tiếng Anh; ma trận quyền và toàn bộ test cũ đạt; màn hình đếm dùng được trên điện thoại 375 px.

## 10. Cần chủ tiệm trả lời

Câu 1 và 2 nên có **trước khi làm** phần A. Các câu sau đã có mặc định.

1. **Mỗi quầy đang ghi bán hàng bằng gì?** Sổ tay, máy tính tiền hay không ghi? Nếu đã có máy bán hàng thì nên nối vào máy đó thay vì chốt bằng đếm.
2. **Khuyến mãi online có áp dụng tại quầy không?** Mặc định: không. Nếu có mà hệ thống không biết, tối nào cũng báo thiếu tiền.
3. Ngoài tiền mặt và chuyển khoản, quầy còn nhận tiền qua đâu: app giao đồ ăn, chương trình nhà nước? Mặc định: gộp vào "kênh khác".
4. Ai chốt ngày ở ศรีณรงค์? Mặc định: nhân viên bán hàng hoặc quản lý, không phải nhân viên kho.
5. Ngưỡng lệch ฿100 mỗi tối có hợp lý không?
6. Mấy giờ đóng cửa, ngày nào nghỉ, ngăn kéo để sẵn bao nhiêu tiền lẻ?
7. Khách LINE hoặc điện thoại có hay trả tiền mặt lúc đến lấy không? Mặc định: chỉ trả qua link.

## 11. Đợt 1 chưa làm được

- **Khai khống số còn lại:** người chốt gõ 18 khi thật ra còn 16 thì tối đó vẫn khớp. Chỉ lộ khi người khác đếm lại, vì vậy có "สุ่มนับ".
- **Đếm chưa thật sự mù:** trang tồn vẫn cho nhân viên thấy số hệ thống, nên người cố ý vẫn tính ra được số phải có.
- **Tồn trong ngày vẫn cao hơn thật** đến lúc chốt. Tránh bán lố online vẫn nhờ hạn mức online và "หมดหน้าร้าน".
- Chuyển khoản do nhân viên tự khai, chưa đối chiếu tự động với sao kê.
- Khách trả tiền mặt cho đơn tạo hộ, bảng so sánh chi nhánh, giá vốn và lãi, đếm xoay vòng tự động.

## 12. Trước khi đưa lên máy chủ

1. Gán ít nhất một người có quyền chốt cho mỗi chi nhánh.
2. Bật theo dõi tồn cho mọi món bán tại quầy, trừ món làm theo đơn.
3. Chạy thử ở **một chi nhánh trong một tuần**, chỉnh ngưỡng, rồi mới bật hai nơi còn lại.

## 13. Tài liệu cập nhật khi làm xong

`inventory.md` (mục 10, 12, 14, 16), `staff-permissions.md`, `loss-prevention.md` (mục 2, 3.1, 9), `web-analytics.md` (chỗ nhắc "ปิดยอดหน้าร้าน"), nhật ký thay đổi, `deploy/README.md`.
