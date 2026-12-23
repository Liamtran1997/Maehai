# Kế hoạch: bản tiếng Anh cho shop (giai đoạn 1)

> **Cho AI thực hiện:** dùng superpowers:executing-plans, làm lần lượt từng việc, đánh dấu `- [x]` khi xong.

**Mục tiêu:** khách xem và đặt hàng bằng tiếng Anh ở `/en`; tiếng Thái vẫn là mặc định và không đổi địa chỉ.

**Cách làm:** trang shop chuyển vào `app/[lang]/`. Middleware viết lại `/x` thành `/th/x` ở bên trong, `/en/x` đi thẳng. Chữ nằm trong từ điển TypeScript. API nhận `X-Language: en` và chọn trường `*_en`, trống thì lùi về tiếng Thái.

**Công nghệ:** Django 5 + Ninja, Next.js 15, React 18. Không thêm thư viện.

**Trạng thái:** đã xong 23/12/2026. Bộ e2e đã viết nhưng chưa chạy được trên máy phát triển (thiếu Chromium); các luồng đó đã thử tay trên bản production.

**Spec:** [docs/specs/english.md](../specs/english.md)

## Ràng buộc chung

- Không có `X-Language: en` thì mọi phản hồi API giống hệt trước. Không đọc `Accept-Language`.
- Nội dung lưu vào database (đơn hàng, sự kiện, LINE, nhật ký) luôn là tiếng Thái.
- API quản trị luôn trả cả hai trường gốc, không thay tiếng Thái bằng tiếng Anh, để không lưu nhầm.
- Tên cửa hàng: **Mae Hai Moo Yo**. Tiền là baht, ngày bản tiếng Anh dùng năm dương lịch.

## Điểm dễ sai cần có kiểm tra

1. `/en/orders/<số>` không được để lộ số đơn trong thống kê.
2. Giỏ hàng thêm bằng tiếng Thái rồi đổi sang tiếng Anh: tên phải đổi theo, số lượng giữ nguyên.
3. Đặt hàng bằng tiếng Anh: đơn vẫn lưu tên tiếng Thái cho cửa hàng.
4. Ẩn/hiện danh mục hoặc sản phẩm trong quản trị không được xoá phần tiếng Anh.
5. Đổi ngôn ngữ ở trang đơn hàng phải giữ mã `?t=`; nút chiến dịch phải ở lại bản tiếng Anh.

## Việc 1: API

**File:** `maehai/core/i18n.py` (mới), `config/settings.py`, `config/api.py`, model + migration của `catalog`, `cms`, `inventory`, `shipping`; các API công khai; `tests/test_english.py` (mới).

**Giao diện:** `is_english() -> bool`, `tr(text, **values) -> str`, `localized(obj, field) -> str`, `LanguageMiddleware`.

- [x] Viết `tests/test_english.py`: mặc định Thái; header `en` trả tên, danh mục, cỡ, cách nhận hàng tiếng Anh; ô trống lùi về Thái; `Accept-Language: en` bị bỏ qua; lỗi thường và lỗi có số được dịch; tìm bằng tên tiếng Anh; đơn lưu tiếng Thái nhưng hiện tiếng Anh; API quản trị trả nguyên hai trường; `clean_path("/en/orders/MH-1")` che số đơn; nút chiến dịch `?lang=en`.
- [x] Thêm trường `*_en`, middleware, bảng dịch, sửa serializer. Lỗi `HttpError` dịch ở một chỗ trong `config/api.py`; câu có giá trị chèn vào dùng `tr()` tại chỗ.
- [x] `uv run pytest`, `ruff check`, `makemigrations --check`, `pnpm gen:api`.

## Việc 2: Shop

**File:** `src/middleware.ts`, `src/i18n/{index,context,ui,pages}`, chuyển trang vào `src/app/[lang]/`, `components/LangSwitch.tsx`, `packages/ui` (nhãn truyền vào được).

**Giao diện:** `type Lang = "th" | "en"`, `href(lang, path)`, `shopPath(pathname)`, `useLang()`, `useUi()`, `ui(lang)`, `pages(lang)`, `formatDate(d, lang)`.

- [x] Từ điển `en` có kiểu `typeof th`, thiếu câu nào thì không build được.
- [x] Nút `TH | EN` giữ trang, tham số và giỏ hàng. `lang`, tiêu đề và `hreflang` theo từng bản (địa chỉ gốc lấy từ `NEXT_PUBLIC_SITE_URL`).
- [x] Điều khoản và chính sách: khung tiếng Anh, nội dung tiếng Thái có `lang="th"`, ghi chú ở trang đó và ở bước thanh toán.
- [x] `pnpm typecheck`, build, thêm test vào `e2e/tests/english.spec.ts`.

## Việc 3: Ô nhập trong quản trị

- [x] Sản phẩm (kể cả cỡ), danh mục, khuyến mãi, chiến dịch. Chi nhánh và cách nhận hàng chưa có màn hình sửa tên nên điền bằng lệnh ở việc 4.

## Việc 4: Bản dịch nháp

- [x] `apps/api/data/english.json` và lệnh `manage.py fill_english` (chỉ điền ô trống, chạy lại không đổi gì, có `--dry-run`). Test: không ghi đè ô đã có chữ.

## Việc 5: Kiểm tra và bàn giao

- [x] Trình duyệt: đặt đơn trọn luồng ở bản tiếng Anh, xem lại bản tiếng Thái, trên điện thoại và máy tính.
- [x] Cập nhật spec, `product-management.md`, nhật ký thay đổi, `deploy/README.md`. Commit và push.
