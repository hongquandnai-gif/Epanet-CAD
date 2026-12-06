# EpanetCAD 2.3 — Plugin Thủy Lực Chạy Trực Tiếp Trong AutoCAD

Plugin tích hợp trực tiếp lõi tính toán **OWA-EPANET 2.3 (`epanet2.dll`)** vào **AutoCAD 2021–2024 (.NET 4.8)** và **AutoCAD 2025+ (.NET 8)** với giao diện WPF nền tối hiện đại, tab Ribbon riêng và bộ lệnh CAD đầy đủ.

## Yêu cầu biên dịch trên Windows
1. **Visual Studio 2022** (chọn workload *Desktop development with C++* và *.NET desktop development*) + **CMake**
2. **AutoCAD 2021–2026** đã cài đặt trên máy

## Biên dịch & Cài đặt nhanh (3 bước)
1. Mở **Developer Command Prompt for VS 2022** tại thư mục `autocad-plugin/`.
2. Thiết lập đường dẫn AutoCAD (nếu khác mặc định):
   ```bat
   set ACAD_DIR=C:\Program Files\Autodesk\AutoCAD 2025
   build-plugin.bat
   ```
3. Sao chép thư mục `dist\EpanetAutoCAD.bundle` vào:
   ```
   %APPDATA%\Autodesk\ApplicationPlugins\EpanetAutoCAD.bundle
   ```
   Khởi động lại AutoCAD — tab **EPANET 2.3** sẽ tự động xuất hiện trên Ribbon!
   *(Hoặc dùng lệnh `NETLOAD` và chọn `EpanetAutoCAD.dll`.)*

## Danh sách lệnh AutoCAD
- `EPANET_UI` — Mở bảng điều khiển thủy lực dockable (WPF PaletteSet)
- `EPANET_CONVERT` — Chọn các đường Line/Polyline CAD và tự động chuyển thành mạng EPANET
- `EPANET_RUN` — Chạy mô phỏng thủy lực & chất lượng nước bằng lõi OWA-EPANET 2.3
- `EPANET_COLOR` — Tô màu TrueColor (Áp lực, Vận tốc, Lưu lượng, Clo dư) & gán nhãn trực tiếp lên bản vẽ DWG
- `EPANET_PROFILE` — Vẽ trắc dọc cốt mặt đất và đường cột áp thủy lực (HGL) trong ModelSpace
- `EPANET_EXPORT` — Xuất mô hình mạng ra chuẩn `.INP` EPANET
- `EPANET_CSV` — Xuất bảng kết quả Nút & Ống ra file `.CSV` mở bằng Excel
