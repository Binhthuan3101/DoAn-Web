# NovaTech / TechShop – Website bán hàng công nghệ

Website thương mại điện tử (B2C) bán laptop, smartphone và phụ kiện.  
Đồ án Web – Trường Đại học Kinh doanh và Công nghệ Hà Nội.

**Sinh viên:** Đậu Bình Thuận – MSSV: 2924126390 – Lớp: Th29.02

---

## Công nghệ sử dụng

| Tầng     | Công nghệ                                       |
| -------- | ----------------------------------------------- |
| Backend  | Node.js, Express.js 5                           |
| Database | Microsoft SQL Server + **Drizzle ORM** (`drizzle-orm/node-mssql`) |
| Frontend | HTML5, Tailwind CSS v4, CSS3, JavaScript ES6+   |
| Font     | Be Vietnam Pro (tối ưu tiếng Việt)              |
| Bảo mật  | bcryptjs, JSON Web Token (JWT), Admin RBAC      |
| Khác     | dotenv, cors, nodemon                           |

---

## Chức năng chính

### Phía khách hàng

- Trang chủ hiện đại với banner Hero, sản phẩm tâm điểm, danh mục nổi bật và dải cam kết dịch vụ
- Danh sách sản phẩm: tìm kiếm theo thời gian thực, lọc danh mục, lọc mức giá, sắp xếp, skeleton loading & ảnh dự phòng tự động
- Xem chi tiết sản phẩm trong modal trực quan, chọn số lượng, Mua ngay hoặc Thêm vào giỏ
- Giỏ hàng trượt (slide-over drawer) với thanh tiến trình **miễn phí giao hàng**, tự đồng bộ giá & tồn kho mới nhất
- Danh sách yêu thích (Wishlist)
- Thanh toán COD với tóm tắt đơn hàng, xác nhận đơn hàng thành công (SQL Transaction trừ tồn kho an toàn)
- Đăng ký / Đăng nhập / Đăng xuất, xem & cập nhật thông tin cá nhân (`PUT /api/auth/me`)
- Xem lịch sử đơn hàng của tôi có lọc theo trạng thái
- Trang Giới thiệu, Liên hệ và đăng ký nhận khuyến mãi

### Phía Admin (`/admin.html`)

- Xác thực JWT & kiểm tra `Role = admin` cả ở **frontend lẫn backend**
- **Tổng quan (Dashboard)**: KPI doanh thu, đơn hàng, sản phẩm, người dùng, biểu đồ trạng thái đơn, đơn gần đây & cảnh báo tồn kho thấp
- **Quản lý sản phẩm (CRUD)**: tìm kiếm, lọc danh mục/tồn kho, xem trước ảnh trực tiếp, chặn xóa sản phẩm đã có trong đơn hàng
- **Quản lý đơn hàng**: xem chi tiết đơn, tìm kiếm, lọc theo trạng thái, cập nhật trạng thái (tự động hoàn kho khi hủy đơn)
- **Quản lý danh mục (CRUD)**: thêm/sửa/xóa (chặn xóa khi danh mục đang chứa sản phẩm)

---

## Cấu trúc thư mục

```
tech-shop/
├── config/
│   └── db.js                   # Kết nối SQL Server + Drizzle ORM client
├── db/
│   └── schema.js               # Schema 5 bảng Drizzle MSSQL
├── controllers/
│   ├── adminController.js      # Thống kê Dashboard Admin (Drizzle)
│   ├── authController.js       # Đăng ký, đăng nhập, hồ sơ cá nhân (Drizzle)
│   ├── categoryController.js   # CRUD danh mục (Drizzle)
│   ├── orderController.js      # Đặt hàng (transaction), lịch sử & quản lý đơn (Drizzle)
│   └── productController.js    # CRUD sản phẩm + validate (Drizzle)
├── middleware/
│   └── auth.js                 # authenticateToken, optionalAuth, requireAdmin
├── routes/
│   ├── adminRoutes.js
│   ├── authRoutes.js
│   ├── categoryRoutes.js
│   ├── orderRoutes.js
│   └── productRoutes.js
├── public/
│   ├── css/
│   │   └── style.css           # Design system & animations
│   ├── js/
│   │   ├── app.js              # Logic cửa hàng
│   │   └── admin.js            # Logic trang quản trị
│   ├── index.html              # Trang cửa hàng
│   └── admin.html              # Trang quản trị
├── drizzle.config.js           # Cấu hình Drizzle Kit (dialect: mssql)
├── server.js
├── .env                        # Không commit lên Git
├── .gitignore
├── package.json
└── README.md
```

---

## Cài đặt và chạy local

### 1. Yêu cầu

- Node.js (LTS 18+)
- Microsoft SQL Server + SSMS

### 2. Tạo database

Mở SSMS, tạo database `TechShop` và các bảng:
`Categories`, `Products`, `Users`, `Orders`, `OrderDetails`.

### 3. Cài đặt và cấu hình `.env`

```bash
npm install
```

Tạo file `.env` trong thư mục gốc:

```env
PORT=3000
DB_SERVER=YOUR_SQL_SERVER
DB_DATABASE=TechShop
DB_USER=sa
DB_PASSWORD=your_password
DB_PORT=1433
DB_ENCRYPT=false
DB_TRUST_SERVER_CERTIFICATE=true
JWT_SECRET=doi_thanh_chuoi_bi_mat_dai
JWT_EXPIRES_IN=7d
```

### 4. Chạy server

```bash
npm run dev
# hoặc
npm start
```

| Trang            | Địa chỉ                          |
| ---------------- | -------------------------------- |
| Cửa hàng         | http://localhost:3000            |
| **Admin**        | http://localhost:3000/admin.html |

---

## Gán quyền Admin

Sau khi đăng ký tài khoản trên website, chạy trong SSMS:

```sql
USE TechShop;
UPDATE Users SET Role = N'admin' WHERE Email = N'binhthuan3101@gmail.com';
```

Đăng xuất → đăng nhập lại → header sẽ hiển thị nút **Admin**.

---

## Danh sách API

| Phương thức | Endpoint                 | Quyền   | Mô tả                                   |
| ----------- | ------------------------ | ------- | --------------------------------------- |
| GET         | `/api/products`          | Public  | Danh sách SP (`?search=`, `?category=`) |
| GET         | `/api/products/:id`      | Public  | Chi tiết một SP                         |
| POST        | `/api/products`          | Admin   | Thêm sản phẩm                           |
| PUT         | `/api/products/:id`      | Admin   | Sửa sản phẩm                            |
| DELETE      | `/api/products/:id`      | Admin   | Xóa sản phẩm                            |
| GET         | `/api/categories`        | Public  | Danh mục kèm số lượng SP                |
| POST        | `/api/categories`        | Admin   | Thêm danh mục                           |
| PUT         | `/api/categories/:id`    | Admin   | Sửa danh mục                            |
| DELETE      | `/api/categories/:id`    | Admin   | Xóa danh mục (nếu trống)                |
| POST        | `/api/auth/register`     | Public  | Đăng ký                                 |
| POST        | `/api/auth/login`        | Public  | Đăng nhập                               |
| GET         | `/api/auth/me`           | User    | Lấy thông tin người dùng hiện tại       |
| PUT         | `/api/auth/me`           | User    | Cập nhật họ tên, SĐT, địa chỉ           |
| POST        | `/api/orders`            | Public* | Đặt hàng (transaction + khóa tồn kho)   |
| GET         | `/api/orders/my`         | User    | Đơn hàng của tôi                        |
| GET         | `/api/orders`            | Admin   | Toàn bộ đơn hàng                        |
| PUT         | `/api/orders/:id/status` | Admin   | Cập nhật trạng thái đơn                 |
| GET         | `/api/admin/stats`       | Admin   | Số liệu thống kê tổng quan              |

---

## Tác giả

**Đậu Bình Thuận**  
MSSV: 2924126390  
Lớp: Th29.02  
Trường Đại học Kinh doanh và Công nghệ Hà Nội  
Năm: 2026
