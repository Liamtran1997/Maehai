# Review luồng sản phẩm, bán hàng, giảm giá và tồn kho

Báo cáo để chốt hướng. **Chưa sửa code.** Các lỗ hổng ở mục 2 đã được thử thật trên code hiện tại (database tạm), không phải suy đoán.

## 1. Kết luận

1. **Nền kho tốt, không cần viết lại.** Sổ kho chỉ ghi thêm, phiếu nhập/chuyển/hoàn, giữ hàng cho đơn online và một hàm tính giá duy nhất đều đúng hướng.
2. **Thiếu một nửa bức tranh: tiền bán tại quầy.** Hệ thống chỉ biết *số lượng* bán quầy (nếu có người nhập), không biết giá, tiền thu hay ai bán. Vì vậy chưa thể có bức tranh kinh doanh của cả ba cửa hàng, dù làm dashboard đẹp đến đâu.
3. **Có cửa để hàng biến mất mà không ai phải duyệt.** Bước duyệt kiểm kê đã có, nhưng còn ba đường khác đi vòng qua nó.
4. **Một việc nằm ở quá nhiều chỗ.** Đưa một món mới lên bán phải qua khoảng 6 màn hình; có 3 cách sửa tồn và 2 cách ghi bán quầy.

**Đề xuất:** vá lỗ hổng trước, thêm "chốt ngày" có đối chiếu tiền, rồi mới làm bảng điều hành. Gọn hoá luồng sản phẩm và giảm giá làm sau đó.

## 2. Vấn đề đã kiểm chứng

### 2.1 Thất thoát

| # | Đã thử | Kết quả | Mức |
|---|---|---|---|
| L1 | Nhân viên kho sửa tồn 505 → 5 bằng "นับสต็อกจริง" ở tab สต็อก | Được ngay, không duyệt. Phiếu kiểm kê `CNT-` cùng việc này thì phải duyệt | **Cao** |
| L2 | Ghi hỏng 400 cái, không lý do | Được ngay, không cảnh báo | **Cao** |
| L3 | Một người làm 3 phiếu kiểm kê liên tiếp, mỗi phiếu −20 | Cả 3 tự duyệt: 100 → 40. Ngưỡng 20 tính theo phiếu, không theo người, ngày hay giá trị | **Cao** |
| L4 | Nhân viên kho tắt theo dõi tồn một món | Được, **không ghi nhật ký**. Sau đó đặt online 99 cái khi chỉ có 5 vẫn thành công | **Cao** |
| L5 | Quản lý tự gửi 5, tự nhận 0 với lý do "mất dọc đường" | Được. Spec ghi người gửi không được tự xác nhận, code chưa chặn | Vừa |
| L6 | Bấm "หมดหน้าร้าน" | Toàn bộ số còn lại ghi là **đã bán quầy**. Hàng mất cũng thành hàng bán | **Cao** |
| L7 | Ẩn sản phẩm còn 5 cái trong kho | 5 cái biến mất khỏi trang tồn và phiếu kiểm kê | Vừa |
| L8 | Nhập CSV để ghi đè tồn (đọc code) | Cùng quyền với L1, không duyệt | **Cao** |

### 2.2 Số liệu và quyền xem

| # | Vấn đề | Mức |
|---|---|---|
| S1 | **Đơn đã trả tiền rồi bị huỷ vẫn tính vào doanh thu** (฿170 trước và sau khi huỷ). Đây là lỗi: chú thích trong code nói đơn huỷ không được tính | **Cao** |
| S2 | Bán quầy không có tiền; "ปิดยอดหน้าร้าน" gửi hai lần thì trừ hai lần, không có số phiếu, không sửa được | **Cao** |
| S3 | Dashboard chỉ có doanh thu online, không tách theo chi nhánh | **Cao** |
| S4 | Quản lý แจ้งสนิท thấy đơn, tên và số điện thoại khách của ศรีณรงค์; ô "việc cần làm" đếm cả ba nơi | Vừa |
| S5 | Đơn qua LINE và điện thoại không ghi ở đâu | Vừa |
| S6 | Có ô đơn giá nhập nhưng không dùng vào đâu: không có giá vốn, lãi hay giá trị hàng mất | Vừa |
| S7 | Nhập nhầm phiếu nhập kho thì không có cách sửa đúng quy trình; spec có lý do `correction` nhưng thành phẩm chưa có | Vừa |

### 2.3 Thêm hàng mới và giảm giá

| # | Vấn đề |
|---|---|
| P1 | Bấm lưu là món mới **lên shop ngay và bán không giới hạn**: chưa có ảnh, chưa có hàng vẫn đặt được 99 cái |
| P2 | Để bán đúng phải đi: tạo sản phẩm → bật theo dõi tồn từng cỡ → phiếu nhập → phiếu chuyển → chi nhánh nhận → hạn mức online từng nơi. Chưa bật theo dõi thì phiếu nhập báo lỗi |
| P3 | Muốn giảm giá một món phải rời trang sản phẩm, sang trang khuyến mãi rồi tìm lại món đó |
| P4 | Không chọn được giảm cho **từng cỡ, từng chi nhánh** hay chỉ online / chỉ tại quầy |
| P5 | Giảm 90% một món nhập giá ฿60 không có cảnh báo lỗ |

## 3. Các hệ thống khác làm thế nào

| Bài học | Ai làm | Áp dụng cho Maehai |
|---|---|---|
| **Đóng ca có đối chiếu tiền:** máy tính số tiền phải có, người bán nhập số đếm được, hiện chênh lệch. Có thể ẩn số "phải có" với người bán | [Loyverse](https://help.loyverse.com/help/shift-management-loyverse-pos) | "Chốt ngày" ở mục 4.2 |
| **Lý do điều chỉnh rõ ràng:** tách hỏng, trộm, mất, dùng nội bộ, hàng mẫu | [Square](https://squareup.com/help/us/en/article/8670-create-and-manage-custom-inventory-adjustment-reasons) | Thay lý do chung "ของเสีย" |
| **Đếm xoay vòng:** đếm từng nhóm nhỏ thường xuyên thay vì đếm hết một lần; mỗi món ít nhất 90 ngày một lần | [Square](https://squareup.com/au/en/point-of-sale/retail/features/inventory-counting) | Phiếu kiểm kê hiện bắt đếm **mọi** món |
| **Hàng có trạng thái:** đang có = bán được + đã giữ + không bán được (hỏng, chờ kiểm) | [Shopify](https://help.shopify.com/en/manual/products/inventory/managing-inventory-quantities/inventory-states) | Đã có hai phần đầu; thêm "chờ xử lý" cho hàng nghi hỏng |
| **Khai báo tồn ngay khi tạo món:** bật theo dõi, tồn, ngưỡng và giá theo từng cửa hàng trên cùng một form | [Loyverse](https://help.loyverse.com/help/how-add-items-loyverse-back-office) | Mục 4.1 |
| **Thực tế so với lý thuyết:** đầu kỳ + nhập − cuối kỳ, so với số đã bán. Phần lệch là hao hụt | [Toast](https://pos.toasttab.com/blog/on-the-line/actual-vs-theoretical-food-cost) | Chỉ số chính của bảng điều hành |
| **Đối soát chuyển hàng:** so số gửi, nhận, hỏng, mất | [Square](https://developer.squareup.com/docs/transfer-orders-api/inventory-management-reporting) | Đã có, tốt; thiếu báo cáo theo người và chi nhánh |

Trong khảo sát bán lẻ Mỹ của NRF (công bố 2023), nhân viên chiếm khoảng 29% hao hụt, trộm từ bên ngoài 36% ([ASIS](https://www.asisonline.org/security-management-magazine/articles/2023/12/retail-theft/internal-theft-sours-retail-relationships/)). Con số đó là của chuỗi lớn, không áp thẳng cho Maehai. Điều dùng được: phần còn lại đáng kể đến từ sai sót quy trình và ghi chép, nên quy trình rõ giúp cả khi không có ai gian lận.

*Chưa kiểm chứng được:* chi tiết quy trình của KiotViet và quy tắc duyệt điều chỉnh của Odoo; tôi không dùng làm căn cứ.

## 4. Đề xuất

### 4.0 Bốn nguyên tắc

1. **Mọi hàng ra đều có tên:** bán, chuyển, hỏng, dùng nội bộ, hoặc *chưa rõ*. "Chưa rõ" phải hiện ra, không được giấu vào "đã bán".
2. **Người làm và người duyệt là hai người**, tính theo **giá trị tiền trong ngày**, không theo số cái mỗi phiếu.
3. **Một việc một chỗ:** một cách kiểm kê, một cách chốt bán quầy, một nơi đặt giá.
4. **Mọi lần bán vào cùng một sổ**, dù online, tại quầy, LINE hay điện thoại.

### 4.1 Thêm hàng mới: một luồng thay cho 6 màn hình

```
1 Thông tin, ảnh  →  2 Cỡ, giá bán, giá vốn  →  3 Tồn kho  →  4 Nơi bán  →  5 Xem trước, đăng
```

- **Trạng thái rõ:** nháp → đang bán → tạm ngưng → ngừng hẳn. Lưu là *nháp*; chỉ lên shop khi bấm đăng.
- **Theo dõi tồn bật sẵn.** Món làm theo đơn thì chọn "ไม่นับสต็อก" có chủ đích, và cần quyền quản lý để đổi về sau.
- Bước 3 tạo luôn **phiếu nhập** với hàng có sẵn; có nút soạn phiếu chuyển cho hai chi nhánh. Sổ kho không đổi cách ghi.
- Trước khi đăng, kiểm tra: có ảnh, có giá, có tồn (hoặc không nhận đếm), giá bán cao hơn giá vốn.
- Ngừng hẳn chỉ được khi tồn bằng 0; còn hàng thì phải chuyển, bán hoặc ghi hỏng.

### 4.2 Bán hàng: một sổ bán, và "chốt ngày"

Mỗi lần bán ghi: chi nhánh, kênh (online / quầy / LINE / điện thoại), món, giá, giảm giá, cách trả tiền, người bán. Đơn online hiện có đã đủ gần hết các phần này.

**Có ba cách lấy số bán tại quầy:**

| Cách | Được gì | Mất gì |
|---|---|---|
| **A. Chốt ngày bằng đếm (đề xuất làm trước)** | Không cần thiết bị, không làm chậm lúc đông khách, vài phút mỗi tối | Biết theo ngày, không biết từng hoá đơn hay giờ |
| B. Màn hình bán hàng trên điện thoại/máy tính bảng | Từng hoá đơn, theo giờ và người bán; giảm giá tại quầy tự động | Nhân viên phải bấm mỗi lần bán; quên bấm thì số sai |
| C. Nối máy bán hàng có sẵn, ví dụ [Loyverse có API](https://loyverse.com/loyverse-pos-api) | Phần mềm quầy đã hoàn chỉnh | Phụ thuộc bên ngoài, phải đồng bộ món và giá hai nơi |

**Cách A chạy thế nào** (ví dụ một món giá ฿85):

| Đầu ngày | + Nhận | − Online lấy tại quầy | − Hỏng | − Đếm cuối ngày | = Bán quầy | Tiền phải có | Tiền đếm được | Lệch |
|---|---|---|---|---|---|---|---|---|
| 40 | 20 | 5 | 2 | 18 | **35** | ฿2,975 | ฿2,805 | **−฿170** (≈ 2 cái) |

- Nhân viên chỉ nhập hai thứ: số còn lại và số tiền (tiền mặt, chuyển khoản). Hệ thống **không cho họ xem trước** số phải có.
- Hàng mất không trốn được: nếu không nằm trong số đếm thì phải nằm trong tiền.
- Mỗi chi nhánh, mỗi ngày đúng **một** phiếu `DC-`. Muốn sửa phải mở lại, có lý do và người duyệt. Tối chưa chốt thì nhắc qua LINE.
- Thay thế cả "ปิดยอดหน้าร้าน" và phần ghi "đã bán" của "หมดหน้าร้าน". Nút này vẫn giữ để dừng bán online ngay, nhưng không tự ghi là đã bán.

Đơn LINE và điện thoại: thêm nút "tạo đơn hộ khách" trong quản trị, dùng chung luồng đơn online.

### 4.3 Giảm giá

Giữ nguyên bộ tính giá hiện tại (không cộng dồn, lấy mức giảm lớn nhất, tính ở máy chủ). Chỉ đổi cách nhập và phạm vi:

- **Đặt ngay tại trang sản phẩm hoặc danh mục:** ô "ลดราคา" với mức giảm và ngày. Phía sau vẫn tạo một khuyến mãi, nên báo cáo không đổi.
- **Phạm vi thêm:** từng cỡ, từng chi nhánh, từng kênh. Mặc định là mọi nơi.
- **Thấy trước khi lưu:** giá cũ → giá mới, lãi còn lại, và khuyến mãi khác đang đè lên. Dưới giá vốn thì cảnh báo và cần chủ tiệm duyệt.
- **Một trang "ราคาและส่วนลด"** gộp khuyến mãi, mã giảm giá và lịch áp dụng, để biết hôm nay món nào đang giảm vì sao.
- Giá bán để **chung ba chi nhánh**, đơn giản hơn nhiều; chỉ làm giá riêng khi chủ tiệm thật sự cần.

### 4.4 Chống thất thoát

| Hành động | Hiện nay | Đề xuất |
|---|---|---|
| Sửa tồn trực tiếp, nhập CSV sau ngày khai trương | Nhân viên làm ngay | Bỏ; chỉ qua phiếu kiểm kê. CSV chỉ dùng cho tồn đầu kỳ |
| Kiểm kê lệch | Tự duyệt ≤ 20 cái mỗi phiếu | Tự duyệt khi **tổng lệch trong ngày của chi nhánh** dưới ngưỡng tiền (gợi ý ฿300) |
| Ghi hỏng | Không giới hạn | Bắt buộc lý do; vượt ngưỡng tiền thì cần ảnh và người duyệt |
| Tắt theo dõi tồn | Nhân viên kho, không nhật ký | Chỉ quản lý, có nhật ký, tồn phải bằng 0 |
| Gửi và nhận hàng | Một người làm được cả hai | Hai người khác nhau. Nếu buộc phải làm thay thì chủ tiệm nhận tin |
| Mất dọc đường | Ghi xong là đóng | Mở thành việc cần xử lý, phải có kết luận |
| Kiểm kê | Đếm mọi món một lần | Mỗi ngày 5–8 món: món giá trị cao và món hay lệch đếm thường hơn |

### 4.5 Bảng điều hành (số minh hoạ)

**Toàn chuỗi:** một dòng một chi nhánh, chọn hôm nay / 7 ngày / 30 ngày, so với kỳ trước.

| Chi nhánh | Doanh thu | Online | Quầy | Lệch tiền | Hỏng | Mất chưa rõ | Mất / doanh thu | Chốt ngày |
|---|--:|--:|--:|--:|--:|--:|--:|---|
| ศรีณรงค์ | 31,000 | 12,400 | 18,600 | 0 | 620 | 0 | 0% | ✓ 20:10 |
| แจ้งสนิท | 17,500 | 3,200 | 14,300 | −170 | 310 | 255 | **1.5%** | ✓ 19:45 |
| บุ่งหวาย | 10,500 | 1,500 | 9,000 | −40 | 90 | 60 | 0.6% | **chưa chốt** |
| **Cộng** | **59,000** | **17,100** | **41,900** | **−210** | **1,020** | **315** | **0.5%** | |

**Bấm vào một chi nhánh:** doanh thu theo ngày và kênh; món bán chạy, bán chậm, sắp hết; dòng chảy hàng (đầu kỳ + nhận − bán − hỏng − chuyển = phải có, so với đếm được); lệch tiền theo ngày; phiếu đang chờ; ai đã điều chỉnh gì.

**Nguyên tắc số liệu:**
- Doanh thu tính theo ngày nhận tiền, **trừ đơn huỷ và hoàn tiền**, tách riêng phí giao hàng.
- Online tính cho chi nhánh xuất hàng.
- Mỗi con số bấm vào được để xem các dòng tạo ra nó.
- Quản lý chi nhánh chỉ thấy nơi mình phụ trách, kể cả đơn hàng và ô việc cần làm.

## 5. Dữ liệu thay đổi thế nào

| Phần | Thay đổi |
|---|---|
| Sổ kho, phiếu kho, giữ hàng, hàm tính giá | **Giữ nguyên** |
| Đơn hàng | Thêm kênh bán, người bán, giá vốn lúc bán, số tiền đã hoàn |
| Chốt ngày | Mới: phiếu theo chi nhánh và ngày, tiền mặt, chuyển khoản, chênh lệch |
| Sản phẩm | Thêm trạng thái nháp / bán / tạm ngưng / ngừng |
| Khuyến mãi | Thêm phạm vi cỡ, chi nhánh, kênh |
| Giá vốn | Bình quân gia quyền từ phiếu nhập, chỉ chủ tiệm và quản lý chung thấy |
| Yêu cầu duyệt | Mới: một hàng đợi chung cho kiểm kê, ghi hỏng, giảm giá dưới vốn |

Thành phẩm và nguyên liệu đang có hai sổ kho song song gần giống nhau. Gộp lại sẽ gọn hơn, nhưng rủi ro cao và chủ tiệm không thấy khác biệt, nên **không đề xuất** gộp lúc này.

## 6. Thứ tự đề xuất

| Đợt | Nội dung | Cỡ | Vì sao ở vị trí này |
|---|---|---|---|
| **0. Vá lỗ hổng** | S1, L1–L5, L7, L8, S4; bắt đầu nhập giá vốn trên phiếu nhập | Nhỏ | Đang sai hoặc đang hở. Giá vốn cần tích luỹ sớm |
| **1. Chốt ngày** | 4.2 cách A, tạo đơn hộ khách, L6, S2 | Vừa | Không có tiền bán quầy thì bảng điều hành thiếu một nửa |
| **2. Bảng điều hành** | 4.5, hàng đợi duyệt, tin tóm tắt mỗi tối qua LINE cho chủ tiệm | Vừa | Dùng số liệu của đợt 1 |
| **3. Luồng sản phẩm và giảm giá** | 4.1, 4.3 | Vừa | Tiết kiệm công, ít rủi ro mất tiền hơn |
| **4. Hàng tươi** | Hạn dùng theo lô, gợi ý số cần gửi chi nhánh, bán gấp hàng sắp hết hạn | Lớn | Cần vài tuần số liệu bán thật |

Màn hình bán hàng tại quầy (cách B) quyết định sau đợt 1, khi đã biết lệch bao nhiêu và quầy có đủ người bấm không.

## 7. Cần chủ tiệm trả lời

1. Hiện mỗi quầy ghi bán hàng bằng gì: sổ tay, máy tính tiền, hay không ghi? *(quyết định cách A, B hay C)*
2. Giá tại quầy có giống online không? Khuyến mãi online có áp dụng tại quầy không?
3. Lệch tối đa bao nhiêu tiền một ngày thì nhân viên được tự duyệt? *(gợi ý ฿300)*
4. Món nào làm theo đơn, không cần đếm tồn?
5. Ai được xem giá vốn và lãi?
