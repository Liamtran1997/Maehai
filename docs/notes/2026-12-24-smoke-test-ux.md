# Smoke test và review UX

**B1–B9 đã sửa ngày 24/12/2026** (test: `apps/api/tests/test_smoke_fixes.py`). **Đã làm cùng ngày:** U1–U5 và U8 ([spec](../specs/checkout.md)), U11–U16 ([spec](../specs/back-office.md)). **Đã làm 25/12/2026:** U6, U7, U9, U10 ([spec](../specs/checkout.md), mục 7–9), U17, U18 ([spec](../specs/back-office.md), mục 10). Bản được thử: `7c854c3`. Shop chạy bản production, quản trị chạy bản dev, database tạm.

## 1. Kết luận

- **Luồng chính chạy đúng:** đặt hàng, trả tiền, gửi slip, xác nhận, đóng gói; nhập, chuyển, nhận, hoàn hàng. Không mất dữ liệu, không lộ dữ liệu sai chi nhánh.
- **Có 9 lỗi, 4 lỗi mức cao.** Cả 9 đã sửa.
- **UX: khung tốt, vướng ở điện thoại.** Khách khó trả tiền bằng chính điện thoại đang đặt hàng, và nhân viên khó sửa tồn trên điện thoại.

## 2. Lỗi (đã sửa cả 9)

| # | Mức | Lỗi | Cách tái hiện | Hướng sửa |
|---|---|---|---|---|
| B1 | **Cao** | **Logo shop bị 404 trên máy chủ.** `Dockerfile.shop` không chép thư mục `public` | Chạy bản standalone như trong image, mở `/brand/logo.png` | Thêm một dòng `COPY` |
| B2 | **Cao** | **Giá trong giỏ có thể cũ.** Giỏ lưu giá lúc thêm món; tiệm đổi giá hoặc hết khuyến mãi thì trang thanh toán vẫn hiện giá cũ, đơn tính giá mới mà không báo | Giỏ lưu ฿70 × 10: thanh toán hiện ฿700, đơn ra ฿850 | Lấy lại giá khi mở giỏ và thanh toán; có đổi thì báo rõ. Máy chủ từ chối nếu tổng khác số khách đã thấy |
| B3 | **Cao** | **Trang tồn: bấm "ปรับสต็อก" như không có gì xảy ra.** Khung nhập hiện ngoài màn hình và không tự cuộn tới | Điện thoại: khung ở khoảng 3.500 px phía dưới, nút "จัดการ" nằm ngoài mép phải. Máy tính 1280 × 800, món ở cuối danh sách: cũng ngoài màn hình | Mở khung dạng ngăn trượt; trên điện thoại đổi bảng thành thẻ |
| B4 | **Cao** | **Mã giảm giá đã gõ nhưng chưa bấm "ใช้โค้ด" bị bỏ qua âm thầm.** Đơn vẫn tạo, khách trả đủ giá | Gõ mã, bấm đặt hàng luôn | Khi đặt hàng, tự áp mã đang gõ; mã sai thì dừng và báo |
| B5 | Vừa | Đơn **nhận tại tiệm** vẫn có nút "ฝากขนส่งแล้ว" (đã gửi nhà xe) | Mở đơn nhận tại tiệm đang đóng gói | Ẩn theo cách nhận, chặn cả ở API |
| B6 | Vừa | Khách đã gửi slip mà nhãn vẫn là "รอชำระเงิน", dễ tưởng chưa trả và chuyển tiền lần nữa | Gửi slip, xem đầu trang đơn | Nhãn riêng "รอตรวจสลิป" |
| B7 | Vừa | Link LINE về phiếu chuyển, phiếu hoàn mở ra trang tồn, không mở đúng phiếu | Đọc code `notifications/texts.py`: link là `/inventory` | Link thẳng tới phiếu |
| B8 | Vừa | Trang sản phẩm (quản trị): bấm "แก้ไข" món ở cuối danh sách thì rơi vào giữa form | Sửa món cuối danh sách | Cuộn lên đầu khi mở form |
| B9 | Nhẹ | Thêm vào giỏ ở đầu trang món trên điện thoại: câu "đã thêm" nằm dưới màn hình, chỉ thấy số trên giỏ đổi | Bấm thanh dưới khi chưa cuộn | Hiện thông báo ngay trên thanh đó |

## 3. Đã thử và đạt

- Bấm đặt hàng hai lần liên tiếp: chỉ một đơn. Số điện thoại sai, mã sai, thiếu hàng: đều bị chặn.
- Quyền: nhân viên bán hàng không vào được trang nhân viên; quản lý chi nhánh không mở được đơn chi nhánh khác; nhân viên kho không nhận được phiếu chuyển.
- Nhận thiếu hàng tự tạo phiếu hoàn đúng số.
- 21 trang quản trị và 3 trang shop ở bề ngang 375 px: không tràn ngang, ô nhập nào cũng có nhãn, không có chữ thiếu tương phản hay nhỏ hơn 12 px.
- Shop nhẹ: trang chủ khoảng 273 KB (sản phẩm thử chưa có ảnh).

## 4. Cải thiện UX

### 4.1 Khách mua hàng

| # | Vấn đề | Đề xuất | Lợi ích | Cỡ |
|---|---|---|---|---|
| U1 | **Khách đặt bằng điện thoại không tự quét được QR trên màn hình của mình** | Nút "บันทึกรูป QR" kèm 3 bước: lưu ảnh → mở app ngân hàng → chọn ảnh | Rất cao | Nhỏ |
| U2 | 9 cách nhận hàng dàn thẳng, khách cuộn khoảng 1.300 px mới tới ô đầu tiên | Chọn trước "รับที่ร้าน / ฝากขนส่ง / พัสดุ", rồi mới hiện lựa chọn con | Rất cao | Vừa |
| U3 | Lỗi chỉ hiện gần nút đặt hàng, ô sai không được tô | Báo ngay dưới ô sai và đưa con trỏ về đó | Cao | Nhỏ |
| U4 | Tải lại trang thanh toán là mất hết thông tin đã gõ | Nhớ tạm tên, điện thoại, địa chỉ trong phiên | Cao | Nhỏ |
| U5 | Chỉ biết chi nhánh hết hàng sau khi bấm đặt, câu lỗi không nói chi nhánh nào | Ghi "มีของครบ / เหลือ 4" ở từng chi nhánh | Cao | Vừa |
| U6 | Nút "+" trên thẻ món mở trang chi tiết chứ không thêm vào giỏ; giá thẻ là cỡ nhỏ (฿60) nhưng trang mở ra cỡ vừa (฿85) | Món một cỡ thì "+" thêm luôn; món nhiều cỡ ghi "เริ่มต้น ฿60" và nút "เลือก" | Vừa | Nhỏ |
| U7 | Trang "ติดตาม" bắt gõ số đơn, dù máy đã lưu đơn vừa đặt | Hiện các đơn gần đây trên máy này | Vừa | Nhỏ |
| U8 | Đồng hồ ghi 15 phút nhưng hàng giữ 60 phút | Ghi rõ: QR hết hạn tạo lại được, giữ hàng đến mấy giờ | Vừa | Nhỏ |
| U9 | Nút chọn ảnh slip là nút mặc định, hiện "Choose File" và không xem trước ảnh | Nút tiếng Thái, xem trước ảnh | Vừa | Nhỏ |
| U10 | Giỏ hàng không có nút xoá rõ ràng; muốn mua 30 cái phải bấm 30 lần | Nút xoá, cho gõ số lượng | Vừa | Nhỏ |

Khung xin đồng ý đo thống kê vẫn còn chữ `[ระบุ: …]` và chiếm khoảng 130 px đầu mọi trang. Cần câu chữ chính thức trước khi mở bán.

### 4.2 Nhân viên

| # | Vấn đề | Đề xuất | Lợi ích | Cỡ |
|---|---|---|---|---|
| U11 | Chờ báo phí, chờ khách trả và **chờ kiểm slip** đều hiện cùng nhãn "รอชำระเงิน" | Ba nhãn khác nhau; thêm tab "สลิปรอตรวจ" | Rất cao | Nhỏ |
| U12 | Ở trang ภาพรวม, "ต้องจัดการ" của nhân viên chỉ là con số, không bấm được | Mỗi dòng mở đúng danh sách cần làm | Rất cao | Nhỏ |
| U13 | Trang đơn: ảnh slip cao đẩy ô "ดำเนินการ" xuống khoảng 1.190 px | Ảnh slip thu nhỏ, bấm để phóng; bước tiếp theo luôn ở đầu trang | Cao | Nhỏ |
| U14 | Bấm xong không có thông báo thành công; xác nhận tiền là một chạm, không hoàn tác được | Thông báo ngắn ở góc màn hình; hỏi lại khi xác nhận tiền | Cao | Nhỏ |
| U15 | Rời form đang gõ dở không được hỏi, mất hết. Hết phiên thì báo "กรุณาเข้าสู่ระบบ" nhưng không có nút đăng nhập | Hỏi trước khi rời; đăng nhập lại ngay tại chỗ, giữ form | Cao | Vừa |
| U16 | Trang tồn trên điện thoại: hơn 1.000 px giải thích và ô số mới tới bảng | Gập phần giải thích, đưa ô tìm và danh sách lên đầu | Cao | Nhỏ |
| U17 | Danh sách phiếu hiện mã `srinarong → changsanit` | Hiện tên chi nhánh | Vừa | Nhỏ |
| U18 | Nhiều bảng khác trên điện thoại phải cuộn ngang | Dạng thẻ như trang đơn hàng: món, phiếu, nhân viên trước | Vừa | Vừa |

## 5. Thứ tự đề xuất

| Đợt | Nội dung | Vì sao |
|---|---|---|
| **1. Sửa lỗi (đã xong)** | B1–B9 | Sai tiền, mất logo và không sửa được tồn phải xong trước khi mở bán |
| **2. Trả tiền và đặt hàng dễ hơn (đã xong)** | U1–U5, U8 | Chỗ khách dễ bỏ dở nhất |
| **3. Nhân viên làm nhanh hơn (đã xong)** | U11–U16 | Dùng hằng ngày, phần lớn là việc nhỏ |
| **4. Hoàn thiện** | U6, U7, U9, U10, U17, U18 | Tiện hơn, không chặn việc |

## 6. Chưa thử

- Trình duyệt thật trên iPhone, Android và trong ứng dụng LINE. Đây là giả lập kích thước, nên cần thử tay U1 trên máy thật.
- Quét QR bằng ứng dụng ngân hàng, gửi tin LINE thật, lưu ảnh lên S3.
- Mất mạng giữa chừng, nhiều người dùng cùng lúc, danh sách hàng nghìn đơn.
- Bộ test e2e Playwright: máy này chưa có Chromium.
- Lợi ích trong bảng là đánh giá theo kinh nghiệm, chưa đo trên khách thật.
