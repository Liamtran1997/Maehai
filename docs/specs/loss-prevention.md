# Spec: Chống thất thoát và số liệu đúng

Trạng thái: **đợt 0 đã triển khai** (24/12/2026, [kế hoạch](../plans/2026-12-24-loss-prevention-phase-0.md)). Cập nhật: 24/12/2026.

Mục tiêu đợt 0: bịt các đường làm hàng biến mất mà không ai duyệt, và sửa doanh thu đang tính sai. Không đổi cách bán hàng hằng ngày.

Nguồn: [báo cáo review](../notes/2026-12-23-review-luong-hang-ban-ton.md), mục 2. Mã `L…`, `S…` trỏ về đó. Đợt 1: [day-close.md](day-close.md). Các đợt sau (bảng điều hành, luồng sản phẩm) sẽ có spec riêng.

## 1. Hiện trạng trước đợt 0

| Chỗ | Hiện trạng |
|---|---|
| `inventory.adjust` (kho, quản lý chi nhánh, quản lý, chủ tiệm) | Sửa tồn trực tiếp, ghi hỏng, nhập CSV, tắt theo dõi tồn đều **không cần duyệt** |
| Phiếu kiểm kê `CNT-` | Tự duyệt khi tổng lệch ≤ 20 **đơn vị mỗi phiếu**, cộng chung cái và ký. Với giá giữa khoảng ฿85, 20 cái là ฿1,700. Phải đếm **mọi** món mới gửi được |
| Doanh thu | Cộng mọi khoản đã xác nhận, kể cả đơn sau đó bị huỷ |
| Đơn hàng | Ai có `orders.view` đều thấy đơn của mọi chi nhánh, trái với `staff-permissions.md` mục 8.3 |
| Giá nhập | Có trên phiếu nhập nhưng nhập bằng **satang**, và mọi người xem được phiếu đều thấy, trái với `inventory.md` mục 18 |

## 2. Hạn mức tự duyệt

Một hạn mức chung thay cho "20 đơn vị mỗi phiếu":

- **฿300 mỗi chi nhánh mỗi ngày** (giờ Thái), đổi được bằng cấu hình `STOCK_SELF_APPROVE_BAHT`.
- Tính theo **giá niêm yết × số lượng thay đổi**, cộng cả thừa lẫn thiếu, không bù trừ. Dùng giá bán vì chưa có đủ giá vốn.
- **Cộng dồn** mọi lần ghi hỏng và kiểm kê trong ngày của chi nhánh mà không có ai duyệt. Chia nhỏ phiếu hay đổi người đều không lách được.
- Không tính vào hạn mức: ghi hỏng do người có `inventory.approve` làm, và phiếu kiểm kê đã được người khác duyệt.
- **Phiếu kiểm kê tự duyệt thì luôn tính**, kể cả của quản lý và chủ tiệm. Nếu không, quản lý chia nhỏ phiếu là khỏi cần ai duyệt.
- **Nguyên liệu, vật tư** chưa có giá đáng tin: giữ ngưỡng 20 đơn vị, nhưng cũng cộng dồn theo ngày và tách khỏi thành phẩm.

Ví dụ, món ฿85 trong cùng một ngày: kiểm kê lệch −2 (฿170) tự duyệt; ghi hỏng 1 (฿85, dồn ฿255) được; ghi hỏng thêm 1 (dồn ฿340) phải có người duyệt.

## 3. Quy tắc mới

### 3.1 Sửa tồn chỉ qua phiếu kiểm kê (L1, L3)

1. Bỏ "นับสต็อกจริง" khỏi ô "ปรับจำนวน" (thành phẩm) và "ตัดของเสีย / เบิกใช้ / นับ" (nguyên liệu). API từ chối lý do `count` ở hai chỗ này.
2. **Kiểm kê từng phần:** tạo phiếu `CNT-` cho một hoặc vài món đã chọn, bên cạnh kiểu đếm cả kho. Trang tồn có nút "นับรายการนี้".
3. Gửi phiếu: trong hạn mức thì ghi ngay; vượt thì chờ duyệt như hiện nay.
4. **Không tự duyệt phiếu mình tạo**, trừ chủ tiệm. Quản lý tạo phiếu vượt hạn mức thì chủ tiệm hoặc quản lý khác duyệt.
5. Người đếm được báo "vượt hạn mức, chờ duyệt", nhưng không được cho biết số hệ thống đang ghi (giữ nguyên tắc đếm mù).

### 3.2 Ghi hỏng (L2)

1. Bắt buộc chọn lý do: `หมดอายุ`, `แตก/เสียหาย`, `ชิม/ตัวอย่าง`, `ใช้ในร้าน`, `อื่นๆ`. Chọn `อื่นๆ` thì phải ghi chú.
2. Trong hạn mức: ghi ngay. Vượt: từ chối (403), thông báo nêu rõ cần chủ tiệm hoặc quản lý ghi hộ. Họ làm được từ điện thoại, cùng màn hình. Lần ghi hỏng vượt hạn mức nào cũng vào nhật ký hoạt động.
3. "เบิกใช้" nguyên liệu: bắt buộc ghi dùng vào việc gì. Không áp hạn mức, vì nấu hàng dùng nhiều là bình thường.

### 3.3 Theo dõi tồn (L4)

1. **Tắt** theo dõi: cần `inventory.approve`, và món đó phải hết sạch ở mọi chi nhánh: tồn 0, không giữ cho đơn, không có hàng đang chuyển. Còn hàng thì báo còn ở đâu, bao nhiêu.
2. **Bật**: như hiện nay.
3. Cả hai đều ghi nhật ký hoạt động. Cùng quy tắc cho cột `tracking` khi nhập CSV.

### 3.4 Nhập CSV (L8)

1. Cần `inventory.approve`.
2. Cột `on_hand` chỉ dùng cho **tồn đầu kỳ**: món đã có lịch sử ở chi nhánh đó mà số khác hiện tại thì dòng đó báo lỗi, chỉ sang phiếu kiểm kê. Hạn mức online và ngưỡng sắp hết vẫn sửa hàng loạt được.

### 3.5 Gửi và nhận phải là hai người (L5)

1. Người tạo phiếu chuyển không xác nhận nhận phiếu đó. Người tạo phiếu hoàn không nhận phiếu hoàn đó.
2. Ngoại lệ duy nhất: **chủ tiệm**, vẫn phải ghi lý do.
3. Mọi lần xác nhận thay ghi vào nhật ký hoạt động (hiện chỉ nằm trên phiếu).

### 3.6 Món đã ẩn mà còn hàng (L7)

1. Vẫn hiện ở trang tồn (nhãn "ซ่อนอยู่") và phiếu kiểm kê đến khi hết sạch ở mọi nơi.
2. Vẫn ghi hỏng và hoàn về kho tổng được. Không gửi mới xuống chi nhánh.

### 3.7 Doanh thu (S1)

1. Doanh thu, số đơn, trung bình đơn, biểu đồ ngày, món bán chạy và doanh thu theo cách nhận **không tính đơn đang ở trạng thái huỷ**.
2. Đơn huỷ sau khi trả tiền bị bỏ khỏi **ngày đã trả tiền**, nên số của ngày cũ có thể giảm. Đây là chủ ý.
3. Dashboard thêm dòng **"ยกเลิกหลังชำระเงิน: N ออเดอร์, ฿X"** để đối chiếu với sao kê ngân hàng và nhớ hoàn tiền. Việc ghi nhận đã hoàn tiền để đợt 1.

### 3.8 Xem đơn theo chi nhánh (S4)

1. Chủ tiệm, quản lý: mọi đơn. Vai trò khác: chỉ đơn do **chi nhánh được gán** xuất hàng. Đơn giao tận nơi xuất từ kho tổng, nên người báo phí ship phải được gán ศรีณรงค์.
2. Áp cho danh sách, chi tiết, báo phí, đổi trạng thái, đổi chi nhánh, xem slip, xác nhận và từ chối thanh toán. Ngoài phạm vi thì trả 404, không để lộ đơn có tồn tại.
3. Các số "việc cần làm" và huy hiệu trên menu đếm theo cùng phạm vi, gồm cả sắp hết hàng và phiếu chờ nhận.

### 3.9 Giá nhập (S6)

1. Ô đơn giá nhập bằng **บาท** (nhận 2 số lẻ), không còn satang. Hiện thành tiền từng dòng để dễ thấy gõ nhầm.
2. Vẫn không bắt buộc (quyết định D14), nhưng để trống thì nhắc "ยังไม่มีราคาทุน".
3. Chỉ người có `inventory.receive` (chủ tiệm, quản lý) thấy giá nhập, cả trên màn hình lẫn trong API.

## 4. Ai làm được gì sau đợt 0

| Việc | Kho, quản lý chi nhánh | Quản lý | Chủ tiệm |
|---|---|---|---|
| Kiểm kê, ghi hỏng trong hạn mức | ✓ | ✓ | ✓ |
| Kiểm kê vượt hạn mức | Tạo, chờ duyệt | Tạo; duyệt phiếu **người khác** | ✓ |
| Ghi hỏng vượt hạn mức | — | ✓ | ✓ |
| Tắt theo dõi tồn, nhập CSV | — | ✓ | ✓ |
| Nhận phiếu do mình gửi | — | — | ✓, có lý do |

Không thêm quyền mới; dùng `inventory.approve` đã có.

## 5. Dữ liệu

- Sổ kho thành phẩm và nguyên liệu thêm: lý do hỏng, giá trị lúc ghi (chỉ thành phẩm), và cờ "tự duyệt". Dòng cũ để trống, không tính lại.
- Phép tính hạn mức và ghi sổ nằm trong cùng một giao dịch, khoá theo chi nhánh, để hai người bấm cùng lúc không cùng lọt.
- Không đổi phiếu, đơn hàng hay thanh toán.

## 6. Trước khi đưa lên máy chủ

1. **Rà chi nhánh của từng nhân viên.** Người chưa được gán chi nhánh sẽ không còn thấy đơn nào. Thêm lệnh liệt kê những người này, và nhãn cảnh báo ở trang พนักงาน.
2. Hoàn tất nhập tồn đầu kỳ bằng CSV trước, hoặc để quản lý làm.
3. Báo trước cho nhân viên: ghi hỏng nhiều phải gọi quản lý.

## 7. Cách làm đã cân nhắc

| Cách | Đánh đổi |
|---|---|
| **Hạn mức tiền cộng dồn theo ngày, dùng quyền có sẵn (đề xuất)** | Ít việc, chặn được chia nhỏ. Ghi hỏng nhiều phải có quản lý bấm hộ |
| Hàng đợi duyệt chung cho mọi việc | Tiện hơn cho nhân viên, nhưng cần màn hình và luồng mới. Để đợt 2, cùng bảng điều hành |
| Chỉ cảnh báo, không chặn | Không cản việc, nhưng mất rồi mới biết |

## 8. Tiêu chí nghiệm thu

1. Nhân viên kho đặt tồn 505 → 5 ở ô điều chỉnh: bị từ chối. Làm qua phiếu kiểm kê: chờ duyệt, tồn chưa đổi.
2. Ba phiếu kiểm kê, mỗi phiếu −2 món ฿85, cùng ngày: phiếu 1 tự duyệt (฿170); phiếu 2 chờ duyệt (dồn ฿340). Sang ngày mới, hạn mức tính lại từ 0.
3. Hai người khác nhau ở cùng chi nhánh dùng chung hạn mức; chi nhánh khác không bị ảnh hưởng.
4. Ghi hỏng không lý do: 422. Ghi hỏng 400 cái bởi nhân viên kho: 403. Quản lý ghi: được, có dòng nhật ký.
5. Hai yêu cầu cùng lúc, mỗi cái ฿200: chỉ một cái qua.
6. Quản lý tạo phiếu kiểm kê vượt hạn mức rồi tự duyệt: 403. Chủ tiệm tự duyệt: được.
7. Tắt theo dõi khi còn 5 cái: từ chối, nêu nơi còn hàng. Khi đã hết: được, có dòng nhật ký.
8. CSV đổi `on_hand` của món đã có lịch sử: báo lỗi dòng đó, không ghi gì.
9. Quản lý tự gửi, tự nhận: 403. Chủ tiệm: phải có lý do, có dòng nhật ký.
10. Ẩn món còn 5 cái: vẫn thấy ở trang tồn, phiếu kiểm kê, và hoàn về kho tổng được.
11. Đơn ฿170 đã trả rồi huỷ: doanh thu giảm ฿170, món bán chạy giảm theo, dòng "ยกเลิกหลังชำระเงิน" ghi 1 đơn, ฿170.
12. Quản lý แจ้งสนิท: không thấy đơn ศรีณรงค์ trong danh sách; mở bằng số đơn hoặc link slip trả 404; số việc cần làm chỉ của แจ้งสนิท.
13. Nhân viên kho mở phiếu nhập: API không trả giá nhập.
14. Nhập giá "60" thì lưu 6,000 satang; hiện thành tiền đúng.
15. Mọi câu mới có tiếng Thái và tiếng Anh; test ma trận quyền và toàn bộ test cũ đạt.

## 9. Đợt 0 chưa bịt được

- **"หมดหน้าร้าน" và "ปิดยอดหน้าร้าน"** vẫn trừ tồn dưới tên "bán quầy" mà không có tiền đối chiếu (L6, S2). Đây là đường thất thoát lớn nhất còn lại, và là lý do nên làm đợt 1 ngay sau.
- Quản lý vẫn ghi hỏng nhiều một mình được; chỉ có nhật ký để chủ tiệm xem lại. Duyệt chéo cần hàng đợi duyệt ở đợt 2.
- Nguyên liệu lấy dưới tên "เบิกใช้" chỉ có ghi chú, chưa đối chiếu với số làm ra.
- Hàng mất dọc đường vẫn chỉ ghi nhận và báo LINE khi nhận phiếu chuyển, chưa thành việc phải xử lý.
- Sửa phiếu nhập gõ nhầm (S7).
- Lịch sử dùng mã giảm giá vẫn hiện số điện thoại khách của mọi chi nhánh.

## 10. Cần chủ tiệm trả lời

Đã có mặc định, nên không chặn việc triển khai:

1. Hạn mức **฿300 mỗi chi nhánh mỗi ngày** có hợp với lượng hàng hỏng bình thường không? Với món giá ฿85 thì chỉ khoảng 3 cái. Đặt thấp quá thì quản lý bị gọi liên tục.
2. Nhân viên bán hàng có cần thấy đơn của mọi chi nhánh không? Mặc định: chỉ chi nhánh được gán.
3. Có bắt buộc nhập giá vốn với hàng **mua ngoài** không? Mặc định: chỉ nhắc.

## 11. Tài liệu đã cập nhật

`inventory.md` (mục 12, 14, 18), `staff-permissions.md` (mục 6, 8.3), nhật ký thay đổi, `deploy/README.md` (mục 6 ở trên).
