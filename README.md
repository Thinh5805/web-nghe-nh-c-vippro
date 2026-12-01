# Web Nghe Nhạc VipPro — 3D VHS Album Room

Dự án web nghe nhạc tương tác 3D lấy cảm hứng từ không gian phòng đêm mưa Berlin thập niên 90 (`felixrieseberg.com`), kết hợp **Three.js + GLSL Shaders + Web Audio API**, khung ảnh cá nhân treo tường và đầu phát băng **VHS Album** trực tiếp trên màn hình TV CRT.

## Tính năng chính

- **Khay băng VHS 3D tự động nhận diện Album (`nhạc/` & `.audio-cache/`):**
  - Tự động quét các album nhạc (gồm sẵn **`HVL` — RPT MCK** 30 bài và **`L2K` — Low G** 16 bài), trích xuất tên bài hát, nghệ sĩ và ảnh bìa gốc để hiển thị lên vỏ băng VHS 3D và màn hình TV.
  - Hỗ trợ tự động giải mã định dạng **Apple Lossless (`ALAC`)** sang **`AAC 256kbps`** bằng FFmpeg để phát mượt và tua tức thì trên mọi trình duyệt Windows/macOS.
- **Màn hình TV CRT 4 kênh tương tác trực tiếp:**
  - **CH 1 (`Album VHS`):** Ấn vào cuộn băng bên cạnh TV để nạp băng vào đầu VCR, xem ảnh bìa + danh sách bài hát trên TV, **phát tự động từ trên xuống dưới** hoặc **nhấp chuột chọn bất kỳ bài nào / lăn chuột cuộn danh sách** ngay trên mặt kính TV.
  - **CH 2 (`Berlin Meteo`):** Radar thời tiết đêm mưa Berlin.
  - **CH 3 (`Teletext 100 Nightfax`):** Báo điện tử Teletext cổ điển (`P100`–`P106`).
  - **CH 4 (`Penguin Trek '94`):** Mini-game điều khiển chim cánh cụt vượt chướng ngại vật trên TV.
- **Khung ảnh treo tường cá nhân (`ảnh/`):** Tự động nạp ảnh từ thư mục `ảnh/` lên khung gỗ có đèn soi tranh ấm áp; nhấp vào khung ảnh để phóng cận cảnh hoặc chuyển qua lại giữa nhiều ảnh.
- **Hệ thống âm thanh Web Audio & tiếng động cơ khí:** Đèn VU nhảy theo phổ nhạc thực, ánh sáng phòng đổi màu theo album & nhịp bass, tiếng mưa rơi trên kính cửa sổ (thay đổi khi hé cửa sổ 3D), 3 bản nhạc nền synth thủ tục, máy tính `FELIX-BASIC 1.10` và chế độ `HI-FI / LO-FI / AUTO`.

## Cài đặt & Chạy dự án

```bash
npm install
npm run dev
```

Mở trình duyệt tại `http://localhost:5173/`.
