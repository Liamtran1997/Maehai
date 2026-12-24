# Spec: Dashboard ภาพรวม và so sánh hai mốc thời gian

Trạng thái: **đã triển khai** (24/12/2026, [kế hoạch](../plans/2026-12-24-dashboard.md)). Cập nhật: 24/12/2026.

Mục tiêu: chủ tiệm, quản lý và quản lý chi nhánh mở trang đầu tiên là biết tiệm bán ra sao, hơn hay kém một mốc khác bao nhiêu, và phần tăng giảm nằm ở đâu.

Liên quan: [staff-permissions.md](staff-permissions.md) (quyền), [loss-prevention.md](loss-prevention.md) mục 3.7 (cách tính doanh thu), [day-close.md](day-close.md) (tiền bán tại quầy), [web-analytics.md](web-analytics.md) (khách ghé web, phễu, nguồn truy cập).

## 1. Hiện trạng trước khi làm

| Chỗ | Hiện trạng | Vấn đề |
|---|---|---|
| Kỳ xem | Hôm nay, 7 ngày, 30 ngày | Không xem được theo tháng hoặc khoảng ngày tự chọn |
| Kỳ so sánh | Luôn là kỳ liền trước cùng số ngày | Không chọn được; chỉ hiện %, không hiện số của kỳ so sánh |
| Kỳ chưa hết | Hôm nay (đến lúc này) so với trọn ngày hôm qua | Buổi sáng gần như luôn báo giảm. Kỳ 7 và 30 ngày cũng lệch vì gồm hôm nay |
| Kỳ so sánh bằng 0 | Không hiện gì | Không phân biệt được "không đổi" với "không có số để so" |
| Theo chi nhánh | Không có | Không biết chi nhánh nào tăng, giảm |
| Khách, giảm giá, kênh bán, cách thanh toán, hàng hỏng | Đã có dữ liệu, chưa hiện | Phải tự cộng tay |
| Quản lý chi nhánh | Chỉ thấy việc cần làm và đơn gần đây | Không biết chi nhánh mình bán được bao nhiêu |

## 2. Quyết định

| # | Quyết định | Lý do |
|---|---|---|
| DB1 | Nâng cấp màn ภาพรวม, không thêm trang báo cáo riêng | Chỉ xem số ở một chỗ (chủ tiệm duyệt 24/12/2026) |
| DB2 | Quản lý chi nhánh xem được doanh thu **của chi nhánh mình**; chủ tiệm và quản lý xem mọi chi nhánh | Chủ tiệm duyệt 24/12/2026. Bổ sung cho D33: vẫn không xem được doanh thu toàn tiệm |
| DB3 | Máy chủ đổi "tháng này", "kỳ trước"… thành ngày cụ thể | Một chỗ tính, theo giờ Thái, có test |
| DB4 | Kỳ chưa hết chỉ so đến **cùng thời điểm** của kỳ so sánh | So trọn ngày với nửa ngày luôn cho kết quả sai |
| DB5 | Giữ nguyên cách tính doanh thu hiện nay | Số trên dashboard vẫn khớp với các báo cáo trước |

**Không làm trong spec này:** lãi (giá vốn không bắt buộc nhập), tiền bán tại quầy (chờ [day-close.md](day-close.md)), mục tiêu doanh thu, dự báo, xuất file, gửi báo cáo qua LINE, và các số của trang "สถิติเว็บ".

## 3. Ai xem được gì

| Vai trò | Thấy trên ภาพรวม |
|---|---|
| Chủ tiệm, quản lý | Toàn bộ, mọi chi nhánh, lọc được từng chi nhánh |
| Quản lý chi nhánh | Toàn bộ các khối, chỉ gồm số của chi nhánh mình. Không có ô chọn chi nhánh và bảng so sánh chi nhánh, tên chi nhánh hiện cạnh tiêu đề |
| Bán hàng, kho, sản phẩm | Như hiện nay: việc cần làm, và đơn gần đây nếu có quyền xem đơn. Không thấy số tổng |

1. Thêm quyền **`reports.branch`**: xem số bán hàng của những chi nhánh mình được thấy. Chủ tiệm, quản lý và quản lý chi nhánh có quyền này.
2. `reports.view` giữ nguyên cho báo cáo khuyến mãi và chiến dịch của toàn tiệm. **Không** cấp cho quản lý chi nhánh, vì quyền đó mở luôn các báo cáo này.
3. Máy chủ quyết định phạm vi. Quản lý chi nhánh gửi mã chi nhánh khác thì bị 403 (`NOT_YOUR_BRANCH`). Không gửi mã thì chỉ nhận số của chi nhánh mình.
4. Quản lý chi nhánh chưa được gán chi nhánh: hiện "ยังไม่ได้กำหนดสาขา", không hiện một loạt số 0.

## 4. Chọn kỳ và so sánh

### 4.1 Kỳ xem

| Lựa chọn | Khoảng ngày |
|---|---|
| วันนี้ | Hôm nay |
| เมื่อวาน | Hôm qua |
| 7 วัน *(mặc định)* | 7 ngày gần nhất, gồm hôm nay |
| 30 วัน | 30 ngày gần nhất, gồm hôm nay |
| เดือนนี้ | Ngày 1 đến hôm nay |
| เดือนที่แล้ว | Trọn tháng trước |
| กำหนดเอง | Tự chọn, tối đa 366 ngày, không chọn ngày tương lai |

### 4.2 Kỳ so sánh

| Lựa chọn | Cách tính | Ví dụ với kỳ 1–24/12/2026 |
|---|---|---|
| ช่วงก่อนหน้า *(mặc định)* | Cùng số ngày, ngay trước kỳ xem | 7–30/11/2026 |
| เดือนก่อน | Lùi ngày đầu và ngày cuối một tháng | 1–24/11/2026 |
| ปีก่อน | Lùi ngày đầu và ngày cuối một năm | 1–24/12/2025 |
| กำหนดเอง | Tự chọn khoảng ngày bất kỳ | |
| ไม่เทียบ | Không so sánh | |

1. Chọn เดือนนี้ hoặc เดือนที่แล้ว thì kỳ so sánh tự chuyển sang **เดือนก่อน**. Người dùng đổi lại được.
2. Với เดือนก่อน, kỳ xem là trọn tháng thì so với **trọn** tháng trước đó: tháng 11 (30 ngày) so với tháng 10 (31 ngày). Tháng đích không có ngày tương ứng thì lấy ngày cuối tháng: 31/03 lùi về 28/02, và 29/02 lùi một năm về 28/02.
3. Hai kỳ khác số ngày vẫn so được. Màn hình hiện "31 วัน เทียบกับ 30 วัน" và thêm doanh thu trung bình mỗi ngày, để không hiểu nhầm.
4. Hai kỳ tự chọn được phép chồng nhau, nhưng có dòng nhắc.
5. Lựa chọn nằm trên địa chỉ trang: tải lại, quay lại hoặc gửi link cho nhau vẫn đúng kỳ đang xem.

### 4.3 Kỳ chưa hết

Kỳ xem gồm hôm nay thì đang dở. Lúc 14:00 ngày 24/12:

- Hôm nay so với **hôm qua đến 14:00**.
- 1–24/12 so với **1/11 đến 14:00 ngày 24/11**.

Dưới bộ chọn luôn ghi rõ hai khoảng đang so, ví dụ "1–24 ธ.ค. (ถึง 14:00) เทียบกับ 1–24 พ.ย. (ถึง 14:00)". Nếu hai kỳ khác số ngày thì kỳ so sánh do người dùng tự chọn được tính trọn, không cắt giờ, và màn hình ghi rõ.

### 4.4 Cách hiện tăng giảm

1. Mỗi số luôn có: số hiện tại, **số của kỳ so sánh**, mức tăng giảm.
2. Kỳ so sánh dưới **10 đơn** đã trả: hiện chênh lệch tuyệt đối ("+3 ออเดอร์"), không hiện %. Từ 2 lên 5 đơn mà ghi "tăng 150%" thì dễ gây hiểu nhầm.
3. Kỳ so sánh bằng 0: hiện "ช่วงเทียบไม่มียอด". Kỳ so sánh nằm hoàn toàn trước đơn trả tiền đầu tiên của hệ thống: "ยังไม่มีข้อมูลในช่วงนั้น". Web mở tháng 10/2026 nên ปีก่อน sẽ hiện câu này trong năm đầu.
4. Xanh là tốt, đỏ là xấu, luôn kèm mũi tên lên hoặc xuống. Hàng hỏng và đơn huỷ tăng là xấu. Giảm giá, phí và chi tiết theo nhóm dùng màu trung tính.

## 5. Bố cục

Điện thoại xếp một cột, cùng thứ tự. Bảng rút còn tên, số hiện tại và mức tăng giảm; số kỳ so sánh nằm ở dòng nhỏ bên dưới, không phải kéo ngang.

1. **Bộ chọn:** kỳ xem, kỳ so sánh, chi nhánh.
2. **Sáu số chính:** ยอดขาย, คำสั่งซื้อที่ชำระแล้ว, ยอดเฉลี่ยต่อคำสั่งซื้อ, ลูกค้าใหม่, ลูกค้าที่กลับมาซื้อ, ส่วนลดที่ให้.
3. **ต้องจัดการ:** danh sách việc cần làm hiện có, kèm tiền chờ hoàn. Khối này là tình hình **lúc này**, không theo kỳ đã chọn, và ghi rõ như vậy. Trên máy tính đặt cạnh biểu đồ.
4. **Biểu đồ doanh thu:** kỳ xem là nét liền, kỳ so sánh là nét đứt, xếp theo thứ tự ngày trong kỳ. Chạm hoặc rê vào một điểm thì hiện cả hai ngày và hai số. Có bảng số đi kèm cho trình đọc màn hình.
   - Kỳ 1 ngày: theo giờ. Đến 62 ngày: theo ngày. Dài hơn: theo tuần, thứ Hai đến Chủ nhật.
5. **แยกตามสาขา:** doanh thu, số đơn, trung bình đơn, mức tăng giảm. Bấm một dòng để lọc cả trang theo chi nhánh đó.
6. **สินค้า:** ขายดี (10 món bán nhiều nhất) và เปลี่ยนแปลงมากที่สุด (5 món tăng, 5 món giảm nhiều nhất theo số lượng). Mỗi món có số lượng và tiền hàng.
7. **Doanh thu đến từ đâu:** theo kênh (เว็บ, LINE, โทรศัพท์), cách nhận hàng, cách thanh toán. Mỗi nhóm có số tiền, tỉ trọng và mức tăng giảm.
8. **Vận hành trong kỳ:** đơn mới, đơn huỷ trước khi trả, đơn huỷ sau khi trả, giá trị hàng hỏng, số món bán tại quầy.
9. **คำสั่งซื้อล่าสุด:** giữ như hiện nay.

Ngay dưới bộ chọn có một dòng cố định: "ยอดขายจากคำสั่งซื้อในระบบ ไม่รวมเงินขายหน้าร้าน".

## 6. Định nghĩa các con số

Ngày giờ theo Bangkok. Đơn thử (`is_test`) không bao giờ được tính, trừ khối việc cần làm khi đang chạy giả lập, như hiện nay.

| Số | Cách tính |
|---|---|
| **Doanh thu** | Tổng `amount_satang` của `Payment` đã xác nhận, theo `confirmed_at`, bỏ đơn đang huỷ. **Gồm phí giao hàng.** Tiền khách trả thừa không tính |
| Tiền hàng, phí giao | Hai phần của doanh thu, hiện thành dòng nhỏ dưới ô ยอดขาย |
| Đơn đã trả | Số `Payment` nói trên. Mỗi đơn chỉ có tối đa một |
| Trung bình đơn | Doanh thu chia số đơn đã trả |
| **Khách mới** | Số điện thoại có đơn đã trả **đầu tiên trong toàn hệ thống** rơi vào kỳ |
| **Khách quay lại** | Số điện thoại có đơn đã trả trong kỳ và đã từng trả một đơn trước kỳ |
| Giảm giá | Khuyến mãi: (giá niêm yết − giá bán) × số lượng, cộng với tiền giảm của mã. Mã miễn phí giao chỉ đếm số đơn, vì hệ thống không lưu phí đã miễn |
| Theo chi nhánh | Chi nhánh xuất hàng của đơn (`fulfillment_branch`). Đơn không có chi nhánh vào dòng "ไม่ระบุสาขา" |
| Theo món | Số lượng và tiền hàng **trước** khi trừ mã giảm giá. Tổng cột này vì vậy có thể lớn hơn tiền hàng ở ô doanh thu, và có ghi chú |
| Đơn mới | Đơn tạo trong kỳ, gồm cả đơn huỷ sau đó |
| Huỷ trước khi trả | Đơn tạo trong kỳ, đang huỷ, chưa từng có tiền vào |
| Huỷ sau khi trả | Tiền xác nhận trong kỳ của đơn đang huỷ, như hiện nay |
| Hàng hỏng | Tổng `value_satang` của biến động `waste`, theo giá niêm yết. Chỉ thành phẩm. Dòng cũ chưa có giá trị thì đếm riêng số món |
| Bán tại quầy | Tổng số món của biến động `counter_sale`, ghi "ตามที่พนักงานบันทึก". Không đổi ra tiền: đến khi có chốt ngày, nút "หมดหน้าร้าน" vẫn làm số này lệch |
| Phí TrueMoney | Tổng `fee_satang`, hiện ở dòng TrueMoney. Không trừ vào doanh thu |

Ba điều cần biết khi đọc số:

1. **Số của ngày cũ có thể giảm** khi một đơn đã trả bị huỷ sau đó (quyết định ở loss-prevention.md).
2. **Đổi chi nhánh xuất hàng** thì doanh thu của đơn chuyển sang chi nhánh mới, kể cả ở kỳ cũ.
3. **ศรีณรงค์ là kho tổng** nên gồm cả đơn giao tận nơi, thường cao hơn hai chi nhánh kia. Tên hiện là "สาขาศรีณรงค์ (คลังกลาง)", kèm phần đơn giao và đơn nhận tại tiệm.

Khách mới tính theo toàn tiệm, kể cả khi đang lọc một chi nhánh. Số điện thoại chỉ dùng để đếm ở máy chủ, không trả về trình duyệt.

## 7. API

`GET /api/admin/reports/overview`, quyền `reports.branch`.

| Tham số | Giá trị |
|---|---|
| `period` | `today`, `yesterday`, `last_7_days`, `last_30_days`, `this_month`, `last_month`, `custom` |
| `date_from`, `date_to` | Chỉ khi `period=custom` |
| `compare` | `previous_period`, `previous_month`, `previous_year`, `custom`, `none` |
| `compare_from`, `compare_to` | Chỉ khi `compare=custom` |
| `branch` | Mã chi nhánh. Bỏ trống = mọi chi nhánh người này được thấy |

- `period` và `compare` là enum `ReportPeriod`, `ReportCompare` trong `core/enums.py`, xuất sang front end bằng `pnpm gen:api`.
- Trả về khoảng ngày đã tính (từ, đến, có đang dở không, giờ cắt) và từng số dưới dạng cặp `current` và `previous`. `previous` là null khi không so sánh hoặc chưa có dữ liệu. Phần trăm do front end tính.
- API chỉ trả mã và số. Chữ Thái, chữ Anh nằm ở front end.
- Lỗi 422 có mã riêng: thiếu ngày, ngày cuối trước ngày đầu, ngày tương lai, quá 366 ngày.
- Bỏ `GET /reports/summary` sau khi màn hình chuyển sang API mới, để không có hai cách tính cùng tồn tại. `GET /reports/todo` giữ nguyên và ภาพรวม gọi riêng.
- Tiền chờ hoàn trả kèm trong `overview`, lọc theo chi nhánh. `todo` tiếp tục không có số tiền.

**Hiệu năng:** mục tiêu dưới 1 giây với 50.000 đơn trên Postgres. Đo trên máy phát triển (24/12/2026): kỳ 366 ngày có so sánh khoảng 0,6 giây, kỳ 7 ngày khoảng 0,4 giây. Không cần thêm index.

## 8. Trường hợp biên

| Tình huống | Kết quả |
|---|---|
| Kỳ chưa có đơn nào | Các ô hiện 0, biểu đồ và bảng hiện "ยังไม่มียอดขายในช่วงนี้" |
| 00:30 ngày mùng 1, chọn เดือนนี้ | So 30 phút đầu tháng này với 30 phút đầu tháng trước |
| Khách có đơn đầu bị huỷ sau khi trả, đơn sau thành công | Đơn sau mới là đơn đầu tiên |
| Khách mới mua hai lần trong kỳ | Một khách mới, hai đơn |
| Món đổi tên giữa hai kỳ | Gộp theo sản phẩm, hiện tên hiện tại |
| Món chỉ bán ở một trong hai kỳ | Vẫn vào bảng thay đổi, kỳ kia là 0 |
| Chi nhánh đã đóng nhưng có số trong kỳ | Vẫn hiện trong bảng, lọc được |
| Trình duyệt ở múi giờ khác | Vẫn theo giờ Thái |
| Đổi kỳ khi mạng chậm | Giữ số cũ, làm mờ, đến khi có số mới. Không để tiêu đề kỳ mới đi với số cũ |

## 9. Kiểm thử

1. Từng lựa chọn kỳ và so sánh cho ra đúng ngày, gồm cuối tháng, năm nhuận, qua năm mới.
2. Kỳ đang dở: đơn hôm qua trả **sau** giờ hiện tại không vào kỳ so sánh.
3. Tổng theo chi nhánh, kênh, cách nhận, cách thanh toán và biểu đồ đều **bằng** doanh thu, cho cả hai kỳ.
4. Tiền hàng cộng phí giao bằng doanh thu, kể cả đơn có mã giảm giá.
5. Đơn thử, đơn huỷ, tiền trả thừa, đơn trả thiếu không vào doanh thu.
6. Khách mới và khách quay lại theo mục 6 và 8.
7. Quản lý chi nhánh: chỉ thấy số chi nhánh mình ở **mọi** khối, gồm tiền chờ hoàn và hàng hỏng; mã chi nhánh khác bị 403; vẫn không mở được báo cáo khuyến mãi. Bán hàng, kho, sản phẩm bị 403.
8. Phản hồi không chứa số điện thoại hay tên khách.
9. Trình duyệt ở 375 px và 1280 px, tiếng Thái và tiếng Anh: đổi kỳ, lọc chi nhánh, tải lại trang, nút quay lại, không tràn ngang.

## 10. Khi triển khai

- Không có migration, trừ khi phải thêm index. Quyền nằm trong mã nguồn nên có hiệu lực ngay sau khi cập nhật.
- Cập nhật API và trang quản trị cùng lúc, vì `/reports/summary` bị bỏ. Trang đang mở sẵn cần tải lại.
- Cập nhật cùng commit: [staff-permissions.md](staff-permissions.md) (bảng quyền, mục 8.1), [web-analytics.md](web-analytics.md) (dùng lại cách đếm khách ở đây) và [changelog](../changelog.md).
- Khi làm chốt ngày: thêm tiền bán tại quầy thành số riêng cạnh doanh thu đơn hàng, rồi mới có tổng toàn tiệm.

## 11. File cho kế toán (24/12/2026)

- Nút "ดาวน์โหลดเงินเข้าออกสำหรับบัญชี (CSV)" trên ภาพรวม, theo kỳ đang xem. Chỉ chủ tiệm và quản lý (`reports.view`).
- Mỗi dòng là một khoản tiền vào hoặc hoàn ra: ngày, đơn, số tiền, tiền hàng, phí giao, VAT, phí TrueMoney, cách trả, kênh, chi nhánh, mã giao dịch. **Không có tên hay số điện thoại khách.**
- **Theo sao kê, nên khác doanh thu trên ภาพรวม:** đơn trả rồi huỷ vẫn có dòng tiền vào, và dòng hoàn ra vào ngày hoàn. Tiền trả thiếu hoặc trả thừa ghi đúng số đã nhận.
- Kỳ có hôm nay thì file gồm tới lúc bấm.
