# Tiểu Vương Quốc Phước Tân

[![CI](https://github.com/hienpham0344/learning-english-kingdom/actions/workflows/ci.yml/badge.svg)](https://github.com/hienpham0344/learning-english-kingdom/actions/workflows/ci.yml)
![Next.js 15](https://img.shields.io/badge/Next.js-15-111111)
![React 19](https://img.shields.io/badge/React-19-087ea4)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6)
![Node.js](https://img.shields.io/badge/Node.js-%3E%3D22.12.0-387a36)
![Neon](https://img.shields.io/badge/Neon-Postgres-00685e)

**Đấu trường Tiếng Anh 6** giúp giáo viên tổ chức giờ ôn tập theo chương trình Global Success. Học sinh vượt ải trên Canvas 2D, nhận giải thích bằng tiếng Việt sau câu sai và theo dõi thứ hạng của ca học.

[Chơi bản demo](https://web-production-f4114d42.up.railway.app) · [Teacher Portal](https://web-production-f4114d42.up.railway.app/teacher) · [Bảng xếp hạng](https://web-production-f4114d42.up.railway.app/leaderboard)

Mỗi database phục vụ **một workspace lớp học**. Các ca dùng chung kho đề, cấu hình NPC và PIN giáo viên. Mỗi ca có danh sách người chơi, tiến độ và bảng điểm riêng. Tại một thời điểm, `kingdom_settings.active_session_id` xác định ca đang mở.

## Tính năng

- **Game 16-bit** dùng Canvas 2D cho màn chơi cuộn ngang. Học sinh chọn nhân vật, vượt thử thách và đấu boss. Server chấm lại câu trả lời và giữ điểm cao nhất từng ải để tránh cộng dồn khi chơi lại.
- **Teacher Portal** cho phép tạo, sửa, ẩn và xuất bản ải, quản lý câu hỏi, nhập đề từ văn bản Word, bảng Excel dạng TSV hoặc JSON, đổi PIN và tùy chỉnh NPC.
- **AI Tutor** giải thích lỗi bằng tiếng Việt, lưu phản hồi theo câu hỏi và đáp án sai đã chuẩn hóa. Khi sửa câu hỏi, hệ thống xóa cache liên quan trong cùng câu lệnh SQL.
- **Stage Generator** nhận chủ đề, từ vựng và loại bài để soạn 3–15 câu. Khi thiếu khóa hoặc provider gặp lỗi, bộ tạo offline chọn câu theo quy tắc cố định từ dữ liệu mẫu và từ vựng đầu vào. Chế độ offline của AI vẫn cần Postgres để lưu ải và điểm.
- **Ca học và Leaderboard** hỗ trợ mở ca mới hoặc xóa điểm ca hiện tại. Khi bằng điểm, hệ thống ưu tiên số ải đã vượt, thời gian cập nhật sớm hơn rồi đến ID người chơi.

| Loại câu hỏi | Cách làm bài |
| --- | --- |
| `multiple_choice` | Chọn đáp án đúng trong 2–4 lựa chọn. |
| `fill_blank` | Ghép các ô chữ cái để điền từ còn thiếu. |
| `word_order` | Sắp xếp các từ thành câu đúng. |
| `typing` | Gõ đáp án chính hoặc một trong tối đa 10 `acceptedAnswers`. Hệ thống chuẩn hóa Unicode, hoa thường, dấu nháy và khoảng trắng, giữ dấu thanh và dấu câu. |

## Kiến trúc

```mermaid
flowchart LR
  Client["Client 2D Game & Teacher Portal"] --> API["Next.js API Controllers"]
  API --> Services["Domain Services"]
  Services --> Repos["SQL Repositories"]
  Repos --> DB[("Neon Serverless Postgres hoặc PostgreSQL cục bộ")]
  Services --> AI["Multi-Provider AI & Offline Fallback"]
  AI --> Providers["Gemini / OpenAI-compatible"]
  AI --> Data["Local question banks"]
  AI --> Repos
```

Route Handler xử lý HTTP, xác thực và chuyển dữ liệu sang service. Service điều phối nghiệp vụ. Repository thực thi SQL có tham số và mapper chuyển các cột SQL sang kiểu dữ liệu của ứng dụng. DDL và seed nằm riêng trong `src/server/db`. Dữ liệu mẫu thuần được dùng chung cho seed và AI offline.

```text
.
├── .github/workflows/ci.yml
├── .env.example
├── next.config.ts
├── railway.json
├── public/                         # Sprite và tài nguyên tĩnh
├── scripts/                        # Công cụ sinh sprite-sheet pixel art
├── src/
│   ├── app/
│   │   ├── api/                    # 13 Route Handler
│   │   ├── teacher/                # Teacher Portal
│   │   ├── leaderboard/            # Bảng điểm ca hiện tại
│   │   └── page.tsx                # Game
│   ├── components/                 # UI, Canvas, NPC và các tab giáo viên
│   ├── config/app.ts               # Tên dịch vụ và môi trường mặc định
│   ├── lib/                        # Platformer, audio, chấm điểm, import, validation
│   ├── server/
│   │   ├── config/                 # Zod env và metadata Railway
│   │   ├── db/                     # Neon client, pg.Pool, schema, seed, bootstrap
│   │   ├── data/                   # Seed stages và ngân hàng câu offline
│   │   ├── auth/                   # HMAC session, cookie, teacher guard
│   │   ├── ai/                     # Provider, chuẩn hóa, giải thích và tạo đề
│   │   ├── http/                   # JSON, ApiError và response
│   │   └── modules/
│   │       ├── settings/           # Cấu hình workspace
│   │       ├── kingdom/            # Trạng thái bản đồ
│   │       ├── players/            # Ghi danh và hồ sơ
│   │       ├── stages/             # Vòng đời ải, import và tạo đề
│   │       ├── questions/          # Kho câu hỏi và JSONB
│   │       ├── battle/             # Chấm điểm và tiến độ
│   │       ├── leaderboard/        # Thứ hạng theo ca
│   │       ├── sessions/           # Đổi ca và xóa điểm
│   │       └── explanations/       # Tra cứu câu hỏi và cache AI
│   └── types/kingdom.ts            # Kiểu dữ liệu dùng chung
├── tests/                          # Backend, health, platformer và server/
├── tsconfig.test.json
└── vitest.config.ts
```

## Chạy trên máy cá nhân

Cần Node.js **≥ 22.12.0**, npm và một database Neon Postgres hoặc PostgreSQL cục bộ dành cho phát triển. Từ thư mục gốc của repository, chạy các lệnh sau.

```bash
npm ci
cp .env.example .env.local
```

Điền `DATABASE_URL` trong `.env.local`. Đặt `TEACHER_PIN` trước lần khởi tạo đầu tiên. Tạo `TEACHER_SESSION_SECRET` bằng `openssl rand -hex 32` và lưu giá trị trực tiếp trong cấu hình riêng của môi trường.

- Với Neon, dùng chuỗi kết nối do Neon cung cấp.
- Với PostgreSQL cục bộ, tạo database `learning_kingdom` trước khi chạy ứng dụng. Ví dụ cấu hình là `DATABASE_URL=postgresql://postgres:postgres@localhost:5432/learning_kingdom`. Thay tên người dùng và mật khẩu theo máy của bạn.
- Ứng dụng dùng `pg.Pool` không bật TLS cho `localhost`, `127.0.0.1`, `[::1]` và `host.docker.internal`. Nếu dùng tên máy khác trong mạng nội bộ tin cậy, thêm `?sslmode=disable` để chọn cùng chế độ.

```bash
npm run dev
```

Mở [game](http://localhost:3000), [trang giáo viên](http://localhost:3000/teacher) hoặc [bảng điểm](http://localhost:3000/leaderboard). Dùng `npm run check` để kiểm tra TypeScript và chạy test. Lệnh `npm run build` tạo bản production, `npm start` phục vụ bản đã build.

## Cấu hình môi trường

Xem [.env.example](.env.example). Các nhóm cấu hình được đọc khi cần. Health check hoạt động độc lập với kết nối database và khóa AI.

| Biến | Mặc định | Vai trò |
| --- | --- | --- |
| `DATABASE_URL` | Bắt buộc cho nghiệp vụ có DB | Chuỗi kết nối Neon hoặc PostgreSQL cục bộ. Dùng database riêng cho development, test tích hợp và production. |
| `TEACHER_PIN` | `2026` | Giá trị khởi tạo. PIN đã lưu trong `kingdom_settings` được ưu tiên khi đăng nhập. |
| `TEACHER_SESSION_SECRET` | Dùng `DATABASE_URL` nếu thiếu, sau đó là giá trị dự phòng phát triển | Khóa ký HMAC-SHA256. Đặt khóa ngẫu nhiên riêng cho production, đồng nhất giữa các instance. |
| `GEMINI_API_KEY` | Trống | Khóa Gemini, model mặc định `gemini-2.5-flash`. |
| `OPENAI_API_KEY` | Trống | Khóa OpenAI hoặc dịch vụ tương thích, model mặc định `gpt-4o-mini`. |
| `OPENAI_BASE_URL` | `https://api.openai.com/v1` | Địa chỉ gốc. Adapter nối thêm `/chat/completions`. |
| `NODE_ENV` | Do Next.js quản lý | Quyết định cờ `Secure` của cookie và tên môi trường dự phòng cho health. |
| `RAILWAY_SERVICE_NAME` | `tieu-vuong-quoc-phuoc-tan` | Trường `service` của health. |
| `RAILWAY_ENVIRONMENT_NAME` | `NODE_ENV` rồi `development` | Trường `environment`. |
| `RAILWAY_DEPLOYMENT_ID` | `null` | ID lần triển khai. |
| `RAILWAY_GIT_COMMIT_SHA` | `null` | Commit đang chạy. |
| `RAILWAY_GIT_BRANCH` | `null` | Nhánh triển khai. |

### Thứ tự chọn AI

1. Cấu hình trong `kingdom_settings` được ưu tiên theo từng trường. Khi chỉ định `gemini` hoặc `openai`, hệ thống dùng khóa đã lưu, sau đó tìm khóa môi trường của đúng provider.
2. Với `auto`, nếu có khóa trong DB, hệ thống suy ra provider từ tiền tố khóa, model và endpoint. Nếu không có khóa DB, Gemini được ưu tiên trước OpenAI.
3. Endpoint tùy chỉnh chỉ áp dụng cho OpenAI-compatible. Dùng địa chỉ HTTP(S) hợp lệ, không kèm thông tin đăng nhập, query hoặc fragment. Khi endpoint không hợp lệ, hệ thống từ chối lưu và bỏ qua cuộc gọi đến cấu hình lỗi đã có.
4. Nếu thiếu khóa phù hợp, provider lỗi hoặc hết thời gian chờ, AI Tutor dùng lời giải có sẵn và Stage Generator dùng bộ câu offline. Thời gian chờ lần lượt là 4,5 giây và 12 giây.

**Bảo mật production.** Đổi PIN mặc định, dùng HTTPS và chỉ cấu hình endpoint tin cậy vì endpoint nhận khóa API và nội dung câu hỏi. Không đưa khóa vào biến `NEXT_PUBLIC_*`, Git hoặc log. Cookie `pt_teacher_session` có hạn 7 ngày, dùng `HttpOnly`, `SameSite=Lax` và `Secure` ở production. Đổi PIN hoặc khóa ký sẽ vô hiệu hóa cookie cũ. Hạn chế quyền đọc DB vì PIN và khóa AI lưu trong bảng cấu hình.

## API Reference

API gồm 13 endpoint với 18 phương thức. Khi gửi body JSON, đặt `Content-Type: application/json`. Các thao tác dành cho **Giáo viên** cần cookie phiên hợp lệ hoặc header `x-teacher-pin`. `playerToken` gắn người chơi với tiến độ trong ca.

| Method | Endpoint | Xác thực | Chức năng |
| --- | --- | --- | --- |
| GET | `/api/health` | Công khai | Trả `ok`, trạng thái, metadata Railway và thời gian với `Cache-Control: no-store`. |
| GET | `/api/kingdom/state` | `playerToken` tùy chọn | Trả ca hiện tại, NPC, ải đã xuất bản và hồ sơ nếu có. |
| POST | `/api/player/join` | Công khai | Ghi danh bằng `displayName`, `avatarId` và `playerToken` tùy chọn. |
| GET | `/api/stages/[stageId]/questions` | `playerToken` tùy chọn | Tìm ải đã xuất bản theo ID hoặc slug, trả câu hỏi và ô ghép. |
| POST | `/api/battle/complete` | `playerToken` trong body | Chấm `answers`, cập nhật kỷ lục, số sao, tổng điểm và thứ hạng. |
| GET | `/api/leaderboard` | Công khai | Xếp hạng người chơi trong ca đang mở. |
| POST | `/api/ai/explain` | Công khai | Giải thích `wrongAnswer` theo `questionId`. Nguồn là `cache`, `ai` hoặc `fallback`. |
| GET | `/api/teacher/auth` | Công khai | Kiểm tra trạng thái phiên giáo viên. |
| POST | `/api/teacher/auth` | PIN trong body | Xác thực `pin` và cấp cookie phiên. |
| DELETE | `/api/teacher/auth` | Công khai | Xóa cookie đăng nhập. |
| GET | `/api/teacher/settings` | Giáo viên | Đọc cấu hình, trả `hasAiKey` và ẩn PIN, khóa AI. |
| PATCH | `/api/teacher/settings` | Giáo viên | Cập nhật NPC, tên ca, PIN và AI. Khóa rỗng giữ nguyên, `__CLEAR__` xóa khóa DB. |
| GET | `/api/teacher/stages` | Giáo viên | Liệt kê cả ải ẩn và các câu hỏi liên quan. |
| POST | `/api/teacher/stages` | Giáo viên | Thực thi `toggle_publish`, `upsert_stage`, `add_question`, `update_question` hoặc `delete_question`. |
| DELETE | `/api/teacher/stages` | Giáo viên | Xóa theo `stageId` trong query hoặc body, tính lại điểm. Bảo vệ Đấu Trường Hoàng Gia. |
| POST | `/api/teacher/import` | Giáo viên | Phân tích `rawText` và thêm câu vào ải hiện có hoặc ải mới. |
| POST | `/api/teacher/ai-generate` | Giáo viên | Tạo và lưu ải từ `topic`, `questionCount` và `questionTypes` tùy chọn. |
| POST | `/api/teacher/reset-leaderboard` | Giáo viên | Bắt buộc `mode`. Nhận thêm `newSessionName` nếu cần. |

**Đổi ca an toàn.** Dùng `{"mode":"new_session","newSessionName":"Ca chiều"}` để mở ca mới và giữ dữ liệu cũ. `{"mode":"clear_current"}` xóa người chơi và tiến độ của ca hiện tại. JSON lỗi hoặc `mode` thiếu, sai giá trị sẽ trả HTTP 400 trước thao tác xóa.

## Database và vòng đời seed

- Lần đầu cần dữ liệu, `ensureSchemaAndSeed()` dùng chung một Promise trong tiến trình. Nếu khởi tạo lỗi, lần gọi sau có thể thử lại. Neon client hoặc `pg.Pool` được khởi tạo khi thực sự cần SQL. Khi `DATABASE_URL` thay đổi, ứng dụng đóng pool cũ nếu có và khởi tạo lại schema, seed cho kết nối mới.
- `schema.ts` tạo `pgcrypto`, bảng và index nếu thiếu, bổ sung cột `questions.accepted_answers` kiểu JSONB cho database cũ. Tài khoản khởi tạo cần quyền chạy các lệnh DDL này.
- `seed.ts` tạo ca đầu tiên nếu chưa có và thêm dòng `kingdom_settings` với `id = 1` nếu thiếu. Khi `stages` trống, hệ thống nạp 6 ải với 50 câu mẫu thuộc Unit 1–3, thì hiện tại đơn và hiện tại tiếp diễn.
- Đấu Trường Hoàng Gia lấy ngẫu nhiên tối đa 12 câu từ các ải thường đang xuất bản. Seed không ghi đè kho đề đã có. Khi xóa ải thường, câu hỏi và tiến độ liên quan bị xóa theo khóa ngoại.

## Kiểm thử và CI

| Lệnh | Phạm vi |
| --- | --- |
| `npm run typecheck` | TypeScript strict cho ứng dụng và toàn bộ test qua `tsconfig.test.json`. |
| `npm test` | Chạy Vitest một lần cho toàn bộ dự án. |
| `npm run test:server` | Backend, health, cả hai bộ test AI stage và tutor, cùng các test trong `tests/server`. |
| `npm run test:watch` | Chạy Vitest ở chế độ theo dõi. |
| `npm run check` | Typecheck rồi chạy toàn bộ test. |
| `npm run build` | Kiểm tra bản production của Next.js. Cần kết nối Google Fonts khi chưa có cache. |

Test tích hợp Neon hoặc PostgreSQL cục bộ chỉ chạy khi `DATABASE_URL` đã có trong môi trường lúc Vitest thu thập test. Hãy dùng database thử nghiệm vì test này chạy bootstrap và kiểm tra dữ liệu mẫu.

[GitHub Actions CI](.github/workflows/ci.yml) chạy khi push hoặc mở pull request vào `main` và hỗ trợ chạy thủ công. Job dùng Node.js 22, `npm ci`, typecheck, Vitest và production build.

## Triển khai Railway

1. Kết nối repository với Railway và chọn thư mục gốc. [railway.json](railway.json) dùng Railpack. Các script `npm run build` và `npm start` lần lượt tạo và phục vụ bản production.
2. Cấu hình `DATABASE_URL`, `TEACHER_PIN` và `TEACHER_SESSION_SECRET` trong Variables trước lần chạy đầu. Thêm khóa AI nếu cần. Giữ cùng khóa ký cho các replica trong một môi trường.
3. Railway kiểm tra [`/api/health`](https://web-production-f4114d42.up.railway.app/api/health) với timeout 60 giây và khởi động lại khi lỗi, tối đa 10 lần. Đối chiếu `deploymentId` và `gitCommitSha` với bản vừa triển khai.
4. Health chỉ xác nhận tiến trình API phản hồi. Mở `/api/kingdom/state` để kiểm tra kết nối và seed, sau đó đăng nhập `/teacher` để xác nhận cấu hình ca học.
