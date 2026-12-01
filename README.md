# Web Nghe Nhạc VipPro — 3D VHS Album Room

[![Open in GitHub Codespaces](https://github.com/codespaces/badge.svg)](https://codespaces.new/Thinh5805/web-nghe-nh-c-vippro?quickstart=1)

Dự án web nghe nhạc tương tác 3D lấy cảm hứng từ không gian phòng đêm mưa Berlin thập niên 90 (`felixrieseberg.com`), kết hợp **Three.js + GLSL Shaders + Web Audio API**, khung ảnh cá nhân treo tường và đầu phát băng **VHS Album** trực tiếp trên màn hình TV CRT.

---

## Chạy trực tiếp ngay trên GitHub (2 cách)

### Cách 1: Mở trang web chạy trực tiếp qua GitHub Pages (Không cần cài đặt)
- **Link trực tiếp:** **https://thinh5805.github.io/web-nghe-nh-c-vippro/**
- *(Lưu ý lần đầu: Trên trang GitHub repo, vào mục **Settings** → **Pages** → tại mục **Build and deployment / Source**, chọn **GitHub Actions**. Workflow tự động xuất toàn bộ giao diện 3D, khung ảnh và 46 bài hát lên link trên).*

### Cách 2: Sửa & chạy code trực tiếp trên trình duyệt bằng GitHub Codespaces
- Bấm nút **`<> Code`** màu xanh trên GitHub → chọn tab **`Codespaces`** → bấm **`Create codespace on main`** (hoặc bấm nút **Open in GitHub Codespaces** ở đầu trang này).
- Codespaces sẽ tự động chạy `npm install`, khởi động `npm run dev` và bật sẵn cửa sổ Preview trực tiếp ngay trong trình duyệt.

---

## Tính năng chính

- **Khay băng VHS 3D tự động nhận diện Album (`nhạc/` & `.audio-cache/`):**
  - Có sẵn 2 cuộn băng VHS: **`HVL` — RPT MCK** (30 bài) và **`L2K` — Low G** (16 bài), tự động hiển thị ảnh bìa gốc và danh sách bài hát trên vỏ băng VHS 3D lẫn màn hình TV.
  - Tự động giải mã định dạng **Apple Lossless (`ALAC`)** sang **`AAC 256kbps`** bằng FFmpeg để phát mượt trên mọi trình duyệt.
- **Màn hình TV CRT 4 kênh tương tác trực tiếp:**
  - **CH 1 (`Album VHS`):** Ấn vào cuộn băng bên cạnh TV để nạp băng vào đầu VCR, phát tự động liên tiếp từ trên xuống dưới hoặc nhấp chuột chọn bài bất kỳ / lăn chuột cuộn danh sách ngay trên mặt kính TV.
  - **CH 2 (`Berlin Meteo`):** Radar thời tiết đêm mưa Berlin.
  - **CH 3 (`Teletext 100 Nightfax`):** Báo điện tử Teletext cổ điển (`P100`–`P106`).
  - **CH 4 (`Penguin Trek '94`):** Mini-game điều khiển chim cánh cụt vượt chướng ngại vật trên TV.
- **Khung ảnh treo tường cá nhân (`ảnh/`):** Tự động nạp ảnh lên khung gỗ có đèn soi tranh ấm áp; nhấp vào khung ảnh để phóng cận cảnh.

## Chạy trên máy cá nhân (Local)

```bash
npm install
npm run dev
```

Mở trình duyệt tại `http://localhost:5173/`.
