# Nhật ký thay đổi

Mới nhất ở trên. Mỗi dòng: thay đổi gì, kèm link spec hoặc ghi chú nếu có. Cách ghi: [README.md](README.md).
Các mục trước 23/12/2026 được tóm tắt lại từ git, bắt đầu từ 13/10/2026; cũ hơn thì xem `git log`.

## 25/12/2026
- Chống spam: mọi trang và mọi API đều có giới hạn theo địa chỉ, kể cả IPv6; thông báo ghi rõ phải chờ mấy phút ([spec](specs/operations.md), mục 7).
- Đặt đơn: khách gặp lỗi hết hàng hay đổi giá nhiều lần không còn bị chặn cả giờ.
- Vận hành: kết nối tải lên chậm không còn làm nghẽn API; Redis hỏng thì tiệm vẫn bán và có cảnh báo.
- Vận hành: sửa lỗi `deploy/backup.sh` báo hỏng dù bản sao lưu vẫn tốt, trên máy chủ Linux.
- Vận hành: cập nhật máy chủ bằng một lệnh `deploy/deploy.sh`: kiểm tra trước, sao lưu, tự thử sau khi đổi bản, tự quay về khi hỏng ([spec](specs/operations.md), mục 6).
- Vận hành: khách không còn gặp trang lỗi trong lúc đổi bản API và shop; log có giới hạn dung lượng; `/api/health` cho biết phiên bản đang chạy.
- Địa chỉ giao hàng: khách không tìm thấy địa chỉ trong danh sách thì tự nhập được; đơn được đánh dấu để nhân viên kiểm tra trước khi báo phí ([spec](specs/checkout.md), mục 10).
- Vận hành: mỗi tháng tự so danh sách địa chỉ với nguồn, có khác thì báo bằng issue trên GitHub ([spec](specs/operations.md), mục 5).
- Địa chỉ giao hàng: chọn tỉnh, huyện, xã từ danh sách, mã bưu điện tự điền; phải chọn đủ mới đặt được. Áp dụng cho shop và form nhân viên tạo đơn ([spec](specs/checkout.md), mục 10).
- Shop, trang sản phẩm trên máy tính: ảnh món không còn đè lên phần món liên quan khi cuộn.
- Shop: nút "+" bỏ thẳng món một cỡ vào giỏ; món nhiều cỡ ghi "เริ่มต้น" và nút "เลือก" ([spec](specs/checkout.md), mục 8).
- Shop, giỏ hàng: gõ được số lượng, có nút xoá và lấy lại ([spec](specs/checkout.md), mục 8).
- Shop: xem trước ảnh slip khi gửi, báo ngay nếu ảnh quá lớn ([spec](specs/checkout.md), mục 9).
- Quản trị trên điện thoại: các danh sách hiện dạng thẻ, không phải cuộn ngang; phiếu kho ghi tên chi nhánh thay cho mã ([spec](specs/back-office.md), mục 10).
- Đơn hàng: thêm trạng thái "พร้อมรับที่ร้าน" cho đơn khách tự đến lấy; khách nhận tin LINE khi hàng sẵn sàng ([spec](specs/back-office.md), mục 2).
- Quản trị: đơn mới và slip mới tự hiện kèm âm thanh, danh sách đơn tự cập nhật; tắt tiếng ở trang đơn hàng ([spec](specs/back-office.md), mục 4).
- Shop: trang "ติดตาม" hiện các đơn gần đây trên máy, có nút "สั่งซ้ำ" theo giá hôm nay ([spec](specs/checkout.md), mục 7).
- Shop và trang quản trị: cài được lên màn hình chính điện thoại như app; mất mạng thì hiện trang báo rõ ràng ([spec](specs/mobile-app.md)).
- Shop trên điện thoại: thanh mua hàng không còn che cuối trang; footer gọn hơn, bấm gọi được; trang thanh toán bỏ thanh menu dưới; khung xin đồng ý thống kê gọn hơn ([spec](specs/mobile-app.md), mục 4).

## 24/12/2026
- Kho: theo dõi hạn dùng cho món có khai số ngày bán được; nhắc trước 2 ngày, hàng hết hạn không bán online ([spec](specs/inventory.md), mục 13).
- Quản trị: trang "ลูกค้า" với lịch sử mua và tổng chi của từng khách ([spec](specs/back-office.md), mục 9).
- Shop: biên lai để in hoặc lưu PDF, khi tiệm đã điền tên, địa chỉ và mã số thuế ([spec](specs/checkout.md), mục 6).
- Quản trị, ภาพรวม: tải file CSV tiền vào ra cho kế toán ([spec](specs/dashboard.md), mục 11).
- Quản trị, sản phẩm: món mới ẩn và đếm tồn sẵn; trang sửa nhắc còn thiếu ảnh hay hàng trước khi cho lên shop ([spec](specs/product-management.md), mục 8).
- Shop: gửi link sản phẩm qua LINE, Facebook có ảnh, tên và mô tả; thêm sitemap và dữ liệu cho Google ([spec](specs/product-management.md), mục 7).
- Shop: bấm TH/EN khi trang chưa tải xong không còn mất phần lọc hoặc đơn đang xem.
- Nhân viên: đăng nhập hai bước bằng ứng dụng tạo mã, bật ở "บัญชีของฉัน"; không bắt buộc ([spec](specs/staff-permissions.md), mục 10).
- Vận hành: `/django-admin/` không còn ô đăng nhập riêng, vào bằng trang quản trị.
- Vận hành: trang quản trị và LINE báo khi tiến trình gửi LINE, bộ hẹn giờ hoặc sao lưu ngừng chạy; `/api/health/full` cho dịch vụ theo dõi bên ngoài ([spec](specs/operations.md)).
- Quản trị: trang "ข้อความ LINE ที่ส่งไม่สำเร็จ" để gửi lại hoặc xử lý tin không tới được khách ([spec](specs/operations.md)).
- Vận hành: sao lưu được mã hoá và chép ra ngoài máy chủ khi đặt `BACKUP_REMOTE` ([spec](specs/operations.md)).
- Vận hành: xoá dữ liệu cá nhân của khách theo số năm giữ hoặc khi khách yêu cầu. **Mặc định chưa xoá gì** ([spec](specs/operations.md)).
- Đơn hàng: đổi được ngày hẹn của đơn đã đặt khi hàng chưa rời tiệm; khách đã nối LINE nhận tin báo ([spec](specs/back-office.md), mục 7).
- Quản trị: trang "วันหยุดร้าน" để chủ tiệm và quản lý tự chọn ngày nghỉ; khách không đặt được vào ngày đó, và hệ thống nhắc đơn nào đã hẹn. Thay cho biến `NON_WORKING_DATES` ([spec](specs/back-office.md)).
- Vận hành: `/django-admin/` chỉ còn để xem, chỉ chủ tiệm vào được, và đăng nhập sai nhiều lần thì bị khoá ([spec](specs/back-office.md)).
- Vận hành: hướng dẫn khôi phục bổ sung ảnh slip; làm theo bản cũ sẽ mất slip ([deploy/README.md](../deploy/README.md)).
- Quản trị, ภาพรวม: chọn kỳ xem (hôm nay, 7 ngày, tháng này, tự chọn…) và so với kỳ khác; thêm khách mới và khách quay lại, giảm giá, số theo chi nhánh, sản phẩm tăng giảm, kênh bán, cách thanh toán, hàng hỏng. Hôm nay giờ chỉ so với hôm qua đến cùng giờ, nên phần trăm khác trước ([spec](specs/dashboard.md)).
- Nhân viên: ผู้จัดการสาขา xem được doanh thu của chi nhánh mình ([spec](specs/dashboard.md)).
- Vận hành: cập nhật API và trang quản trị cùng lúc; `GET /api/admin/reports/summary` không còn. Không có migration.
- Thanh toán: thêm TrueMoney Wallet, tự xác nhận không cần slip. **Khách chưa thấy** cho tới khi nối cổng thanh toán thật và chủ tiệm bật ở trang "การรับเงิน" ([spec](specs/payments.md), mục 14). Khi cập nhật cần chạy migration, và cập nhật API, shop, quản trị, scheduler cùng lúc.
- Thanh toán: chạy thử trọn luồng bằng ngân hàng và TrueMoney giả với `PAYMENTS_MODE=sandbox`; mọi trang có dải chữ "ทดสอบ" và không tính vào doanh thu. Không bật trên máy chủ đang bán ([spec](specs/payments.md), mục 14).
- Thanh toán: chủ tiệm đổi tài khoản PromptPay ngay trong trang "การรับเงิน"; khách đang mở QR tự nhận QR mới, slip trả vào tài khoản cũ vẫn được kiểm đúng chỗ, và có nút dừng khẩn cấp ([spec](specs/payments.md), đợt 1). **Khi cập nhật cần chạy migration**, và cập nhật API, shop, quản trị cùng lúc. `PROMPTPAY_ID` chỉ còn dùng để tạo tài khoản đầu tiên.
- Thanh toán: một slip hoặc một mã giao dịch không trả được cho hai đơn; ghi được tiền trả thiếu, trả thừa, trả hai lần và trả sau khi huỷ, phần phải hoàn tự vào danh sách chờ hoàn. Slip cũ không còn bị ghi đè; xác nhận tiền có trong nhật ký ([spec](specs/payments.md), mục 13).
- Đơn hàng: không huỷ được đơn khi khách đã gửi slip mà chưa ai kiểm; phải xác nhận hoặc trả slip lại trước. Trước đây huỷ thẳng thì không ai được nhắc hoàn tiền ([spec](specs/back-office.md), mục 3).
- Quản trị, đơn hàng: nhãn và tab riêng "สลิปรอตรวจ"; việc phải làm nằm đầu trang đơn; xác nhận tiền phải bấm hai lần; các dòng "ต้องจัดการ" mở đúng danh sách ([spec](specs/back-office.md)).
- Quản trị: lưu xong có thông báo ở góc màn hình; hỏi lại trước khi rời form dài đang gõ dở; hết phiên thì đăng nhập lại ngay tại chỗ mà không mất form. Trang tồn trên điện thoại gọn hơn ([spec](specs/back-office.md)).
- Shop, trang thanh toán: chọn cách nhận theo hai bước; mỗi chi nhánh ghi đủ hàng hay thiếu món nào; lỗi báo ngay dưới ô sai; tải lại trang không mất thông tin đã gõ ([spec](specs/checkout.md)).
- Shop, trang trả tiền: có nút lưu ảnh QR để trả bằng chính điện thoại đang đặt hàng; ghi rõ giữ hàng đến mấy giờ. Sửa lỗi QR hết hạn rồi tải lại trang thì không tạo lại được, và slip bị từ chối mà trang đang mở vẫn báo đã nhận ([spec](specs/checkout.md)).
- Shop: giá trong giỏ luôn được lấy lại, có đổi thì báo khách; đơn không được tạo nếu tổng tiền hàng khác số khách đã thấy. Mã giảm giá gõ mà chưa bấm áp dụng vẫn được tính, mã sai thì dừng và báo ([ghi chú](notes/2026-12-24-smoke-test-ux.md), B1–B9).
- Shop: hết mất logo trên máy chủ (phải build lại image shop); gửi slip xong hiện "ได้รับสลิปแล้ว รอตรวจ"; trên điện thoại, thanh mua hàng báo đã thêm vào giỏ.
- Quản trị: sửa tồn và nhập CSV mở trong ngăn trượt; trên điện thoại, tồn hiện dạng thẻ. Đơn nhận tại tiệm không còn nút "ฝากขนส่งแล้ว". Form sản phẩm mở từ đầu trang. Link trong tin LINE mở đúng phiếu.
- API: lỗi trả về `code` và `params` kèm `detail` tiếng Anh; bỏ các trường `*_label`; câu Thái và Anh do shop và quản trị tự hiện theo mã ([spec](specs/english.md), mục 4). **Phải cập nhật API, shop và quản trị cùng lúc**, và chạy migration (chuyển lịch sử đơn cũ sang dạng dữ liệu).
- Quản trị: nhật ký hoạt động hiện tên cho mọi hành động (trước đây 15 hành động, như của chiến dịch và kiểm kê, chỉ hiện mã); giờ của khuyến mãi và mã giảm giá luôn theo giờ Thái ([ghi chú](notes/2026-12-24-refactor-dung-chung.md)).
- Đơn hàng: tạo được đơn hộ khách đặt qua LINE hoặc điện thoại, rồi gửi link cho khách trả tiền; giữ hàng 24 giờ ([spec](specs/day-close.md), phần C). Khi cập nhật cần chạy migration.
- Đơn hàng: ghi nhận đã hoàn tiền cho đơn huỷ sau khi trả; dashboard nhắc các đơn còn chờ hoàn ([spec](specs/day-close.md), phần B). Đơn đã huỷ từ trước cũng hiện là chờ hoàn cho đến khi được ghi.
- Đơn hàng: sửa lỗi đơn tự huỷ gần như ngay sau khi báo phí ship hoặc từ chối slip nếu đã đặt quá 60 phút; giờ khách có đủ 60 phút tính từ lúc đó.
- Kho: sửa tồn chỉ qua phiếu kiểm kê (đếm được từng món); ghi hỏng phải chọn lý do; quá ฿300 mỗi chi nhánh mỗi ngày phải có quản lý; không tự duyệt phiếu mình tạo, không tự nhận phiếu mình gửi ([spec](specs/loss-prevention.md)). Khi cập nhật cần chạy migration.
- Kho: giá nhập gõ bằng baht, chỉ chủ tiệm và quản lý thấy; tắt theo dõi tồn và nhập CSV cần quản lý; món đã ẩn mà còn hàng vẫn hiện ở trang tồn.
- Báo cáo: doanh thu không tính đơn đã huỷ, nên số của ngày cũ có thể giảm; thêm dòng "ยกเลิกหลังชำระเงิน".
- Đơn hàng: nhân viên chỉ thấy đơn của chi nhánh được gán. Ai chưa được gán chi nhánh sẽ không thấy đơn nào; trang พนักงาน có cảnh báo.

## 23/12/2026
- Shop: có bản tiếng Anh ở `/en` và nút `TH | EN`; tiếng Thái vẫn là mặc định, link cũ không đổi ([spec](specs/english.md), giai đoạn 1).
- Quản trị: đổi được sang tiếng Anh bằng nút `TH | EN`, mặc định vẫn tiếng Thái; lựa chọn nhớ theo trình duyệt ([spec](specs/english.md), giai đoạn 2).
- Quản trị: sửa chữ tiếng Việt lẫn trong lịch chiến dịch.
- Quản trị: thêm ô tiếng Anh cho sản phẩm, cỡ, danh mục, khuyến mãi và chiến dịch. Khi cập nhật cần chạy migration, rồi `manage.py fill_english` để điền bản dịch nháp.
- Kho: báo cáo mở đúng ngày hôm nay theo giờ Thái (trước đây từ 0 đến 7 giờ sáng ra ngày hôm trước); ô mã vật tư báo mã sai ngay trên trình duyệt ([ghi chú](notes/2026-12-23-review-va-refactor.md)).
- Tài liệu: thêm chỗ lưu kế hoạch, ghi chú và nhật ký này ([ghi chú](notes/2026-12-23-cau-truc-tai-lieu.md)).

## 20/10/2026
- Phát triển: `pnpm api` và `pnpm migrate` đọc `.env` nếu có.

## 19/10/2026
- Shop: hỏi khách đồng ý rồi mới đo hành vi; đơn hàng lưu nguồn truy cập ([spec](specs/web-analytics.md), giai đoạn 1).
- Shop: trang điều khoản và bảo mật có mục lục, đánh dấu chỗ `[ระบุ]` còn thiếu.
- Quản trị: đơn hàng hiện dạng thẻ trên màn hình hẹp, việc cần làm lên đầu; danh sách trống có nút bắt đầu.

## 16/10/2026
- Shop: ảnh sản phẩm có bản nhỏ 400 px và font tự lưu, trang tải nhẹ hơn trên điện thoại.

## 15/10/2026
- Sản phẩm: thêm trường thành phần (ส่วนผสม).
- Shop: chỉnh đầu trang và ảnh lớn cho màn hình 900–1199 px.

## 14/10/2026
- Shop: giao diện mới cho trang chủ, giỏ hàng, thanh toán và theo dõi đơn.
- Shop: link thêm bạn LINE lấy từ `NEXT_PUBLIC_LINE_OA_ID`.
- Kho: nhận hàng chuyển kho trên điện thoại; cài đặt kho chia theo tab ([spec](specs/inventory.md)).

## 13/10/2026
- Chiến dịch theo dịp lễ: đặt lịch giao diện, video, lịch chiến dịch, đếm lượt bấm nút ([spec](specs/campaigns.md)).
- Kho: bảng tồn hiện hàng đang chuyển.
- Quản trị: xem ảnh sản phẩm ngay trong trang, chọn ảnh trước khi lưu sản phẩm.
