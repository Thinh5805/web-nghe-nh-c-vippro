# Web Nghe Nhạc VipPro — 3D VHS Album Room

Dự án web nghe nhạc tương tác 3D lấy cảm hứng từ không gian phòng đêm mưa Berlin thập niên 90 (`felixrieseberg.com`), kết hợp **Three.js + GLSL Shaders + Web Audio API** và đầu phát băng **VHS Album** trực tiếp trên màn hình TV CRT.

## Tính năng nổi bật

- **Khay băng VHS 3D tự động nhận diện Album (`nhạc/`):** Tự động quét mọi thư mục album trong `nhạc/`, trích xuất tên bài hát, nghệ sĩ và ảnh bìa gốc nhúng trong file `.m4a` để hiển thị trực tiếp lên vỏ băng VHS 3D và màn hình TV.
- **Màn hình TV CRT tương tác trực tiếp:**
  - **CH 1 (`Album VHS`):** Ấn vào cuộn băng bên cạnh TV để nạp băng vào đầu VCR, hiển thị ảnh bìa, tên album và danh sách bài hát trên màn hình TV. Hỗ trợ **tự động phát liên tiếp từ trên xuống dưới** hoặc **nhấp chuột chọn bài bất kỳ / lăn chuột cuộn danh sách** ngay trên mặt kính TV.
  - **CH 2 (`Berlin Meteo`):** Radar mưa đêm Berlin.
  - **CH 3 (`Teletext 100 Nightfax`):** Báo điện tử Teletext cổ điển (`P100`–`P106`).
  - **CH 4 (`Penguin Trek '94`):** Mini-game điều khiển chim cánh cụt vượt chướng ngại vật ngay trên TV.
- **Hệ thống âm thanh Web Audio & tiếng động cơ khí:**
  - Phân tích phổ âm thanh thời gian thực (`AnalyserNode`) đồng bộ cột đèn VU trên dàn Hi-Fi, TV CRT và ánh sáng hắt phòng theo nhịp bass.
  - Tiếng mưa rơi trên kính cửa sổ (thay đổi độ mở âm thanh khi hé cửa sổ 3D), 3 bản nhạc nền synth thủ tục (`Deep Field` C#m 34.6Hz, `Late Shift`, `Encounters`), cùng đầy đủ tiếng cơ khí nạp/nhả băng VCR, xoay kênh TV, dây kéo đèn bàn và bàn phím cơ.
- **Máy tính cổ `FELIX-BASIC 1.10`:** Nhấp vào màn hình góc bàn để gõ lệnh (`HELP`, `FILES`, `ABOUT`, `SNAKE`, `PENGUIN`, `AMBER`).
- **Chuyển đổi chế độ `HI-FI / LO-FI / AUTO`:** Linh hoạt giữa không gian 3D đầy đủ và giao diện văn bản nhẹ nhàng.

## Cài đặt & Chạy dự án

```bash
npm install
npm run dev
```

Mở trình duyệt tại `http://localhost:5173/`.

Để thêm album mới, chỉ cần chép hoặc tạo liên kết thư mục chứa các file nhạc (`.m4a`, `.mp3`, `.flac`, `.wav`, `.ogg`) vào bên trong thư mục `nhạc/` rồi tải lại trang.
