# Tiểu Vương Quốc Phước Tân — Đấu Trường Tiếng Anh 6

Ứng dụng web học tập gamified theo chương trình **Tiếng Anh lớp 6 (Global Success)** dành cho **Trường THCS Phước Tân**, thiết kế theo phong cách **16-bit Pixel RPG** tiếng Việt. Học sinh hóa thân thành hiệp sĩ chinh phục các ải platformer 2D để luyện từ vựng – ngữ pháp, còn giáo viên có thể tổ chức thi đua trên lớp theo thời gian thực.

### Truy cập trực tiếp (Live)
- **Cổng Học sinh**: https://web-production-f4114d42.up.railway.app
- **Bảng Vàng Hoàng Gia**: https://web-production-f4114d42.up.railway.app/leaderboard
- **Cổng Giáo Viên**: https://web-production-f4114d42.up.railway.app/teacher
- **Mã nguồn GitHub**: https://github.com/hienpham0344/learning-english-kingdom

---

## Tính năng chính

### Dành cho Học sinh (`/`)
- **Cổng Hội Hiệp Sĩ**: Vào lớp nhanh chỉ với tên hiệp sĩ (tự động chống trùng tên trong ca học) và chọn 1 trong 6 nhân vật pixel (`Kỵ Sĩ Áo Lam`, `Pháp Sư Sao Đêm`, `Cung Thủ Rừng Xanh`, `Giả Kim Mèo Nhỏ`, `Thánh Kỵ Sĩ Rồng`, `Học Giả Hoàng Kim`).
- **Bản Đồ Chọn Ải**: Gồm 6 ải mặc định bám sát chương trình Tiếng Anh 6 (*Unit 1: My New School*, *Unit 2: My House*, *Unit 3: My Friends*, *Hang Rồng: Thì Hiện Tại Đơn*, *Tháp Sét: Thì Hiện Tại Tiếp Diễn*, *Đấu Trường Hoàng Gia Tổng Hợp*) kèm bảng xếp hạng nhanh Top 3.
- **Đấu Trường Platformer 2D**:
  - Chạy trực tiếp trên HTML5 Canvas, hỗ trợ bàn phím lẫn Touch Gamepad trên điện thoại/máy tính bảng.
  - Hỗ trợ 3 dạng câu hỏi: **Trắc nghiệm** (`multiple_choice`), **Điền từ / Ghép chữ** (`fill_blank`), và **Sắp xếp câu** (`word_order`).
  - Chuẩn hóa đáp án thân thiện với bộ gõ Unikey/Telex, đọc phát âm tiếng Anh qua Web Speech API (`en-US`), hiệu ứng âm thanh 8-bit qua WebAudio.
  - Chấm điểm phía máy chủ (`server-authoritative`) với 5 tim, chuỗi combo, đánh giá 1–3 sao và cơ chế chống cày điểm (`best_score`).
- **Trợ Giảng AI**: Khi trả lời sai, học sinh nhận giải thích ngắn gọn bằng tiếng Việt (Gemini hoặc OpenAI-compatible, có bộ nhớ đệm PostgreSQL `ai_explanation_cache` và bộ giải thích dự phòng khi không cấu hình API key).

### Bảng Vàng Hoàng Gia (`/leaderboard`)
- Tự động cập nhật bảng xếp hạng theo thời gian thực (chu kỳ 3 giây), hiển thị Podium Top 3 và danh sách toàn lớp.
- Tích hợp **mã QR vào lớp** (`ClassroomQrModal`) để chiếu lên màn hình lớp học.
- Hệ thống 6 cấp bậc hoàng gia: *Quốc Vương* (#1), *Tể Tướng* (#2–3), *Đại Tướng Quân* (#4–6), *Hiệp Sĩ Hoàng Gia* (≥ 1.200đ), *Học Giả Tập Sự* (≥ 400đ), *Dân Thường* (< 400đ).

### Cổng Giáo Viên (`/teacher`)
- Xác thực bằng mã PIN (cookie `HttpOnly` ký HMAC-SHA256 thời hạn 7 ngày, mặc định `2026`).
- **Ngân hàng đề**: Tạo/sửa/ẩn-hiện ải và câu hỏi; nhập câu hỏi hàng loạt từ văn bản Word, Excel (CSV/TSV) hoặc JSON có xem trước trực tiếp.
- **Soạn ải với AI**: Sinh ải mới kèm 3–15 câu hỏi chuẩn lớp 6 từ chủ đề yêu cầu (có bộ đề dự phòng theo chủ đề khi chưa cấu hình API key).
- **Ca học & Điểm**: Đổi tên ca học, xóa điểm ca hiện tại hoặc mở ca học mới cho tiết học tiếp theo.
- **Trợ giảng & PIN**: Tùy chỉnh tên/lời chào NPC, đổi mã PIN giáo viên và cấu hình AI Provider/Model ngay trên giao diện.

---

## Công nghệ sử dụng

- **Framework**: Next.js 15 (App Router), React 19, TypeScript 5.8 (strict mode)
- **Giao diện & Đồ họa**: Tailwind CSS v4, HTML5 Canvas 2D, Lucide React, QRCode
- **Âm thanh & Giọng đọc**: WebAudio API (8-bit synth), Web Speech API (`en-US`)
- **Cơ sở dữ liệu**: PostgreSQL qua `@neondatabase/serverless`
- **Kiểm thử**: Vitest 3

---

## Cấu trúc thư mục

```text
.
├── public/
│   ├── sprites/               # Sprite dự phòng (avatars, monsters, npc-teacher)
│   └── world/                 # Sprite tối ưu hóa cho Canvas & UI (actors, monsters)
├── src/
│   ├── app/
│   │   ├── api/               # REST API routes (student, leaderboard, ai, teacher)
│   │   ├── leaderboard/       # Trang Bảng Vàng Hoàng Gia
│   │   ├── teacher/           # Trang Cổng Giáo Viên
│   │   ├── globals.css        # Design tokens & style 16-bit Pixel RPG
│   │   ├── layout.tsx         # Root layout & Google Fonts tiếng Việt
│   │   └── page.tsx           # Cổng học sinh chính
│   ├── components/
│   │   ├── game/              # Cổng vào vương quốc & thanh HUD trên cùng
│   │   ├── layout/            # PageShell, RoyalAppHeader, ModalShell
│   │   ├── leaderboard/       # RoyalLeaderboard & ClassroomQrModal
│   │   ├── npc/               # Hội thoại & hướng dẫn Cô Pháp Sư
│   │   ├── pixel/             # Bộ UI component khung 16-bit (PixelFrame, Button, ...)
│   │   ├── platformer/        # SideScrollerLevel, StageSelectMap, TouchGamepad
│   │   └── teacher/           # Dashboard giáo viên & trình quản lý ngân hàng câu hỏi
│   ├── lib/
│   │   ├── audio/             # Âm thanh 8-bit WebAudio & đọc tiếng Anh TTS (client)
│   │   ├── platformer/        # Engine platformer 2D (physics, camera, render, sprite-cache)
│   │   ├── server/            # DB Neon + auto-seed, auth giáo viên, AI service (server)
│   │   ├── constants.ts       # Hằng số vương quốc, nhân vật, quái vật, cấp bậc
│   │   ├── import-parser.ts   # Bộ phân tích câu hỏi Word/Excel/CSV/TSV/JSON (dùng chung)
│   │   └── ranking.ts         # Chuẩn hóa đáp án, Unikey/Telex, chấm điểm & anti-farm
│   └── types/
│       └── kingdom.ts         # Kiểu dữ liệu TypeScript dùng chung
├── tests/
│   ├── kingdom-backend.test.ts    # Kiểm thử scoring, parser, auth, AI & Neon DB
│   └── platformer-engine.test.ts  # Kiểm thử physics, camera, render & chiến đấu ải
├── .env.example
├── next.config.ts
├── tsconfig.json
└── vitest.config.ts
```

---

## Cài đặt & chạy cục bộ

### 1. Yêu cầu hệ thống
- Node.js `>= 20` và `npm`
- Một cơ sở dữ liệu PostgreSQL (khuyến nghị [Neon](https://neon.tech))

### 2. Clone và cài đặt dependencies

```bash
git clone https://github.com/hienpham0344/learning-english-kingdom.git
cd learning-english-kingdom
npm install
```

### 3. Cấu hình biến môi trường

Sao chép `.env.example` thành `.env.local` và điền thông tin:

```bash
cp .env.example .env.local
```

| Biến môi trường | Bắt buộc | Mặc định | Mô tả |
| :--- | :---: | :--- | :--- |
| `DATABASE_URL` | Có | — | Chuỗi kết nối PostgreSQL (Neon Serverless). |
| `TEACHER_PIN` | Không | `2026` | Mã PIN khởi tạo cho Cổng Giáo Viên (`/teacher`). |
| `TEACHER_SESSION_SECRET` | Khuyến nghị | *(fallback nội bộ)* | Khóa bí mật dùng để ký cookie phiên giáo viên (HMAC-SHA256). |
| `GEMINI_API_KEY` | Không | — | API key Google Gemini để giải thích câu sai & tạo ải bằng AI. |
| `OPENAI_API_KEY` | Không | — | API key OpenAI (hoặc endpoint tương thích OpenAI). |
| `OPENAI_BASE_URL` | Không | `https://api.openai.com/v1` | Base URL tùy chỉnh cho nhà cung cấp tương thích OpenAI. |

> **Khởi tạo cơ sở dữ liệu tự động**: Không cần chạy lệnh migration thủ công. Ở lần truy cập đầu tiên, `ensureSchemaAndSeed()` trong `src/lib/server/db.ts` sẽ tự động tạo đủ 7 bảng (`classroom_sessions`, `kingdom_settings`, `players`, `stages`, `questions`, `stage_progress`, `ai_explanation_cache`) và nạp sẵn 6 ải Tiếng Anh lớp 6 mẫu.

### 4. Khởi chạy môi trường phát triển

```bash
npm run dev
```

Mở trình duyệt tại `http://localhost:3000`:
- Học sinh: `http://localhost:3000/`
- Bảng Vàng: `http://localhost:3000/leaderboard`
- Cổng Giáo Viên: `http://localhost:3000/teacher`

---

## Lệnh hữu ích

```bash
npm run dev        # Chạy server phát triển Next.js
npm run typecheck  # Kiểm tra kiểu TypeScript (tsc --noEmit)
npm test           # Chạy toàn bộ test suite bằng Vitest
npm run build      # Build bản production
npm start          # Khởi chạy bản production sau khi build
```

---

## Tóm tắt API Routes

| Nhóm | Method & Đường dẫn | Chức năng |
| :--- | :--- | :--- |
| **Học sinh / Công khai** | `GET /api/kingdom/state` | Tải ca học hiện tại, cấu hình NPC, danh sách ải đã xuất bản & tiến độ |
| | `POST /api/player/join` | Đăng ký / đổi tên hiệp sĩ và cấp `playerToken` |
| | `GET /api/stages/[stageId]/questions` | Tải bộ câu hỏi của ải (hỗ trợ Đấu Trường Hoàng Gia trộn câu hỏi) |
| | `POST /api/battle/complete` | Chấm bài phía server, cập nhật `best_score`, sao & cấp bậc |
| | `GET /api/leaderboard` | Lấy bảng xếp hạng ca học hiện tại (`no-store`) |
| | `POST /api/ai/explain` | Giải thích đáp án sai (DB cache → Gemini/OpenAI → fallback) |
| **Giáo viên** *(cần phiên PIN)* | `GET \| POST \| DELETE /api/teacher/auth` | Kiểm tra, đăng nhập, đăng xuất Cổng Giáo Viên |
| | `GET \| PATCH /api/teacher/settings` | Xem / cập nhật cấu hình NPC, ca học, mã PIN & AI |
| | `GET \| POST \| DELETE /api/teacher/stages` | Quản lý toàn bộ ải và câu hỏi |
| | `POST /api/teacher/ai-generate` | Sinh ải và câu hỏi mới bằng AI |
| | `POST /api/teacher/import` | Nhập hàng loạt câu hỏi từ Word/Excel/CSV/JSON |
| | `POST /api/teacher/reset-leaderboard` | Xóa điểm ca hiện tại hoặc khởi tạo ca học mới |

---

## Triển khai

Dự án hiện được triển khai trên **Railway** tại https://web-production-f4114d42.up.railway.app (đã cấu hình sẵn `.railwayignore`) và cũng tương thích trực tiếp với **Vercel**:
1. Kết nối repository và cấu hình các biến môi trường tối thiểu (`DATABASE_URL`, `TEACHER_PIN`, `TEACHER_SESSION_SECRET`).
2. Lệnh build: `npm run build` — Lệnh chạy: `npm start`.
