# Tỉnh, huyện, xã và mã bưu điện

- Nguồn: [thailand-geography-json](https://github.com/thailand-geography-data/thailand-geography-json), giấy phép MIT ([LICENSE](LICENSE)).
- Bản đang dùng: commit `4ae194fbedf8738fa7550e8370ee169600f0896e`, tải ngày 25/12/2026.
- `areas.json` là bản rút gọn, không sửa tay. Cập nhật: tải `provinces.json`, `districts.json`, `subdistricts.json` vào một thư mục rồi trong `apps/api`:
  1. `uv run python manage.py check_areas <thư mục>` để xem khác gì. Đối chiếu chỗ đổi mã bưu điện với Bưu điện Thái Lan.
  2. `uv run python manage.py import_areas <thư mục>`, chạy test, sửa số commit ở trên rồi commit.
- Mỗi tháng GitHub Actions tự so và báo bằng issue ([operations.md](../../../../docs/specs/operations.md), mục 5).
