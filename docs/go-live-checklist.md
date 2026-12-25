# Checklist trước khi đưa lên thật

Cập nhật: 12/10/2026. Phần kỹ thuật đã làm xong trên máy phát triển; các mục dưới đây cần tiệm hoặc máy chủ.

## Đã làm (trên máy phát triển)

- [x] Dữ liệu sản phẩm từ maehai.com: 28 sản phẩm, 33 ảnh gốc, đúng tên và màu dây thun. Món mới để **ẩn** với giá tạm.
- [x] Trang chính sách bảo mật và điều khoản (bản nháp, có ô [ระบุ]).
- [x] Khách phải đồng ý điều khoản trước khi đặt hàng; sự đồng ý được ghi lại trên đơn.
- [x] Phân quyền nhân viên, nhật ký hoạt động, đổi mật khẩu tạm bắt buộc.
- [x] Thư viện ảnh nhiều tấm, lưu local hoặc S3 theo cấu hình.
- [x] Kiểm thử trên trình duyệt: 20 test (shop, luồng đặt hàng đầy đủ, quyền nhân viên), chạy trên cả điện thoại và máy tính.
- [x] Backend: 275 test trên SQLite, 276 trên Postgres.

## Tiệm cần cung cấp

- [ ] **Giá thật** cho từng cỡ của 28 sản phẩm (hiện là giá tạm ฿100 cho món mới và giá mẫu cho 22 món cũ). Sau đó bật hiển thị từng món.
- [ ] **Mô tả, số อย., cách bảo quản, trọng lượng** cho từng sản phẩm.
- [ ] **Đếm kho thực tế** rồi nhập vào hệ thống bằng file CSV (trang สต็อก, nút "นำเข้าสต็อกจากไฟล์ CSV"): tải file mẫu, điền `tracking` (`stock` hoặc `none`) và `on_hand` cho từng món ở từng chi nhánh, rồi nhập. Hệ thống kiểm tra trước, chưa ghi gì cho tới khi bấm xác nhận.
- [ ] **Chốt cách chia hàng giữa online và bán tại quầy** (spec kho, Q1): đặt "โควตาออนไลน์ต่อวัน" cho từng món ở từng chi nhánh (cột `online_quota` trong file CSV hoặc nút "โควตา / จุดเตือน"). Để trống thì online bán được tới khi hết tồn. Nhân viên bấm "หมดหน้าร้าน" khi quầy bán hết.
- [ ] **Chốt thời gian giữ hàng cho đơn chưa thanh toán**: mặc định 60 phút (`ORDER_UNPAID_EXPIRY_MINUTES`), job kiểm tra mỗi 5 phút. Đơn đã gửi slip không bị hủy.
- [ ] **Tài khoản PromptPay** nhận tiền (nên dùng mã số thuế): thêm ở trang quản trị "การรับเงิน", điền ngân hàng và tên tài khoản, chuyển thử ฿1. Và tiệm có đăng ký VAT hay không.
- [ ] **TrueMoney** (nếu dùng): hợp đồng với cổng thanh toán, khoá test và khoá thật, rồi bật ở trang "การรับเงิน". `PAYMENTS_MODE` trên máy chủ phải là `live`. Bổ sung TrueMoney vào trang điều khoản và chính sách bảo mật.
- [ ] **Biên lai**: tên, địa chỉ, mã số thuế (`SHOP_LEGAL_NAME`, `SHOP_ADDRESS`, `SHOP_TAX_ID`); kế toán xem mẫu trước.
- [ ] **Hạn dùng**: số ngày bán được của từng món, khai ở trang sản phẩm.
- [ ] **Google**: thêm site vào Search Console, gửi `/sitemap.xml`.
- [ ] **Ngày nghỉ** không giao hàng: thêm ở trang quản trị "วันหยุดร้าน".
- [ ] **Điền các chỗ [ระบุ]** trong trang chính sách, rồi nhờ tư vấn pháp lý kiểm tra (PDPA, thời hạn lưu dữ liệu, hoàn tiền, điều khoản vận chuyển).
- [ ] Ảnh sản phẩm mới chụp nếu ảnh trên site cũ không đủ đẹp.

## Cần máy chủ thật

- [ ] Tên miền, HTTPS, bản ghi DNS.
- [ ] Cài bằng `deploy/deploy.sh`, và thử một lần cập nhật ([deploy/README.md](../deploy/README.md)).
- [ ] Bộ khóa riêng cho máy chủ (`deploy/.env`), không dùng khóa của máy phát triển.
- [ ] Migration trên Postgres của máy chủ, sao lưu trước.
- [ ] Lịch sao lưu hằng ngày và thử khôi phục đủ ba file, gồm cả ảnh slip ([deploy/README.md](../deploy/README.md)).
- [ ] Chép bản sao lưu ra ngoài máy chủ (`BACKUP_REMOTE`), và cất `BACKUP_PASSPHRASE` ở nơi khác.
- [ ] Dịch vụ theo dõi bên ngoài trỏ tới `/api/health/full`.
- [ ] Chốt số năm giữ dữ liệu khách (`CUSTOMER_DATA_KEEP_YEARS`), cùng số trên trang chính sách.
- [ ] Tiến trình gửi LINE (`worker`) và hủy đơn quá hạn (`scheduler`) đang chạy.

## Cần LINE và lưu trữ

- [ ] LINE Official Account `@maehai`: token, secret, webhook, ID nhóm nhân viên.
- [ ] Nếu dùng S3: bucket, quyền IAM, và thử upload ảnh thật (chưa kiểm chứng).

## Trước khi mở cho khách

- [ ] Đổi mật khẩu Postgres dùng khi phát triển (đã dùng trong chat) và xóa mọi tài khoản thử.
- [ ] Tạo chủ tiệm thật bằng `createsuperuser`, tạo nhân viên qua trang "พนักงานและสิทธิ์".
- [ ] Kiểm tra trên điện thoại thật ít nhất một lần. Gồm cả cài lên màn hình chính trên iPhone và Android, xem thanh dưới có che nút nào không ([mobile-app.md](specs/mobile-app.md)).
- [ ] Chạy một đơn thật từ đầu đến cuối với số tiền nhỏ.
