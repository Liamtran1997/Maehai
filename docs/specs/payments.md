# Spec: Thanh toán PromptPay và TrueMoney Wallet

Trạng thái: đã duyệt phương án C. **Đợt 1 và 2 đã làm** (24/12/2026; chi tiết đã chốt ở mục 13 và 14); **đợt 3 và 4 chưa làm**, đợt 3 cần khoá của cổng thanh toán. Cập nhật: 24/12/2026

Liên quan: [checkout.md](checkout.md) (trang trả tiền), [back-office.md](back-office.md) (kiểm slip), [day-close.md](day-close.md) phần B (hoàn tiền).

## 1. Tóm tắt

- **Đổi tài khoản nhận tiền:** không thể thu hồi một QR PromptPay đã phát ra. Mã QR không có hạn dùng và không có số đơn; "hết hạn 15 phút" chỉ là quy tắc của trang mình. Khách đã lưu ảnh QR vẫn chuyển được vào tài khoản cũ. Vì vậy phải làm hai việc: ngừng đưa QR cũ ngay khi đổi, **và** vẫn theo dõi tài khoản cũ một thời gian để không khoản tiền nào bị lạc.
- **PromptPay:** giữ cách nhận thẳng vào tài khoản tiệm (không mất phí), làm lại phần quản lý tài khoản và kiểm slip.
- **TrueMoney:** đi qua cổng thanh toán, hệ thống tự biết đã trả. Không dùng ví cá nhân kèm slip.
- **Chưa có thông tin hai dịch vụ:** chạy được toàn bộ luồng bằng bộ giả lập, gồm cả các tình huống lỗi. Có khoá thật thì thay phần kết nối, không sửa luồng.

## 2. Code trước đợt 1 hở ở đâu

Đã chạy thử từng tình huống trên bản `b40198d`. **Đợt 1 đã sửa cả 8**; test: `apps/api/tests/test_receiving_accounts.py`.

| # | Mức | Tình huống | Kết quả |
|---|---|---|---|
| P1 | **Cao** | Đổi số PromptPay khi khách đang mở QR | Khách vẫn nhận QR **số cũ** cho tới khi hết 15 phút |
| P2 | **Cao** | Khách trả vào số cũ, QR hết hạn, tiệm đổi số, rồi khách gửi slip | Slip bị gắn vào lần thanh toán mới mang **số mới**. Nhân viên tìm tiền sai tài khoản |
| P3 | **Cao** | Gửi cùng một ảnh slip cho hai đơn | Cả hai đơn đều xác nhận được |
| P4 | **Cao** | Cấu hình sai số, ví dụ `12345` | Vẫn tạo ra QR, không báo lỗi |
| P5 | **Cao** | Đơn đã huỷ nhưng khách vừa chuyển tiền | Khách không gửi slip được, hệ thống không ghi nhận có tiền phải hoàn |
| P6 | Vừa | Khách gửi slip lần hai | Slip đầu bị thay, không còn dấu vết trên đơn |
| P7 | Vừa | Gửi file chữ đổi tên thành ảnh | Được nhận làm slip |
| P8 | Vừa | Xem lại một khoản đã xác nhận | Không ghi tiền vào tài khoản nào; xác nhận tiền không có trong nhật ký hoạt động |

Ngoài ra, số PromptPay nằm trong file `.env`: muốn đổi phải vào máy chủ và khởi động lại, không ai biết ai đã đổi. Biến `SLIP_VERIFY_PROVIDER` có trong file mẫu nhưng code không dùng.

## 3. Những điều đã tìm hiểu

### 3.1 PromptPay

- Loại QR đang dùng (Tag 29) chỉ chứa số nhận tiền và số tiền: **không có mã tham chiếu, không có hạn dùng** [1]. Loại QR hoá đơn (Tag 30) có mã tham chiếu nhưng cần đăng ký với ngân hàng [1].
- QR chỉ chứa *số PromptPay*, không chứa tên ngân hàng. Suy ra có hai kiểu "đổi ngân hàng":

| Kiểu | Ví dụ | QR cũ |
|---|---|---|
| Giữ số, chuyển liên kết sang ngân hàng khác | Mã số thuế chuyển từ SCB sang KBank | Vẫn đúng, tiền vào tài khoản mới. **Cách an toàn nhất** |
| Đổi sang số khác | Từ số điện thoại sang mã số thuế | Vẫn trả tiền vào tài khoản cũ |

- **Rủi ro của số điện thoại:** nếu tiệm bỏ số và người khác đăng ký lại số đó với PromptPay, QR cũ có thể trả tiền cho người lạ. Mã số thuế không đổi chủ, nên dùng mã số thuế nếu tiệm có.

### 3.2 TrueMoney

| Cách | Tự xác nhận | Phí | Hoàn tiền | Nhận xét |
|---|---|---|---|---|
| **Cổng thanh toán, mở app TrueMoney** (ví dụ Omise `truemoney_jumpapp`) | Có | 2,65% + VAT [2] | Qua cổng, trong 30 ngày [3] | **Đề xuất.** Khách không phải nhập số điện thoại. Trên máy tính thì hiện QR. Mỗi lần ฿20 đến ฿50.000 [3] |
| Cổng thanh toán, nhập số điện thoại và OTP (`truemoney`) | Có | 2,65% + VAT [2] | Trong 30 ngày [4] | Nhiều bước hơn. ฿20 đến ฿100.000 [4] |
| Chuyển vào ví cá nhân, gửi slip | Không | Chưa rõ | Tự chuyển lại | **Không nên.** Slip chỉ hiện số điện thoại người nhận bị che, không có tên [5] |
| Ký thẳng với TrueMoney | Có | Theo hợp đồng | Theo hợp đồng | Cần TrueMoney duyệt [6]; hợp khi doanh số lớn |

- Phải gửi yêu cầu và chấp nhận điều khoản mới được bật TrueMoney ở Omise [3]. Tài liệu không nói mất bao lâu.
- Với đơn ฿500, phí TrueMoney khoảng ฿14,18. Rút tiền từ Omise về ngân hàng: ฿20 mỗi lần, tới ฿2 triệu [2].
- Bảng phí của TrueMoney có mục chuyển bằng QR tới tài khoản ngân hàng [7]. Vì vậy khách dùng TrueMoney có thể đã trả được bằng QR PromptPay của tiệm. Cần thử trên điện thoại thật.

### 3.3 Cổng thanh toán hoạt động thế nào

- Cổng gọi về máy chủ của mình khi khách trả xong (webhook), có chữ ký để chống giả mạo. Cổng **không bảo đảm** gọi lại nếu lần đầu thất bại [8]. Vì vậy mình phải tự hỏi lại trạng thái định kỳ.
- Tài liệu khuyên lấy lại trạng thái giao dịch từ cổng sau khi nhận webhook [3]. Không bao giờ coi việc khách quay lại trang là bằng chứng đã trả.
- PromptPay qua Omise: 1,65% + VAT [2], ฿20 đến ฿150.000, **không** hoàn tiền qua cổng được [9].

### 3.4 Kiểm slip tự động

- EasySlip trả về mã giao dịch, số tiền, thời gian, ngân hàng và tài khoản nhận (có thể bị che một phần), và cờ báo slip đã dùng [10]. Đủ để phát hiện tiền vào tài khoản cũ và slip dùng lại.
- Slip vừa chuyển từ Bangkok Bank có thể phải chờ tới 5 phút mới kiểm được [10]. Vì vậy "chưa tìm thấy" không có nghĩa là slip giả.
- Chưa thấy tài liệu nói có môi trường thử.

## 4. Các phương án

| | A. Tài khoản riêng + slip | B. Tất cả qua cổng | **C. Kết hợp (đề xuất)** |
|---|---|---|---|
| PromptPay | Vào thẳng tiệm, ฿0 | 1,65% + VAT | Vào thẳng tiệm, ฿0 |
| TrueMoney | Ví cá nhân + slip | Tự xác nhận | Tự xác nhận qua cổng |
| Nhân viên kiểm slip | Mọi đơn | Không | Chỉ đơn PromptPay |
| Đổi ngân hàng | Phải xử lý QR cũ | Đổi ở cổng, QR cũ không ảnh hưởng | Phải xử lý QR cũ |
| Phụ thuộc bên ngoài | Không | Cổng hỏng là ngừng bán | Còn PromptPay nếu cổng hỏng |

Chọn C vì phần lớn đơn không mất phí, vẫn có TrueMoney đúng nghĩa. Các phần nối qua cùng một khuôn, nên sau này muốn chuyển PromptPay sang cổng thì không phải làm lại.

## 5. Đổi tài khoản nhận tiền

### 5.1 Các bước

1. **Thêm tài khoản:** loại số (mã số thuế, CCCD, số điện thoại), ngân hàng, tên chủ tài khoản. Hệ thống kiểm số chữ số và số kiểm tra, sai thì không lưu.
2. **Chuyển thử ฿1:** quét QR thử, đối chiếu tên hiện trong app ngân hàng, bấm "ชื่อถูกต้อง". Chưa thử thì không bật được.
3. **Bật:** nhập lại mật khẩu, chọn lý do. Hệ thống làm cùng một lúc:
   - Đóng mọi QR chưa trả của tài khoản cũ. Trang khách tự đổi sang QR mới và báo "QR เดิมใช้ไม่ได้แล้ว". Trang đang mở tự cập nhật trong khoảng 5 giây.
   - Giữ nguyên các slip đã gửi, vẫn gắn với tài khoản cũ.
   - Ghi nhật ký, báo LINE cho nhóm nhân viên, hiện thông báo ở trang quản trị 24 giờ.
4. **Tài khoản cũ sang "กำลังเลิกใช้":** không đưa QR mới, nhưng vẫn nhận slip trong 7 ngày. Màn hình nhắc **chưa đóng tài khoản ở ngân hàng**.
5. **Đóng:** khi hết 7 ngày và không còn slip chờ.

Có nút **dừng khẩn cấp** khi tài khoản bị khoá hoặc bị lộ: ngừng ngay mà không cần có tài khoản mới, tạm ẩn PromptPay. Khách có nối LINE và đang giữ QR thì được nhắn đừng chuyển.

### 5.2 Tiền vào tài khoản cũ

| Khách làm gì | Hệ thống xử lý |
|---|---|
| Trả trước khi đổi, gửi slip sau | Slip gắn đúng lần thanh toán và tài khoản khách đã thấy. Xác nhận bình thường |
| Lưu ảnh QR cũ, trả sau khi đổi | Tiền vẫn là của tiệm. Nhân viên thấy nhãn đỏ "เข้าบัญชีเก่า · SCB xxx1234", kiểm đúng tài khoản rồi xác nhận |
| Trả vào tài khoản đã đóng | Dự kiến ngân hàng từ chối, khách mở lại trang để lấy QR mới. Cần hỏi ngân hàng để chắc |
| Trả vào tài khoản bị khoá hoặc bị lộ | Không xác nhận tự động, chuyển cho chủ tiệm xử lý |

**Phần không ngăn được:** khách dùng ảnh QR cũ mà không mở lại trang. Để giảm, ảnh QR lưu về ghi thêm hạn dùng và tên chủ tài khoản.

### 5.3 Chống đổi trộm

Ai đổi được tài khoản là lấy được toàn bộ tiền bán hàng, nên đây là quyền nhạy cảm nhất hệ thống.

- Quyền mới `payments.accounts`, chỉ chủ tiệm có.
- Nhập lại mật khẩu mỗi lần bật; sai 5 lần trong 15 phút thì khoá thao tác. Tối đa 3 lần đổi trong 24 giờ; dừng khẩn cấp không bị giới hạn.
- Số của tài khoản đã dùng không sửa được, chỉ thêm mới. Người không phải chủ tiệm chỉ thấy 4 số cuối.

## 6. Các tình huống khác phải xử lý

| Tình huống | Cách xử lý |
|---|---|
| Slip dùng lại | Mã giao dịch là duy nhất trong toàn hệ thống. Chưa có mã thì so dấu vân tay của file, trùng thì cảnh báo |
| Trả hai lần (cả PromptPay và TrueMoney) | Mỗi lúc chỉ mở một cách trả. Nếu cả hai vẫn vào, khoản sau thành "จ่ายซ้ำ" và vào danh sách chờ hoàn |
| Tiền tới sau khi đơn đã huỷ | Vẫn ghi nhận tiền, đơn giữ trạng thái huỷ, tự vào danh sách chờ hoàn |
| Trả thiếu | Không xác nhận. Nhân viên ghi số thực nhận, rồi hoàn hoặc chờ khách bù |
| Trả thừa | Xác nhận đơn, phần thừa vào danh sách chờ hoàn |
| Tổng tiền đổi khi đang trả | Đóng lần cũ, tạo lần mới. Tiền theo số cũ xử lý như trả thiếu hoặc thừa |
| Webhook tới hai lần | Mỗi sự kiện chỉ xử lý một lần |
| Webhook mất hoặc chậm | Tự hỏi cổng mỗi phút với giao dịch đang chờ; hỏi thêm khi khách quay lại trang |
| Webhook giả | Kiểm chữ ký, rồi hỏi lại cổng số tiền và trạng thái |
| Khách bỏ giữa chừng ở TrueMoney | Cho chọn lại cách trả. App TrueMoney chờ khoảng 3 phút [3] |
| Cổng thanh toán hỏng | Ẩn TrueMoney, vẫn trả được bằng PromptPay |
| Nhân viên huỷ đơn khi TrueMoney đang chờ | Hỏi cổng trước. Đã trả thì đơn thành đã trả tiền, muốn huỷ phải theo luồng hoàn |

**Giới hạn số lần gọi**

| Việc | Đề xuất |
|---|---|
| Tạo QR hoặc giao dịch mới | 20 lần/giờ mỗi đơn (như hiện nay). Lấy lại QR còn hạn không tính |
| Gửi slip | 10 lần/giờ mỗi đơn, 30 lần/giờ mỗi địa chỉ mạng (như hiện nay) |
| Hỏi trạng thái TrueMoney từ trang khách | Tối đa 1 lần mỗi 5 giây tới cổng cho mỗi giao dịch, các lần khác dùng kết quả gần nhất |
| Webhook | Không chặn theo số lần (sợ chặn nhầm cổng); chữ ký sai thì bỏ ngay |

## 7. Chạy giả lập khi chưa có thông tin

Có, và nên làm vì nó thử được cả những lỗi khó tạo ở dịch vụ thật.

- `PAYMENTS_MODE=sandbox` dùng bộ giả lập, `live` dùng dịch vụ thật.
- **PromptPay giả:** QR dẫn tới một trang "ngân hàng giả" của mình, **không phải mã PromptPay thật**, nên không ai chuyển nhầm tiền thật. Trang có các nút: trả đúng, trả thiếu, trả thừa, trả vào tài khoản cũ, dùng lại slip. Trang tự tạo ảnh slip giả để gửi lại.
- **TrueMoney giả:** trang giống bước mở app, có các nút: đồng ý, từ chối, không đủ tiền, bỏ ngang, webhook chậm, webhook gửi hai lần, webhook mất, chữ ký sai.
- **Không lẫn với tiền thật:**
  - Mọi trang ở chế độ thử có dải chữ "ทดสอบ".
  - Mỗi khoản được đánh dấu thử và không tính vào doanh thu.
  - Máy chủ không khởi động nếu bật giả lập cùng với khoá thật.
- Bộ test chạy trên giả lập, sau này chạy lại y hệt với chế độ thử của cổng. Omise cho đánh dấu giao dịch thử là thành công hoặc thất bại [3][9].

## 8. Thay đổi dữ liệu và màn hình

**Dữ liệu**

| Bảng | Thêm |
|---|---|
| `ReceivingAccount` (mới) | Loại số, số, ngân hàng, tên chủ, trạng thái, ai bật, lúc nào, lý do |
| `Payment` | Cách trả, tài khoản nhận, mã giao dịch (duy nhất), mã ở cổng, số tiền thực nhận, phí, cờ thử |
| `PaymentSlip` (mới) | Mỗi lần gửi slip là một dòng, không ghi đè |
| `ProviderEvent` (mới) | Mọi webhook nhận được, để tra khi có tranh chấp |

Cần migration. Số PromptPay trong `.env` được chép thành tài khoản đầu tiên; đơn cũ giữ nguyên.

**Khách:** chọn PromptPay hoặc TrueMoney ở trang đơn; đổi cách trả được khi chưa trả. **Nhân viên:** ô kiểm slip ghi rõ tiền phải nằm ở tài khoản nào. **Chủ tiệm:** trang "การรับเงิน" để quản lý tài khoản, bật tắt từng cách trả.

Trang điều khoản và chính sách bảo mật phải thêm TrueMoney và cổng thanh toán; cần tư vấn pháp lý duyệt.

## 9. Chia đợt

| Đợt | Nội dung | Cỡ | Cần thông tin thật |
|---|---|---|---|
| **1 (đã làm)** | Quản lý tài khoản PromptPay, đổi an toàn, slip gắn đúng tài khoản, chống slip trùng, trả thiếu, thừa, muộn (sửa P1–P8) | Lớn | Không |
| **2 (đã làm)** | Khuôn chung cho các cách trả, TrueMoney, bộ giả lập | Lớn | Không |
| **3** | Nối cổng thật, chạy thử với khoá test rồi khoá thật | Vừa | Có |
| 4 (tuỳ chọn) | Kiểm slip tự động, đối soát theo ngày và theo tài khoản | Vừa | Có |

## 10. Tiêu chí đạt

1. Đổi tài khoản khi 3 khách đang mở QR: cả ba thấy QR mới trong 10 giây; API không còn trả QR cũ.
2. Slip của khoản trả trước khi đổi luôn hiện đúng tài khoản cũ.
3. Một mã giao dịch không xác nhận được cho hai đơn, kể cả khi hai nhân viên bấm cùng lúc (thử trên Postgres).
4. Không có số sai định dạng nào tạo ra QR.
5. Webhook gửi hai lần, tới sai thứ tự hoặc bị mất: đơn vẫn chỉ được trả một lần và cuối cùng đúng trạng thái.
6. Tiền tới sau khi huỷ và tiền trả hai lần luôn nằm trong danh sách chờ hoàn.
7. Người không phải chủ tiệm gọi thẳng API đổi tài khoản thì bị từ chối 403.
8. Chế độ thử không tạo được QR trả tiền thật và không cộng vào doanh thu.

## 11. Cần chủ tiệm trả lời

| # | Câu hỏi | Đề xuất |
|---|---|---|
| 1 | Đồng ý phương án C? | Có |
| 2 | Phí TrueMoney khoảng 2,84% (đã gồm VAT) ai chịu? | Tiệm chịu, không cộng thêm cho khách |
| 3 | Tiệm có mã số thuế đăng ký PromptPay được không? | Dùng mã số thuế thay số điện thoại |
| 4 | Ai được đổi tài khoản? | Chỉ chủ tiệm, nhập lại mật khẩu, báo LINE |
| 5 | Theo dõi tài khoản cũ bao lâu? | 7 ngày |

Đợt 1 và 2 làm được ngay theo cột đề xuất. Câu 2 và 3 chỉ cần trước đợt 3.

## 12. Chưa kiểm chứng được

- Tài liệu của SCB không mở được, nên chưa biết ngân hàng có báo tiền vào theo thời gian thực cho loại tài khoản của tiệm hay không.
- Thủ tục chuyển PromptPay sang ngân hàng khác: có nguồn nói phải huỷ ở ngân hàng cũ trước. Trong lúc chờ, QR có thể không nhận được tiền. Hỏi ngân hàng trước khi chuyển.
- Cấu trúc QR lấy từ tài liệu của một thư viện cộng đồng, không phải bản gốc của ngân hàng trung ương Thái Lan.
- Phí và hạn mức lấy từ trang công khai ngày 24/12/2026, phải xác nhận lại khi ký.

## 13. Chi tiết đã chốt khi làm đợt 1

**Trạng thái một lần thanh toán.** Ngoài các trạng thái cũ có thêm:

| Trạng thái | Nghĩa | Tiền phải hoàn |
|---|---|---|
| `short` | Đã nhận nhưng thiếu. Đơn vẫn chờ, khách thấy QR cho phần còn thiếu, thời gian giữ hàng tính lại | Chỉ khi đơn bị huỷ: toàn bộ số đã nhận |
| `surplus` | Tiền tới khi đơn đã huỷ hoặc đã trả rồi | Toàn bộ |
| `confirmed` | Đủ tiền | Phần trả thừa; toàn bộ nếu đơn bị huỷ sau đó |

- Số phải hoàn tính ở **một chỗ**: `awaiting_refund()` trong `payments/services.py`. Danh sách đơn, tổng quan và trang đơn đều dùng nó. Doanh thu chỉ tính giá đơn, không tính phần thừa.
- Mỗi lần ghi hoàn tiền khép lại đúng khoản đang nợ lúc đó (`owed_satang`), nên một đơn có thể hoàn nhiều lần: hoàn phần thừa, rồi huỷ thì chỉ còn nợ phần còn lại.
- Khách bù tiền: nhân viên nhập **tổng đã nhận**, không nhập riêng phần bù.

**Slip.** Slip gửi kèm mã lần thanh toán khách đã trả (`payment_id`). Khi tiệm đã đổi tài khoản, khách phải chọn "QR ปัจจุบัน" hay "QR เดิม". Mã giao dịch chỉ so chữ và số, bỏ khoảng trắng và gạch.

- Mã giao dịch do nhân viên gõ từ slip và **không bắt buộc**. Không gõ thì chỉ chặn được đúng file ảnh cũ; ảnh chụp lại màn hình của slip cũ sẽ không bị phát hiện. Đọc mã tự động từ QR trên slip cần thêm một thư viện, để ở đợt 4.

**Tài khoản.**

- Cùng một số ở ngân hàng khác là một tài khoản mới, để biết tiền trước ngày chuyển nằm ở ngân hàng nào.
- Tài khoản đang thay thế có thể bật lại. Tài khoản đã đóng hoặc đã dừng khẩn cấp thì không.
- Bước thử: hệ thống không tự biết ฿1 đã vào hay chưa, chủ tiệm tự xác nhận.
- `PROMPTPAY_ID` trong `.env` chỉ dùng **một lần**, khi migration tạo tài khoản đầu tiên. Sai định dạng thì không tạo. Sau đó đổi trong trang "การรับเงิน".
- Tiền vào tài khoản đã dừng khẩn cấp: chỉ chủ tiệm xác nhận được.
- Khách đã trả đủ rồi trả thêm lần nữa bằng **cùng** một QR: khách không tự gửi slip được, phải nhắn tiệm.

## 14. Chi tiết đã chốt khi làm đợt 2

**Ai quyết định đã trả hay chưa.** Với TrueMoney chỉ có câu trả lời của cổng khi mình hỏi trực tiếp. Webhook, khách quay lại trang và việc chạy mỗi phút (`sync_payments`) đều chỉ là lý do để hỏi; cả ba đi qua `sync()` trong `payments/online.py`. Nhân viên không xác nhận tay được, chỉ bấm được "ถามผลจาก TrueMoney".

- Không hỏi được cổng nghĩa là **chưa biết**, không phải chưa trả. Đơn giữ nguyên, lần sau hỏi lại.
- Mỗi giao dịch hỏi tối đa 1 lần mỗi 5 giây. Giao dịch dưới 2 giờ được hỏi mỗi phút, cũ hơn thì mỗi 30 phút, quá 8 ngày thì thôi.
- Trước khi huỷ đơn (nhân viên hoặc tự động) và trước khi đổi sang PromptPay, hệ thống hỏi cổng trước.
- Cổng không trả lời lúc bắt đầu: ẩn TrueMoney 1 phút, khách vẫn trả được bằng PromptPay.

**Khách.** Chỉ xem mục TrueMoney thì QR PromptPay vẫn còn hiệu lực. Bấm nút mở TrueMoney mới đóng QR. Đơn ngoài khoảng ฿20 đến ฿50.000 không có TrueMoney.

**Chủ tiệm.** Trang "การรับเงิน" bật tắt từng cách trả. TrueMoney mặc định tắt. Tắt rồi thì khách đang trả dở vẫn trả xong được.

**Hoàn tiền TrueMoney:** làm trên trang của cổng, rồi ghi lại trong hệ thống với cách "คืนผ่าน TrueMoney". Hoàn tự động chưa làm.

**Giả lập**

| Biến | Nghĩa |
|---|---|
| `PAYMENTS_MODE` | `live` (mặc định) hoặc `sandbox` |
| `PUBLIC_API_URL` | Địa chỉ API mà trình duyệt mở được; trang giả lập dùng. Trống thì lấy `PUBLIC_MEDIA_ORIGIN` |
| `SANDBOX_GATEWAY_DOWN=1` | Giả làm TrueMoney không trả lời |
| `TRUEMONEY_GATEWAY`, `TRUEMONEY_SECRET_KEY` | Đợt 3. Đặt khoá thật cùng `sandbox` thì máy chủ không khởi động |

- Trang ngân hàng giả sửa được số tiền để thử trả thiếu hoặc thừa, tạo slip để tải về hoặc gửi luôn. Muốn thử "trả vào tài khoản cũ": mở trang ngân hàng, đổi tài khoản ở trang quản trị, rồi mới bấm gửi.
- Trang TrueMoney giả chọn kết quả và cách tin báo tới: bình thường, hai lần, chậm một phút, không bao giờ tới, bị giả mạo. "Chậm một phút" cần `scheduler` đang chạy.
- "รายการเงินเข้า" (link ở trang การรับเงิน) thay cho app ngân hàng của tiệm.
- Khoản thử không vào doanh thu, báo cáo khuyến mãi, mã giảm giá hay chiến dịch. Về `live` thì slip và khoản chờ hoàn của lúc thử không còn hiện.
- **Đơn thử vẫn giữ và trừ tồn thật**, và vẫn gửi LINE nếu đã cấu hình. Vì vậy chạy giả lập trên máy hoặc database riêng, không chạy trên máy chủ đang bán.

**Nối cổng thật (đợt 3):** viết một lớp theo `payments/gateways/base.py` rồi đặt vào `TRUEMONEY_GATEWAY`. Lớp đó phải qua bộ test `TestGatewayContract`. Chữ ký webhook đã theo cách của Omise. Địa chỉ webhook: `/api/payments/webhooks/truemoney`.

## Nguồn

1. [Cấu trúc Thai QR](https://thai-qr-payment.js.org/reference/spec/) (cộng đồng)
2. [Bảng phí Omise Thái Lan](https://www.omise.co/en/pricing/thailand)
3. [Omise: mở app TrueMoney](https://docs.omise.co/truemoney-jumpapp)
4. [Omise: TrueMoney Wallet](https://docs.omise.co/truemoney-wallet)
5. [EasySlip: slip TrueMoney](https://document.easyslip.com/en/v2/verify/truewallet/image)
6. [TrueMoney: cửa hàng online](https://www.truemoney.com/online-merchant-walk-in/) (trang cũ, đọc qua kết quả tìm kiếm)
7. [Bảng phí TrueMoney](https://www.truemoney.com/en/rates/) (đọc qua kết quả tìm kiếm)
8. [Omise: webhook](https://docs.omise.co/api-webhooks)
9. [Omise: PromptPay](https://docs.omise.co/promptpay)
10. [EasySlip: slip ngân hàng](https://document.easyslip.com/en/v2/verify/bank/)
