# Nhà Thiệp Online Wedding — Backend (Node.js)

Backend được viết lại bằng **Node.js + Express + Sequelize**, bám sát hợp đồng API mà frontend hiện tại đang gọi. Hiện đã bao phủ **users/auth**, **danh mục & template**, **thiệp mời**, **RSVP/wishes**, **khách mời**, **đơn hàng/thanh toán/ví/hóa đơn**, **trang chủ hệ thống/đại lý** và **upload file local**.

## 1. Công nghệ

| Thành phần | Công nghệ |
|---|---|
| Runtime | Node.js >= 18 (khuyến nghị Node 20/22/24) |
| Web framework | Express 4 |
| ORM | Sequelize 6 |
| Database | MySQL/MariaDB (mặc định) hoặc SQLite (chỉ cho test) |
| Xác thực | JWT access token + refresh token (httpOnly cookie) |
| Mật khẩu | bcryptjs |
| Validate | Zod |
| Bảo mật | Helmet, CORS, rate-limit cho auth |

## 2. Chạy nhanh (MySQL local — XAMPP)

```bash
cd server
cp .env.example .env      # Windows: copy .env.example .env
npm install
npm run db:sync           # tạo bảng + seed role/permission/admin
npm run dev               # http://localhost:4000
```

Tài khoản admin mặc định (đổi trong `.env`):

```
user_name: admin
password : Admin@123456
```

Kiểm tra nhanh:

```bash
curl http://localhost:4000/api/v1/health
```

## 3. Chạy với MySQL / MariaDB

Sửa `.env`:

```env
DB_DIALECT=mysql
DB_HOST=127.0.0.1
DB_PORT=3306
DB_NAME=nhathieponline_wedding
DB_USER=root
DB_PASSWORD=your_password
DB_AUTO_SYNC=true
```

Sau đó:

```bash
npm run db:sync
npm run dev
```

Chuyển dữ liệu từ SQLite cũ sang MySQL (giữ nguyên users/thiệp/template...):

```bash
node src/scripts/migrate-sqlite-to-mysql.js
```

> Lưu ý: HTML thiệp là LONGTEXT (vài trăm KB/thiệp) — đặt `max_allowed_packet` của MySQL tối thiểu 64M (XAMPP mặc định chỉ 1M trong `C:\xampp\mysql\bin\my.ini`).

Nếu muốn tạo bảng thủ công, dùng file [`sql/schema.sql`](./sql/schema.sql).

> Khi lên production nên đặt `DB_AUTO_SYNC=false` và chạy migration/schema riêng.

## 4. Cấu trúc thư mục

```text
server/
├── sql/schema.sql
├── src/
│   ├── app.js
│   ├── server.js
│   ├── config/
│   │   ├── database.js
│   │   └── env.js
│   ├── constants/permissions.js
│   ├── controllers/
│   │   ├── auth.controller.js
│   │   ├── billing.controller.js
│   │   ├── category.controller.js
│   │   ├── guest.controller.js
│   │   ├── guestInteraction.controller.js
│   │   ├── homePage.controller.js
│   │   ├── invitation.controller.js
│   │   ├── template.controller.js
│   │   └── user.controller.js
│   ├── middlewares/
│   │   ├── auth.js
│   │   ├── error.js
│   │   ├── rateLimit.js
│   │   └── validate.js
│   ├── models/
│   │   ├── user.model.js
│   │   ├── role.model.js
│   │   ├── permission.model.js
│   │   ├── userRole.model.js
│   │   ├── rolePermission.model.js
│   │   ├── wallet.model.js
│   │   ├── refreshToken.model.js
│   │   ├── passwordResetToken.model.js
│   │   ├── category.model.js
│   │   ├── template.model.js
│   │   ├── templateFavorite.model.js
│   │   ├── invitation.model.js
│   │   ├── invitationVersion.model.js
│   │   ├── mediaFile.model.js
│   │   ├── guest.model.js
│   │   ├── wish.model.js
│   │   ├── rsvp.model.js
│   │   ├── order.model.js
│   │   ├── payment.model.js
│   │   ├── walletTransaction.model.js
│   │   ├── invoiceProfile.model.js
│   │   ├── invoice.model.js
│   │   └── homePage.model.js
│   ├── routes/
│   ├── scripts/
│   ├── seeders/
│   │   ├── seed.js
│   │   └── wedding.seed.js
│   ├── services/
│   │   ├── auth.service.js
│   │   ├── billing.service.js
│   │   ├── category.service.js
│   │   ├── guest.service.js
│   │   ├── guestInteraction.service.js
│   │   ├── homePage.service.js
│   │   ├── invitation.service.js
│   │   ├── media.service.js
│   │   ├── template.service.js
│   │   └── user.service.js
│   └── validators/
└── tests/
    ├── billing.test.js
    ├── guests.test.js
    ├── homePages.test.js
    ├── invitations.test.js
    ├── media.test.js
    ├── rsvpWishes.test.js
    ├── templates.test.js
    └── users.test.js
```

## 5. Bảng người dùng

Bảng `users` gồm các cột chính:

| Cột | Kiểu | Ghi chú |
|---|---|---|
| `id` | INT UNSIGNED PK | Khóa nội bộ |
| `uuid` | CHAR(36) UNIQUE | ID public mà frontend sử dụng |
| `user_name` | VARCHAR(100) UNIQUE | Tên đăng nhập |
| `email` | VARCHAR(191) UNIQUE | Email đăng nhập |
| `phone_number` | VARCHAR(30) UNIQUE, nullable | Số điện thoại |
| `password_hash` | VARCHAR(255) | bcrypt |
| `first_name`, `last_name`, `full_name` | VARCHAR | Họ tên |
| `avatar_url` | VARCHAR(500) | Ảnh đại diện |
| `is_active` | BOOLEAN | Khóa/mở khóa tài khoản |
| `is_verified` | BOOLEAN | Đã xác minh email |
| `parent_uuid` | CHAR(36) | Người giới thiệu / đại lý cha |
| `provider`, `provider_id` | VARCHAR | `local`, `google` |
| `features` | JSON | Gói tính năng/giới hạn |
| `settings` | JSON | Cấu hình riêng |
| `last_login_at` | DATETIME | Lần đăng nhập cuối |
| `created_at`, `updated_at`, `deleted_at` | DATETIME | Soft delete |

Các bảng liên quan: `roles`, `permissions`, `user_roles`, `role_permissions`, `wallets`, `refresh_tokens`, `password_reset_tokens`.

## 6. API đã triển khai

Base URL: `/api/v1`

### 6.1 Auth / Profile (khớp frontend hiện tại)

| Method | Endpoint | Mô tả |
|---|---|---|
| POST | `/user/register` | Đăng ký |
| POST | `/user/login` | Đăng nhập |
| POST | `/user/loginSocial` | Đăng nhập Google |
| GET/POST | `/user/refresh` | Làm mới access token |
| POST | `/user/logout` | Đăng xuất |
| GET | `/user/profile` | Lấy hồ sơ (kèm wallet/roles/permissions/features) |
| GET | `/user/me` | Alias của profile |
| PUT | `/user/profile` | Cập nhật hồ sơ |
| POST | `/user/changePassword` | Đổi mật khẩu |
| POST | `/user/sendResetPassword` | Gửi yêu cầu quên mật khẩu |
| POST | `/user/reset-password` | Đặt lại mật khẩu |

**Login request**

```json
{
  "user_name": "admin",
  "password": "Admin@123456"
}
```

`user_name` có thể là `user_name` hoặc `email`.

**Login/Register response** (đúng shape frontend đang đọc)

```json
{
  "code": 200,
  "status": true,
  "msg": "login.success",
  "Authorization": "Bearer eyJ...",
  "access_token": "eyJ...",
  "data": {
    "uuid": "...",
    "user_name": "admin",
    "email": "admin@nhathiep.com",
    "first_name": "Super",
    "last_name": "Admin",
    "full_name": "Super Admin",
    "phone_number": null,
    "avatar_url": null,
    "is_active": true,
    "is_verified": true,
    "parent_uuid": null,
    "roles": [{ "uuid": "...", "name": "Quản trị viên", "slug": "admin" }],
    "user_types": {
      "list": ["admin"],
      "details": [{ "uuid": "...", "name": "Quản trị viên", "slug": "admin" }]
    },
    "features": {}
  },
  "roles": [{ "uuid": "...", "name": "Quản trị viên", "slug": "admin" }],
  "role_permissions": ["user_view_all", "user_create_all", "..."],
  "user_types": { "list": ["admin"], "details": [] }
}
```

**Profile response**

```json
{
  "code": 200,
  "status": true,
  "data": { "...": "thông tin user" },
  "wallet": { "balance": 0, "frozen_balance": 0, "currency": "VND" },
  "roles": [],
  "role_permissions": [],
  "user_types": { "list": [], "details": [] },
  "features": {
    "features": { "rsvp": true, "music": false, "editor_drag_drop": true },
    "template": {},
    "limits": { "max_file_size": 10485760, "max_total_size": 524288000, "used_size": 0 }
  },
  "max_file_size": 10485760,
  "max_total_size": 524288000,
  "used_size": 0
}
```

> Frontend gửi token trong header `Authorization` có thể kèm hoặc không kèm tiền tố `Bearer`. Middleware đã hỗ trợ cả hai.

### 6.2 Quản trị người dùng (admin)

Yêu cầu header `Authorization: Bearer <token>` và quyền tương ứng.

| Method | Endpoint | Quyền |
|---|---|---|
| GET | `/user/users` | `user_view_all` hoặc `user_view` |
| GET | `/user/users/stats` | `user_view_all` hoặc `user_view` |
| GET | `/user/users/:id` | `user_view_all` hoặc `user_view` |
| POST | `/user/users` | `user_create_all` hoặc `user_create` |
| PUT | `/user/users/:id` | `user_update_all` hoặc `user_update` |
| PATCH | `/user/users/:id/status` | `user_block` / `user_update_all` |
| DELETE | `/user/users/:id` | `user_delete_all` hoặc `user_delete` |
| POST | `/user/users/:id/restore` | `user_restore_all` hoặc `user_restore` |
| GET | `/user/roles` | `role_view` hoặc `role_assign` |
| GET | `/user/permissions` | `permission_view` hoặc `role_assign` |

`:id` nhận **uuid** hoặc **id số**.

**Query list users**

```
GET /api/v1/user/users?page=1&limit=10&search=nguyen&status=active&role=user&sort_by=created_at&sort_dir=DESC
```

Hỗ trợ: `page`, `limit` (tối đa 200), `search`/`keyword`, `status` (`active`, `inactive`, `verified`, `unverified`), `role`, `is_active`, `is_verified`, `parent_uuid`, `from`, `to`, `sort_by`, `sort_dir`, `include_deleted`.

**Response list**

```json
{
  "code": 200,
  "status": true,
  "data": [{ "uuid": "...", "user_name": "staff", "email": "staff@..." }],
  "users": [{ "uuid": "...", "user_name": "staff", "email": "staff@..." }],
  "pagination": {
    "page": 1,
    "limit": 10,
    "total": 1,
    "total_items": 1,
    "total_pages": 1,
    "totalPages": 1,
    "has_next": false,
    "has_prev": false
  }
}
```

**Tạo / cập nhật user**

```json
{
  "user_name": "staff",
  "email": "staff@nhathieponline.com",
  "password": "Staff@123456",
  "first_name": "Staff",
  "last_name": "Member",
  "phone_number": "0912345678",
  "is_active": true,
  "is_verified": true,
  "roles": ["wedding_collaborator"],
  "features": {}
}
```

Có thể gửi `roles: ["slug"]`, `role_slugs: []`, hoặc `role_ids: []`.

**Response lỗi thống nhất**

```json
{
  "code": 409,
  "status": false,
  "msg": "already.exists",
  "message": "already.exists",
  "err": "email@example.com"
}
```

Các mã lỗi chính:

| HTTP | `msg` | Ý nghĩa |
|---|---|---|
| 401 | `invalid.username.or.password` | Sai tài khoản/mật khẩu |
| 401 | `invalid.token` / `token.not.found` | Token không hợp lệ/không có |
| 403 | `user.inactive` | Tài khoản bị khóa |
| 403 | `forbidden` | Không đủ quyền |
| 409 | `already.exists` | Email/phone/user_name đã tồn tại |
| 422 | `validation.error` | Dữ liệu không hợp lệ (kèm `errors[]`) |
| 429 | `too.many.requests` | Quá nhiều request |

### 6.3 Danh mục & template thiệp

Các endpoint public (không cần đăng nhập) dùng cho trang chủ, bộ sưu tập và editor. Các thao tác ghi cần token admin/collaborator và permission tương ứng.

| Method | Endpoint | Quyền | Mô tả |
|---|---|---|---|
| GET | `/wedding/categories` | Public | Danh sách danh mục |
| GET | `/wedding/categories/:id` | Public | Chi tiết danh mục (`id`/`uuid`/`slug`) |
| POST | `/wedding/categories` | `category_create` | Tạo danh mục |
| PUT | `/wedding/categories` | `category_update` | Cập nhật danh mục (body có `id`) |
| DELETE | `/wedding/categories` | `category_delete` | Xóa mềm danh mục (body có `id`) |
| GET | `/wedding/templates` | Public | Danh sách/lọc template |
| GET | `/wedding/templates/:id` | Public | Chi tiết template (`id`/`uuid`/`slug`) |
| POST | `/wedding/templates` | `template_create` | Tạo template |
| PUT | `/wedding/templates` | `template_update` | Cập nhật template (body có `id` hoặc `uuid`) |
| PATCH | `/wedding/templates/:id/status` | `template_update` | Đổi trạng thái template |
| DELETE | `/wedding/templates` | `template_delete` | Xóa mềm 1 hoặc nhiều template |
| POST | `/wedding/toggleFavorite` | Đã đăng nhập | Bật/tắt yêu thích template |

**Query list template**

```
GET /api/v1/wedding/templates?from=1&to=12&category_id=5&keyword=hoa&is_active=1&sort_by=usage_count&sort_dir=DESC
```

Hỗ trợ: `from`/`to` (phân trang theo khoảng, giống frontend), `page`/`limit`/`per_page`, `keyword`/`search`, `category_id` (có thể gửi mảng), `is_active`, `is_premium`, `is_featured`, `is_editable`, `is_favorite`, `status`, `uuid`, `slug`, `id`/`template_id`, `sort_by`, `sort_dir`, `include_deleted`.

Khi query có `uuid`/`slug`/`id`/`template_id`, response sẽ kèm `html_template` và `design_data`. Danh sách thông thường lược bỏ 2 trường nặng này để tải nhanh; editor gọi chi tiết theo `id`/`uuid`/`slug` để lấy đầy đủ.

**Response list**

```json
{
  "code": 200,
  "status": true,
  "data": [
    {
      "id": 1,
      "template_id": 1,
      "uuid": "...",
      "category_id": 5,
      "category_name": "Sang Trọng",
      "category": "Sang Trọng",
      "name": "Elegant Rose Gold",
      "slug": "elegant-rose-gold",
      "thumbnail_url": "https://...",
      "template_type": "canvas",
      "is_premium": true,
      "is_featured": true,
      "is_active": true,
      "status": "active",
      "tags": ["wedding", "template"],
      "is_favorite": false
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 12,
    "per_page": 12,
    "current_page": 1,
    "total": 8,
    "total_pages": 1,
    "from": 1,
    "to": 8
  }
}
```

**Tạo/cập nhật template**

```json
{
  "name": "Mẫu thiệp mới",
  "slug": "mau-thiep-moi",
  "category_id": 1,
  "description": "Mô tả",
  "thumbnail_url": "https://...",
  "template_type": "html",
  "html_template": "<html>...</html>",
  "design_data": null,
  "tags": ["wedding"],
  "is_premium": 0,
  "is_active": 1
}
```

`design_data` có thể là object hoặc chuỗi JSON. Khi trả về, backend parse thành object cho editor. Trường `uuid` trong payload tạo mới được lưu là người tạo (`created_by_uuid`); UUID của template do backend sinh.

Seed sẵn 4 danh mục (Thiệp cưới, Thôi nôi, Sinh nhật, Năm mới) và 8 template mẫu (dữ liệu canvas lấy từ bộ template hiện có của frontend). Phong cách của từng mẫu (Sang Trọng, Hiện Đại, Lãng Mạn...) được lưu trong `tags`; tất cả mẫu thuộc danh mục Thiệp cưới để bộ lọc public có dữ liệu ngay.

### 6.4 Thiệp mời (invitations)

Thiệp mời lưu nội dung HTML trong cột `html_content`; ảnh/nhạc là file upload và chỉ lưu URL/path, không lưu base64 trong DB.

| Method | Endpoint | Quyền | Mô tả |
|---|---|---|---|
| GET | `/wedding/invitations` | Public / token | Danh sách hoặc tìm chính xác theo `uuid`/`slug`/`id` |
| GET | `/wedding/invitations/:id` | Public / token | Chi tiết thiệp mời |
| POST | `/wedding/invitations` | Đã đăng nhập | Tạo thiệp mời, có thể truyền `template_id` |
| PUT | `/wedding/invitations` | Chủ sở hữu/admin | Cập nhật (body có `uuid` hoặc `id`) |
| DELETE | `/wedding/invitations` | Chủ sở hữu/admin | Xóa mềm 1 (`uuid`) hoặc nhiều (`uuids`) |
| POST | `/wedding/invitations/:id/duplicate` | Chủ sở hữu/admin | Nhân bản thành bản nháp |
| PUT | `/wedding/invitations/:id/publish` | Chủ sở hữu/admin | Xuất bản |
| GET | `/wedding/invitations/:id/versions` | Chủ sở hữu/admin | Lịch sử phiên bản |
| POST | `/wedding/invitations/:id/restore` | Chủ sở hữu/admin | Khôi phục phiên bản (`version_number`) |
| GET | `/wedding/invitation?slug=...` | Public | Endpoint public cho khách xem thiệp |
| POST | `/wedding/invitation_lock_check` | Đã đăng nhập | Kiểm tra khóa chỉnh sửa |
| POST | `/wedding/invitation_lock` | Chủ sở hữu/admin | Lấy khóa chỉnh sửa |
| POST | `/wedding/invitation_lock_refresh` | Chủ sở hữu/admin | Gia hạn khóa |
| DELETE | `/wedding/invitation_unlock` | Chủ sở hữu/admin | Mở khóa (body có `uuid`) |

**Query list thiệp mời**

```
GET /api/v1/wedding/invitations?from=1&to=12&status[]=published&category_id=5&keyword=hoa&sort_by=updated_at&sort_order=desc
```

Hỗ trợ `from`/`to`, `page`/`limit`/`per_page`, `keyword`/`search`, `status[]`/`status`, `category_id` (mảng), `template_id`, `is_premium`, `visibility`, `user_uuid`, `uuid`/`slug`/`id`, `include_content`, `include_deleted`, `sort_by`, `sort_order`/`sort_dir`.

Khi tìm chính xác theo `uuid`/`slug`/`id`, response kèm `html_content`, `design_data` (object), `image_data`/`custom_field_data`/`map_data`/`date_field_data` (chuỗi JSON như editor mong đợi), `fall_custom_icons`, `event_visibility` và `wishes_locked`/`rsvps_locked`. Danh sách thường lược bỏ các trường nặng và mật khẩu.

**Tạo từ template**

```json
{
  "template_id": 100,
  "title": "Thiệp mời của Lan & Minh",
  "slug": "lan-minh",
  "wishes_password": "123456",
  "rsvp_password": "654321"
}
```

Backend tự copy `html_template`, `design_data`, `template_type`, thumbnail và metadata premium từ template; tăng `usage_count` của template. UUID thiệp do backend sinh, `user_uuid` là chủ sở hữu.

**Cập nhật từ editor**

```json
{
  "uuid": "....",
  "title": "Thiệp mời",
  "slug": "thiep-moi",
  "html_content": "<!doctype html>...",
  "design_data": { "canvas": {}, "elements": [] },
  "image_data": "[{\"url\":\"https://...\"}]",
  "custom_field_data": "[]",
  "map_data": "{}",
  "date_field_data": "{}",
  "status": "published",
  "visibility": "public",
  "wishes_password": "123456",
  "rsvp_password": "654321"
}
```

`image_data`, `custom_field_data`, `map_data`, `date_field_data` được lưu nguyên chuỗi JSON nếu frontend gửi chuỗi; nếu gửi object backend sẽ `JSON.stringify`. `design_data` được parse thành object khi trả về.

**Response public**

```json
{
  "code": 200,
  "status": true,
  "data": {
    "invitation": { "uuid": "...", "title": "...", "html_content": "...", "status": "published" },
    "wishes": [
      { "uuid": "...", "guest_name": "Nguyễn Văn A", "message": "Chúc mừng hạnh phúc!" }
    ],
    "rsvps": [
      { "uuid": "...", "guest_name": "Trần Thị B", "number_of_guests": 2, "status": "attending", "event_types": ["cuoi"] }
    ],
    "stats": { "wishes": 1, "rsvps": 1, "total_wishes": 1, "total_rsvps": 1, "total_guests": 2, "views": 12 },
    "wishes_locked": false,
    "rsvps_locked": false
  },
  "invitation": { "uuid": "..." },
  "wishes": [
    { "uuid": "...", "guest_name": "Nguyễn Văn A", "message": "Chúc mừng hạnh phúc!" }
  ],
  "rsvps": [
    { "uuid": "...", "guest_name": "Trần Thị B", "number_of_guests": 2, "status": "attending", "event_types": ["cuoi"] }
  ],
  "stats": { "wishes": 1, "rsvps": 1, "total_wishes": 1, "total_rsvps": 1, "total_guests": 2, "views": 12 },
  "wishes_locked": false,
  "rsvps_locked": false
}
```

`wishes_password`/`rsvp_password` không bao giờ trả ở endpoint public. Có thể mở khóa bằng query `passwordWishes`/`wishesPassword` và `passwordRsvp`/`rsvpPassword`; nếu đúng mật khẩu thì `wishes_locked`/`rsvps_locked` là `false` và mảng tương ứng mới có dữ liệu. Khi bị khóa, `stats` vẫn trả tổng số bản ghi nhưng nội dung `wishes`/`rsvps` là mảng rỗng.

**Khóa chỉnh sửa**

- Khóa có TTL mặc định 5 phút (`INVITATION_LOCK_TTL_MS`).
- Cùng một user được lấy lại/gia hạn khóa.
- User khác cố lấy khóa nhận HTTP `423` kèm `owner` (uuid/tên) trong body.
- Xóa/đổi trạng thái không tự động phá khóa của người khác.

**Phiên bản**

Mỗi lần tạo/cập nhật/khôi phục, backend lưu snapshot vào `invitation_versions`. Endpoint versions mặc định không trả nội dung nặng; thêm `?include_content=1` để lấy `html_content`/`design_data` của từng phiên bản.

### 6.5 RSVP và lời chúc (wishes)

Khách gửi xác nhận tham dự / lời chúc trực tiếp từ trang thiệp public. Backend lưu vào bảng `rsvps` và `wishes`, gắn với `invitation_id`/`invitation_uuid`.

| Method | Endpoint | Quyền | Mô tả |
|---|---|---|---|
| POST | `/wedding/rsvp` | Public (hoặc token) | Gửi xác nhận tham dự |
| POST | `/wedding/wishes` | Public (hoặc token) | Gửi lời chúc |
| GET | `/wedding/rsvpAdmin` | Đã đăng nhập | Danh sách RSVP nhóm theo thiệp (admin xem tất cả, user chỉ xem thiệp của mình) |
| DELETE | `/wedding/rsvpAdmin` | Chủ sở hữu/admin | Xóa RSVP theo `uuids` |
| GET | `/wedding/wishesAdmin` | Đã đăng nhập | Danh sách lời chúc nhóm theo thiệp |
| DELETE | `/wedding/wishesAdmin` | Chủ sở hữu/admin | Xóa lời chúc theo `uuids` |

**Payload gửi RSVP**

```json
{
  "invitation_uuid": "uuid-thiep",
  "slug": "lan-minh",
  "guest_name": "Nguyễn Văn A",
  "phone": "0901234567",
  "email": "a@example.com",
  "number_of_guests": 2,
  "status": "attending",
  "event_types": ["cuoi_nha_trai", "cuoi_nha_gai"],
  "message": "Sẽ tham dự đầy đủ",
  "passwordRsvp": "654321"
}
```

Có thể gửi `invitation_uuid` hoặc `slug` (một trong hai). `status` nhận `attending`, `declined`, `pending` (các alias `yes`/`no`/`attendance` cũng được chuẩn hóa). `event_types` có thể là mảng hoặc chuỗi JSON; response trả cả `event_types` và alias `events`.

**Payload gửi lời chúc**

```json
{
  "invitation_uuid": "uuid-thiep",
  "guest_name": "Nguyễn Văn A",
  "phone": "0901234567",
  "message": "Chúc mừng hạnh phúc!"
}
```

**Response danh sách admin**

```json
{
  "code": 200,
  "status": true,
  "data": [
    {
      "group_key": "uuid-thiep",
      "invitation_uuid": "uuid-thiep",
      "invitation_id": 1,
      "title": "Thiệp mời của Lan & Minh",
      "slug": "lan-minh",
      "thumbnail_url": "...",
      "total_rsvps": 2,
      "summary": { "total": 2, "attending": 1, "declined": 1, "pending": 0, "total_guests": 3 },
      "last_created_at": "2026-11-06T10:00:00.000Z",
      "rsvps": [
        { "uuid": "...", "guest_name": "Nguyễn Văn A", "number_of_guests": 2, "status": "attending" }
      ]
    }
  ],
  "stats": { "total_invitations": 1, "total_rsvp": 2, "attending": 1, "declined": 1, "pending": 0, "total_guests": 3 },
  "pagination": { "from": 1, "to": 1, "total": 1, "page": 1, "limit": 10 }
}
```

Endpoint `wishesAdmin` có cùng cấu trúc, dùng `total_wishes`, `wishes` và `stats.total_wishes`. Phân trang `from`/`to` áp dụng theo nhóm thiệp (mỗi thiệp là một dòng), không phải theo từng bản ghi.

**Xóa**

```json
{ "uuids": ["uuid-rsvp-1", "uuid-rsvp-2"] }
```

Người dùng thường chỉ xóa được bản ghi thuộc thiệp của mình; admin hoặc role có quyền `rsvp_delete_all`/`wishes_delete_all` xóa được tất cả.

### 6.6 Quản lý khách mời (guests)

Quản lý danh sách khách mời riêng cho từng thiệp: thêm/sửa/xóa, import/export, lọc theo trạng thái/nhóm/side và thống kê số lượng khách. Chỉ chủ thiệp hoặc admin được truy cập. Frontend hiện chưa có màn hình sử dụng module này nhưng API đã sẵn sàng.

| Method | Endpoint | Quyền | Mô tả |
|---|---|---|---|
| GET | `/wedding/invitations/:id/guests` | Chủ thiệp/admin | Danh sách khách mời (phân trang, lọc) |
| POST | `/wedding/invitations/:id/guests` | Chủ thiệp/admin | Thêm khách mời |
| GET | `/wedding/invitations/:id/guests/export` | Chủ thiệp/admin | Xuất toàn bộ khách mời dạng JSON |
| POST | `/wedding/invitations/:id/guests/import` | Chủ thiệp/admin | Import nhiều khách mời |
| GET | `/wedding/guests` | Chủ thiệp/admin | Alias danh sách, truyền `invitation_uuid`/`slug` qua query |
| POST | `/wedding/guests` | Chủ thiệp/admin | Alias thêm, truyền `invitation_uuid`/`slug` trong body |
| GET | `/wedding/guests/export` | Chủ thiệp/admin | Alias export |
| POST | `/wedding/guests/import` | Chủ thiệp/admin | Alias import |
| DELETE | `/wedding/guests` | Chủ thiệp/admin | Xóa nhiều khách mời theo `uuids`/`ids` |
| GET | `/wedding/guests/:id` | Chủ thiệp/admin | Chi tiết khách mời |
| PUT/PATCH | `/wedding/guests/:id` | Chủ thiệp/admin | Cập nhật khách mời |
| DELETE | `/wedding/guests/:id` | Chủ thiệp/admin | Xóa khách mời |

`:id` của thiệp nhận `uuid`, `id` số hoặc `slug`; `:id` của khách mời nhận `uuid` hoặc `id` số.

**Payload thêm/cập nhật**

```json
{
  "guest_name": "Nguyễn Văn A",
  "phone": "0901234567",
  "email": "a@example.com",
  "address": "Hà Nội",
  "group_name": "Nhà trai",
  "side": "groom",
  "category": "gia_dinh",
  "number_of_guests": 3,
  "status": "attending",
  "event_types": ["cuoi_nha_trai"],
  "table_number": "B1",
  "seat_number": "12",
  "note": "Khách VIP",
  "is_vip": true
}
```

Có thể dùng alias `name`/`full_name`, `phone_number`, `group`, `guests` (số lượng), `attendance`/`rsvp_status`, `events`, `table`, `seat`, `vip`. Trạng thái được chuẩn hóa về `invited`, `pending`, `attending`, `declined`; `confirmed`/`yes` → `attending`, `no` → `declined`.

**Response danh sách**

```json
{
  "code": 200,
  "status": true,
  "data": [
    {
      "uuid": "...",
      "invitation_uuid": "...",
      "guest_name": "Nguyễn Văn A",
      "name": "Nguyễn Văn A",
      "phone": "0901234567",
      "number_of_guests": 3,
      "status": "attending",
      "attendance": "attending",
      "event_types": ["cuoi_nha_trai"],
      "is_vip": true
    }
  ],
  "stats": {
    "total": 1,
    "total_guests": 3,
    "attending": 1,
    "attending_guests": 3,
    "pending": 0,
    "declined": 0,
    "invited": 0,
    "filtered_total": 1
  },
  "pagination": { "page": 1, "limit": 20, "total": 1, "from": 1, "to": 1 }
}
```

**Import**

```json
{
  "invitation_uuid": "uuid-thiep",
  "guests": [
    { "name": "Lê Văn C", "phone": "0911111111", "group": "Bạn bè", "guests": 1 },
    { "name": "Phạm Thị D", "phone": "0922222222", "group": "Bạn bè", "guests": 2 }
  ]
}
```

Response trả `imported`, `skipped`, `total`, `errors` (index + message) và danh sách `guests` đã tạo. Tối đa 5.000 dòng/lần import.

### 6.7 Upload file local (media)

Frontend dùng flow giống presigned S3: xin URL upload → `PUT` bytes trực tiếp → confirm. Hiện tại backend lưu file trong `server/uploads/` và phục vụ tĩnh tại `/uploads/...`.

| Method | Endpoint | Quyền | Mô tả |
|---|---|---|---|
| POST | `/system/upload` | Đã đăng nhập | Xin `upload_url`, `file_key`, `final_url` |
| PUT | `/system/upload/:token` | Không cần token | Nhận bytes trực tiếp (URL tạm) |
| POST | `/system/confirmUpload` | Đã đăng nhập | Xác nhận và đặt tên file |
| GET | `/system/listFiles` | Đã đăng nhập | Danh sách file theo `folder` |
| DELETE/POST | `/system/deleteFile` | Đã đăng nhập | Xóa file (`file_key`) |
| GET | `/system/folder` | Đã đăng nhập | Danh sách thư mục con (`parent`) |
| POST | `/system/folder` | Đã đăng nhập | Tạo thư mục (`folder`) |
| PUT | `/system/folder` | Đã đăng nhập | Đổi tên (`old_folder`, `new_folder`) |
| DELETE | `/system/folder` | Đã đăng nhập | Xóa thư mục (`folder`) |

**Ví dụ xin upload**

```json
{
  "name": "anh-cuoi.jpg",
  "ext": "jpg",
  "folder": "wedding",
  "size": 245760
}
```

Response:

```json
{
  "code": 200,
  "status": true,
  "data": {
    "file_key": "wedding/....jpg",
    "upload_url": "http://localhost:4000/api/v1/system/upload/....",
    "final_url": "http://localhost:4000/uploads/wedding/....jpg",
    "url": "http://localhost:4000/uploads/wedding/....jpg",
    "expires_at": "..."
  }
}
```

Sau đó frontend `PUT` file vào `upload_url`, rồi gọi `/system/confirmUpload` với `{ file_key, name }`. URL trả về luôn là URL tuyệt đối theo host của request để trình duyệt tải được từ origin frontend.

Cấu hình: `UPLOADS_DIR` (mặc định `./uploads`), `UPLOAD_MAX_BYTES` (mặc định 25MB), `BODY_LIMIT` (mặc định `10mb` cho JSON). Thư mục `uploads/` và `data/` đã nằm trong `.gitignore`; khi lên VPS chỉ cần đổi env/volume, không cần sửa code.

### 6.8 Đơn hàng, thanh toán, ví và hóa đơn

Module này bám theo các endpoint đã khai báo trong `src/config/api.js` của frontend. Frontend hiện chưa có màn hình sử dụng thực tế, nhưng toàn bộ luồng đã sẵn sàng để nối vào dashboard khách hàng.

| Method | Endpoint | Quyền | Mô tả |
|---|---|---|---|
| POST | `/user/createOrder` | Đã đăng nhập | Tạo đơn hàng (template/invitation/custom) |
| GET | `/user/getOrders` | Đã đăng nhập | Danh sách đơn hàng của user (admin xem tất cả) |
| GET | `/user/getOrder` | Đã đăng nhập | Chi tiết đơn hàng theo `order_code`/`uuid`/`id` |
| POST | `/user/payWithWallet` | Đã đăng nhập | Thanh toán đơn bằng số dư ví |
| POST | `/user/payWithBank` | Đã đăng nhập | Tạo thanh toán chuyển khoản (pending) |
| GET | `/user/getPayments` | Đã đăng nhập | Danh sách giao dịch thanh toán |
| GET | `/user/paymentStatus` | Đã đăng nhập | Trạng thái thanh toán theo `order_code` hoặc `payment_code` |
| POST | `/user/confirmPayment` | Admin | Xác nhận thanh toán ngân hàng / nạp ví (không có webhook ở local) |
| GET | `/user/wallet` | Đã đăng nhập | Số dư ví + thống kê + lịch sử giao dịch |
| GET | `/user/getWalletTransactions` | Đã đăng nhập | Lịch sử giao dịch ví |
| POST | `/user/wallet/deposit` | Đã đăng nhập | Tạo yêu cầu nạp tiền qua ngân hàng |
| POST | `/user/wallet/deposit/confirm` | Admin | Xác nhận nạp tiền và cộng số dư |
| POST | `/user/createInvoice` | Đã đăng nhập | Tạo hóa đơn + hồ sơ xuất hóa đơn |
| GET | `/user/getInvoiceProfiles` | Đã đăng nhập | Danh sách hồ sơ xuất hóa đơn |
| PUT/PATCH | `/user/updateInvoiceProfile` | Đã đăng nhập | Cập nhật hồ sơ xuất hóa đơn |
| GET | `/user/getInvoices` | Đã đăng nhập | Danh sách hóa đơn |

Các alias không có tiền tố `get` cũng được hỗ trợ: `/user/orders`, `/user/orders/:id`, `/user/payments`, `/user/wallet/transactions`, `/user/invoices`, `/user/invoiceProfiles`.

**Tạo đơn hàng**

```json
{
  "order_type": "custom",
  "title": "Gói thiệp cưới cao cấp",
  "quantity": 1,
  "unit_price": 150000,
  "discount": 0,
  "currency": "VND",
  "metadata": { "source": "dashboard" }
}
```

Có thể truyền `template_id`/`template_uuid` hoặc `invitation_id`/`invitation_uuid`. Với đơn template, backend lấy giá từ `templates.price` thay vì tin giá client gửi lên. Đơn có tổng tiền `0` được đánh dấu `paid` ngay và tạo payment method `free`.

**Thanh toán bằng ví**

```json
{ "order_code": "ORD20261107XXXXXXXX" }
```

Backend khóa đơn + ví trong transaction, kiểm tra số dư, trừ tiền, tạo `payments` + `wallet_transactions` và cập nhật đơn sang `paid`. Nếu số dư không đủ trả `422` với `msg: "wallet.insufficient"`.

**Thanh toán ngân hàng**

```json
{ "order_code": "ORD20261107XXXXXXXX", "provider": "bank_transfer" }
```

Response trả `payment` (pending) và `bank` gồm `bank_code`, `bank_name`, `account_number`, `account_name`, `transfer_content`, `amount`. Sau khi khách chuyển khoản, admin gọi `/user/confirmPayment` với `{ "payment_code": "PAY..." }` để xác nhận. Có thể bật `PAYMENT_AUTO_CONFIRM=true` cho môi trường dev/test.

**Nạp ví**

```json
{ "amount": 500000 }
```

Tạo payment `wallet_deposit` trạng thái `pending`, trả thông tin chuyển khoản. Admin xác nhận bằng `/user/confirmPayment` hoặc `/user/wallet/deposit/confirm`; backend cộng số dư và ghi `wallet_transactions` loại `deposit`, hướng `credit`. Xác nhận lại cùng payment là idempotent, không cộng tiền hai lần.

**Hóa đơn**

```json
{
  "order_code": "ORD20261107XXXXXXXX",
  "company_name": "Công ty Nhà Thiệp Online",
  "tax_code": "0101234567",
  "address": "Hà Nội",
  "email": "billing@nhathieponline.com",
  "phone": "0901234567",
  "is_default": true
}
```

Backend tạo/cập nhật `invoice_profiles` và tạo `invoices` gắn với đơn hàng. Nếu đơn đã thanh toán, hóa đơn có `status: "paid"`, ngược lại `issued`.

**Cấu hình**

```env
ORDER_EXPIRES_MINUTES=1440
PAYMENT_AUTO_CONFIRM=false
BANK_CODE=VCB
BANK_NAME=Vietcombank
BANK_ACCOUNT_NUMBER=0123456789
BANK_ACCOUNT_NAME=NHÀ THIỆP ONLINE
BANK_TRANSFER_PREFIX=NHATHIEPONLINE
```

Các bảng liên quan: `orders`, `payments`, `wallet_transactions`, `invoice_profiles`, `invoices`. Tất cả đều có `uuid`, index theo user/trạng thái/thời gian và foreign key; số tiền dùng `DECIMAL(18,2)`, mặc định `VND`.

### 6.9 Trang chủ hệ thống / trang chủ đại lý

Module này phục vụ trang quản trị `DashboardHomePageEditorPage` của frontend. HTML landing page được lưu trong `home_pages.html_content`; API trả thêm `html_url` tuyệt đối để editor tải HTML thô qua iframe/fetch, không nhúng HTML vào source code.

| Method | Endpoint | Quyền | Mô tả |
|---|---|---|---|
| GET | `/wedding/home_page_get?domain=...` | Public | Lấy trang chủ theo domain; trả `data: null` nếu chưa có |
| PUT | `/wedding/home_page` | `online_card_management` | Tạo/cập nhật trang chủ hệ thống hoặc đại lý |
| GET | `/wedding/home_page_list_admin` | `online_card_management` | Danh sách trang chủ đại lý, có phân trang `from`/`to` |
| POST | `/wedding/home_page_add_admin` | `online_card_management` | Tạo trang chủ cho user đại lý (`uuid` là user uuid) |
| GET | `/wedding/home_template_get` | `online_card_management` | Danh sách mẫu trang chủ (dùng template hiện có) |
| GET | `/wedding/home_page_html/:uuid` | Public | Trả HTML thô của trang chủ |
| GET | `/wedding/home_template_html/:uuid` | Public | Trả HTML thô của mẫu trang chủ |

**Cập nhật trang chủ hệ thống**

```json
{
  "domain": "thieponline.net",
  "html_content": "<!doctype html><html>...</html>",
  "title": "Trang chủ hệ thống"
}
```

**Tạo trang chủ đại lý**

```json
{
  "uuid": "user-uuid",
  "domain": "agency.example.com",
  "html_content": "<!doctype html><html>...</html>"
}
```

`domain` được chuẩn hóa (bỏ protocol/path, lowercase) và là duy nhất. Nếu domain đã thuộc user khác hoặc là trang hệ thống, API trả `409`. Với trang chủ đại lý, response có `user_uuid`, `full_name`, `email` để dashboard hiển thị danh sách.

Mẫu trang chủ dùng lại bảng `templates`; nếu template chưa có `html_template`, backend trả một HTML preview tối giản từ tên/mô tả/thumbnail để editor vẫn xem và áp dụng được. Các bảng liên quan: `home_pages`, `templates`, `categories`.

## 7. Role & permission mặc định

Seed sẵn 4 role:

- `admin` — toàn bộ quyền
- `user` — khách hàng mặc định
- `wedding_collaborator` — quản lý template
- `online_card_management` — quản lý thiệp online

Danh sách permission bám theo `src/utils/permission.js` của frontend (`user_view_all`, `template_create`, `online_card_management`, ...).

## 8. Seed / reset dữ liệu

```bash
npm run db:seed    # seed role/permission/admin + danh mục/template mẫu
npm run db:sync    # sync schema + seed
npm run db:reset   # XÓA toàn bộ bảng và tạo lại + seed (chỉ dùng ở dev)
```

## 9. Kết nối frontend

Trong `.env` của frontend, trỏ API về backend mới:

```env
VITE_API_URL=http://localhost:4000
```

Frontend hiện tại dùng các endpoint `/api/v1/user/*` nên không cần sửa code gọi API cho phần người dùng.

Lưu ý: frontend lưu access token trong `localStorage` và gọi refresh bằng cookie. Backend đã set cả `access_token` và `refresh_token` dưới dạng httpOnly cookie, đồng thời trả `Authorization` trong body để tương thích cách lưu hiện tại.

## 10. Test

```bash
npm test
```

Bộ test hiện có kiểm tra: health, login/profile admin, register, update profile, đổi mật khẩu, CRUD user admin, delete/restore, refresh token; danh mục/template public, CRUD danh mục/template admin và toggle/filter template yêu thích; vòng đời thiệp mời (tạo từ template, sửa/publish, public view, mật khẩu wishes/rsvp, khóa chỉnh sửa, version/restore, xóa mềm); gửi wishes/RSVP public, danh sách nhóm admin, khóa/mở khóa wishes/RSVP và xóa bản ghi; CRUD khách mời, import/export, thống kê và xóa hàng loạt; nạp ví, xác nhận thanh toán, tạo đơn, thanh toán bằng ví/ngân hàng, kiểm tra số dư, hóa đơn/hồ sơ hóa đơn; trang chủ hệ thống/đại lý, HTML thô, danh sách đại lý, mẫu trang chủ và chống trùng domain; flow upload local (presign → PUT → confirm → list → folder → delete).

## 11. Việc cần làm tiếp

Phần người dùng, danh mục, template, thiệp mời, RSVP/wishes, khách mời, đơn hàng/thanh toán/ví/hóa đơn, trang chủ và upload local đã xong. Các module tiếp theo có thể bổ sung theo đúng thứ tự frontend cần:

1. `dashboard stats` (`/api/admin/dashboard/stats`) nếu frontend bật lại dashboard tổng quan
2. Webhook/cổng thanh toán thật (VNPay/MoMo/SePay) thay cho xác nhận thủ công
3. Analytics/ lượt xem thiệp, subscription nếu frontend cần

Khi làm các module sau, chỉ cần thêm model + service + route theo cấu trúc hiện có.
