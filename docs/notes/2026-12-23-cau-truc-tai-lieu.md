# Cấu trúc tài liệu theo superpowers

**Bối cảnh:** repo có `docs/specs/` nhưng chưa có chỗ cho kế hoạch, ghi chú và nhật ký thay đổi.

**Quyết định:** dùng quy trình của superpowers (spec → kế hoạch → làm), nhưng lưu vào `docs/specs/` và `docs/plans/` thay cho `docs/superpowers/` mặc định.

**Lý do:** code, test và tài liệu triển khai đã trỏ tới `docs/specs/`. Để mặc định thì spec sẽ nằm ở hai nơi. Superpowers cho phép quy ước của dự án thay đường dẫn mặc định; quy ước đó nằm trong `AGENTS.md`.

**Lưu ý:**
- Superpowers không có sẵn nhật ký thay đổi hay thư mục ghi chú. `changelog.md` và `notes/` là quy ước riêng của dự án.
- Plugin được cài theo từng người, không đi kèm repo. Người không có plugin vẫn theo được quy ước trong `docs/README.md`.
