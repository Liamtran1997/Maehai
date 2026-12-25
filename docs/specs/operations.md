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

Mỗi lần push hoặc mở pull request, GitHub Actions (`.github/workflows/ci.yml`) chạy bốn việc song song:

| Job | Kiểm tra gì |
|---|---|
| `api` | Test API trên Postgres, migration có đủ, lint |
| `web` | File sinh từ API, kiểu TypeScript, build shop và trang quản trị |
| `browser` | Bộ test trình duyệt (`e2e/`) |
| `deploy` | Build ba image, **cài bản trước rồi cập nhật lên bản mới bằng `deploy/deploy.sh`**, trong lúc có khách truy cập; rồi cố ý cho một lần cập nhật hỏng để xem có tự quay về không (`deploy/rehearse.sh`) |

- Bộ test trình duyệt dùng cổng riêng (8010, 3010, 5183), nên chạy được trên máy cá nhân cùng lúc với `pnpm dev`. Nên chạy trước khi push thay đổi giao diện: cả 5 lần CI đỏ ngày 24–25/12/2026 đều ở bộ này, vì chưa ai chạy nó trước khi push.
- Test dùng thuật toán mật khẩu nhanh (`tests/conftest.py`). Máy chủ thật vẫn dùng loại chậm.

## 5. Danh sách địa chỉ Thái (25/12/2026)

- Nguồn là kho cộng đồng trên GitHub, không phải của nhà nước, và cập nhật không theo lịch. Vì vậy hệ thống **chỉ báo, không tự cập nhật**: kho này cũng có lúc sai.
- Ngày 1 mỗi tháng, `.github/workflows/areas.yml` tải bản mới nhất và so với `apps/api/data/areas/areas.json` (`check_areas`). Có khác thì mở một issue "Danh sách địa chỉ Thái có thay đổi, cần xem lại", ghi rõ nơi thêm, bỏ, đổi mã bưu điện và đổi tên tiếng Anh. Issue còn mở thì cập nhật vào đó, không mở thêm.
- Chạy ngay khi cần: GitHub → Actions → "Address list" → Run workflow.
- Duyệt xong thì cập nhật theo [README của dữ liệu](../../apps/api/data/areas/README.md).
- **Giới hạn:** với kho public, GitHub tự tắt lịch này khi 60 ngày không có hoạt động nào trong kho. Khi đó phải bật lại ở trang Actions.
- Mỗi năm một lần nên đối chiếu với dữ liệu của Cục Hành chính (DOPA), vì kho cộng đồng có thể bỏ sót.
- Danh sách có cũ thì khách vẫn đặt được, bằng cách tự nhập ([checkout.md](checkout.md), mục 10).

## 6. Deploy (25/12/2026)

- Một lệnh `deploy/deploy.sh` cho cả cài mới và cập nhật. Cách dùng: [deploy/README.md](../../deploy/README.md).
- **Chỉ deploy commit đã qua CI.** Trước đây máy chủ `git pull` thẳng từ `main`, kể cả khi test đang đỏ.
- **Tự quay về bản cũ chỉ khi database không đổi.** Django thêm cột bắt buộc mà bản cũ không biết, nên bản cũ có thể không ghi được đơn. Lúc đó con người quyết định: sửa tiếp hay khôi phục bản sao lưu.
- `/api/health` trả thêm `version` (mã commit). Script dựa vào đó để biết chắc bản mới đang trả lời, và người vận hành biết máy chủ đang chạy bản nào.
- Script thay từng phần: API, shop, worker và scheduler, cuối cùng mới tới Caddy, và chỉ thay phần có đổi. Caddy và shop chờ API lên thay vì báo lỗi cho khách. Đo trong CI ngày 25/12/2026: cách cũ (`docker compose up`) mất trang 29 giây; cách này đổi bản trong 6 giây, 1 trên 105 lượt truy cập bị lỗi. CI báo đỏ nếu tiệm mất trang quá 5 giây.
- Trang quản trị luôn được hỏi lại bản mới, nên không còn cảnh trang cũ gọi API mới.
- Log mỗi container tối đa 50 MB. Trước đây không giới hạn, lâu ngày sẽ đầy ổ đĩa.
- `deploy/test_deploy.sh` thử script với các tình huống hỏng, bằng Docker giả; chạy vài giây.
- **Chưa làm:** tự deploy khi push. Cần máy chủ thật, và nên để người bấm vì cập nhật có thể đổi database. Build sẵn image trên GitHub rồi máy chủ chỉ tải về sẽ nhanh hơn, nhưng cần chủ kho cấp quyền và khai tên miền.

## 7. Chống spam (25/12/2026)

Đếm theo địa chỉ IP bằng Redis (`core/ratelimit.py`, con số ở `RATE_LIMITS` trong `settings.py`). Vượt giới hạn thì trả 429 kèm số phút phải chờ.

| Lớp | Giới hạn mỗi địa chỉ | Chặn gì |
|---|---|---|
| Mọi trang của shop | 240 trang / phút | Cào trang, xả lũ. Đếm trong shop (`lib/page-limit.ts`) |
| Mọi API cộng lại | 600 lượt / phút | Xả lũ vào API không có giới hạn riêng |
| Đặt đơn | 10 đơn thành công / giờ, 60 lần thử / giờ; mỗi số điện thoại 10 đơn / ngày | Đơn ảo giữ hàng và làm phiền nhóm LINE |
| Tra đơn, mở link đơn | Sai 10–20 lần / 15 phút; mỗi đơn sai 5 lần | Dò số điện thoại, dò link |
| Mã giảm giá | Sai 10 lần / 15 phút | Dò mã |
| Đăng nhập | Sai 10 lần / 15 phút; mỗi tài khoản sai 5 lần | Dò mật khẩu |
| Tạo QR, gửi slip | 20 QR và 10 slip mỗi đơn / giờ; 30 slip / giờ | Đầy ổ đĩa, làm phiền người kiểm slip |
| Nút chiến dịch | Tính 5 lượt / 10 phút, vẫn mở được trang | Làm sai báo cáo chiến dịch |

- **Số chung để rộng có chủ ý:** nhiều khách dùng cùng mạng di động có thể chung một IP, và trang đơn đang mở hỏi API mỗi 5 giây.
- **Đơn bị từ chối** (hết hàng, đổi giá, gõ sai) không tính vào 10 đơn / giờ. Trước đây có tính, nên khách thật gặp lỗi vài lần là bị chặn cả giờ.
- **IPv6 đếm theo cả mạng /64**, vì một thuê bao có hàng tỷ địa chỉ trong đó.
- Bịa `X-Forwarded-For` không có tác dụng: chỉ tin địa chỉ do proxy của mình ghi.
- Shop dựng trang thay cho khách nên máy chủ của shop không bị API giới hạn; khách của nó bị giới hạn ở lớp trang.
- LINE và cổng thanh toán không bị giới hạn: chữ ký đã chặn người khác.
- **Tải lên chậm:** Caddy nhận đủ dữ liệu rồi mới chuyển cho API. API chỉ trả lời vài yêu cầu một lúc, nên trước đây ba kết nối cố tình gửi chậm là đủ làm nghẽn cả tiệm.
- **Redis hỏng:** tiệm vẫn bán, giới hạn tạm tắt, trang quản trị và LINE cảnh báo. Riêng đăng nhập nhân viên bị khoá, để không ai dò được mật khẩu lúc đó.
- Mỗi lần có địa chỉ chạm giới hạn, log API ghi một dòng: `dc logs api | grep "rate limit"`.

**Chưa chặn được:**

- **Tấn công từ rất nhiều IP cùng lúc (DDoS).** Cần một dịch vụ đứng trước như Cloudflare. Cách khai báo: [deploy/README.md](../../deploy/README.md), "Lưu ý bảo mật".
- **Một đơn ảo giữ nhiều hàng.** Một đơn được đặt tối đa 99 cái mỗi món và giữ hàng 60 phút. Hạn mức bán online mỗi ngày làm giảm thiệt hại; nhân viên huỷ được đơn ngay.
- **Cố tình khoá tài khoản nhân viên.** Ai biết tên đăng nhập thì gõ sai 5 lần là khoá tài khoản đó 15 phút. Đổi lại, không ai dò được mật khẩu. Nên đặt tên đăng nhập khó đoán, không dùng `owner` hay `admin`.
