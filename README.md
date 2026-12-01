# Web Nghe Nhạc VipPro — 3D VHS Music Room

[![Open in GitHub Codespaces](https://github.com/codespaces/badge.svg)](https://codespaces.new/Thinh5805/web-nghe-nh-c-vippro?quickstart=1)

Không gian phòng nghe nhạc đêm mưa 3D tương tác (kết hợp **Three.js + GLSL Rain Shaders + Web Audio API**), được sáng tạo và phát triển bởi **buithinh** (`Instagram: @thinhh.25`).

---

## Truy cập & Chạy trực tiếp trên GitHub

- **Mở trực tiếp trên trình duyệt (Desktop & Mobile):**
  👉 **https://thinh5805.github.io/web-nghe-nh-c-vippro/**
- **Chạy môi trường code trực tiếp trên GitHub Codespaces:**
  Bấm nút **`Open in GitHub Codespaces`** phía trên (hoặc **`<> Code` → `Codespaces` → `Create codespace on main`**).

---

## Tính năng nổi bật

- **3 Đĩa nhạc tích hợp sẵn (62 bài hát kèm ảnh bìa gốc riêng từng bài):**
  - **`DISC-01: Hôm nay nghe gì`** (16 bài — hiển thị chuẩn xác ảnh bìa gốc nhúng riêng của từng bài hát/nghệ sĩ)
  - **`DISC-02: HVL` — RPT MCK** (30 bài)
  - **`DISC-03: L2K` — Low G** (16 bài)
- **Màn hình TV CRT Nghe Nhạc chuyên dụng:**
  - Nút nguồn **Bật / Tắt TV (`⏻`)** và phát nhạc tự động liên tiếp từ trên xuống dưới.
  - **Tìm kiếm bài hát trực tiếp trên TV (`🔍`):** Hỗ trợ gõ tiếng Việt có dấu hoặc không dấu để lọc bài hát/ca sĩ xuyên suốt cả 3 đĩa nhạc.
  - **Mũi tên Lên / Xuống (`▲ / ▼`):** Hỗ trợ phím `↑ / ↓` + `Enter`, nút bấm trên TV hoặc vuốt ngón tay cuộn danh sách trên điện thoại.
- **Không gian 3D & Âm thanh sống động:**
  - Cửa sổ mưa rơi bằng GLSL shader (có thể hé mở cửa sổ để nghe rõ tiếng mưa), đèn bàn dây kéo đồng, dàn Hi-Fi nhảy đèn VU theo nhịp nhạc thực, khung ảnh treo tường cá nhân (`ảnh/`) và màn hình thông tin tác giả góc phải.
  - Tối ưu đầy đủ cho **Mobile (iOS / Android)** với camera tự động căn khung dọc, thao tác vuốt cảm ứng và điều khiển nhạc ngoài màn hình khóa (`MediaSession`).

---

## Chạy trên máy cá nhân (Local)

```bash
npm install
npm run dev
```

Mở trình duyệt tại `http://localhost:5173/`.
