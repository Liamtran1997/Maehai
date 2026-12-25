# Spec: Vận hành: biết khi hỏng, sao lưu, giữ dữ liệu khách

Trạng thái: đã làm (24/12/2026). **Còn chờ chủ tiệm:** số năm giữ dữ liệu khách (mục 3) và nơi chứa bản sao lưu ngoài máy chủ (mục 2). Cập nhật: 25/12/2026

Cài đặt và lệnh: [deploy/README.md](../../deploy/README.md).

## 1. Biết khi có thứ ngừng chạy

Trước đây tiến trình gửi LINE hoặc tiến trình huỷ đơn dừng thì không ai biết cho tới khi khách phàn nàn.

- Mỗi thứ chạy ngầm để lại dấu giờ sau khi xong việc (`core/health.py`): tiến trình gửi LINE, bộ hẹn giờ, từng việc của bộ hẹn giờ, và sao lưu.
- Im quá lâu là có vấn đề: 5 phút với hai tiến trình, 3 lần chu kỳ với từng việc, 30 giờ với sao lưu.

| Báo ở đâu | Ai thấy | Khi nào không báo được |
|---|---|---|
| Dải vàng trên trang quản trị | Chủ tiệm, quản lý (`system.health`) | Cả máy chủ tắt |
| Tin LINE cho nhóm nhân viên, một lần mỗi sự cố | Nhóm nhân viên | Chính tiến trình gửi LINE dừng, hoặc máy chủ tắt |
| `GET /api/health/full` trả 503 | Dịch vụ theo dõi bên ngoài | Không có; đây là cách duy nhất biết khi cả máy chủ tắt, nên **cần đăng ký một dịch vụ** |

Địa chỉ kiểm tra là công khai nhưng chỉ nêu mã sự cố, không có chi tiết. Máy phát triển không báo (`WATCH_BACKGROUND`, mặc định chỉ bật khi `DJANGO_DEBUG=0`).

**Tin LINE gửi lỗi** (khách chặn tài khoản, token hết hạn): trang "ข้อความ LINE ที่ส่งไม่สำเร็จ" hiện nội dung, lý do và đơn liên quan. Bấm gửi lại, hoặc báo khách cách khác rồi bấm "จัดการแล้ว".

## 2. Sao lưu

- `deploy/backup.sh` lưu ba file rồi **đọc lại** để chắc chúng dùng được.
- Đặt `BACKUP_REMOTE` thì các file được mã hoá trên máy chủ (gpg, AES-256), chép ra ngoài bằng rclone, và so lại với bản gốc. Bản quá hạn ở nơi chứa cũng bị xoá.
- Một bước hỏng thì cả lần đó **không được tính là đã sao lưu**, nên sau 30 giờ sẽ có cảnh báo.
- `BACKUP_PASSPHRASE` phải được cất ở nơi khác ngoài máy chủ. Mất máy chủ và mất luôn mật khẩu này thì bản sao lưu ngoài vô dụng.

## 3. Giữ và xoá dữ liệu khách (PDPA)

- `CUSTOMER_DATA_KEEP_YEARS`: số năm giữ, tính từ ngày đặt đơn. **Mặc định 0: chưa xoá gì.** Chủ tiệm chốt cùng tư vấn pháp lý và kế toán, rồi ghi đúng số đó vào trang chính sách bảo mật.
- Mỗi ngày một lần, đơn quá hạn mất: tên, số điện thoại, địa chỉ, LINE, ghi chú, ảnh slip, tin LINE đã gửi. **Không lấy lại được**, trừ khi từ bản sao lưu.
- Còn lại: món, số tiền, ngày, cách trả, mã giao dịch. Doanh thu không đổi.
- Không đụng tới đơn chưa giao, đơn còn nợ tiền hoàn, và đơn có slip chưa kiểm.
- Khách yêu cầu xoá: `python manage.py forget_customers --phone 08…` xoá ngay các đơn đã xong của số đó. Thêm `--dry-run` để đếm trước.
- Bản sao lưu cũ vẫn còn dữ liệu cho tới khi hết hạn giữ (mặc định 14 ngày).
- Trong báo cáo, khách đã xoá không còn được tính là khách cũ. Người mua lại sau khi hết hạn được đếm là khách mới.

## 4. CI

Mỗi lần push hoặc mở pull request, GitHub Actions (`.github/workflows/ci.yml`) chạy: test API trên Postgres, kiểm tra migration và file sinh từ API, kiểu TypeScript, build, bộ test trình duyệt, và build ba image Docker.

## 5. Danh sách địa chỉ Thái (25/12/2026)

- Nguồn là kho cộng đồng trên GitHub, không phải của nhà nước, và cập nhật không theo lịch. Vì vậy hệ thống **chỉ báo, không tự cập nhật**: kho này cũng có lúc sai.
- Ngày 1 mỗi tháng, `.github/workflows/areas.yml` tải bản mới nhất và so với `apps/api/data/areas/areas.json` (`check_areas`). Có khác thì mở một issue "Danh sách địa chỉ Thái có thay đổi, cần xem lại", ghi rõ nơi thêm, bỏ, đổi mã bưu điện và đổi tên tiếng Anh. Issue còn mở thì cập nhật vào đó, không mở thêm.
- Chạy ngay khi cần: GitHub → Actions → "Address list" → Run workflow.
- Duyệt xong thì cập nhật theo [README của dữ liệu](../../apps/api/data/areas/README.md).
- **Giới hạn:** với kho public, GitHub tự tắt lịch này khi 60 ngày không có hoạt động nào trong kho. Khi đó phải bật lại ở trang Actions.
- Mỗi năm một lần nên đối chiếu với dữ liệu của Cục Hành chính (DOPA), vì kho cộng đồng có thể bỏ sót.
- Danh sách có cũ thì khách vẫn đặt được, bằng cách tự nhập ([checkout.md](checkout.md), mục 10).
