# 🍽️ Hệ Thống Quét Mã QR Gọi Món Ăn Nhà Hàng (Real-Time)

Dự án website đặt món ăn bằng mã QR tại bàn dành cho nhà hàng, quán ăn, quán cà phê. Hệ thống hoạt động thời gian thực (Real-time) với **Node.js, Express, Socket.io** và frontend thuần **HTML, CSS, JavaScript (Vanilla JS)**.

---

## 🌟 Điểm Nổi Bật & Tính Năng

### 1. 📱 Web Menu Khách Hàng (`/?table=X` hoặc `/index.html`)
- **Điều hướng tự động bằng mã QR**: Khách hàng quét mã QR trên bàn sẽ được chuyển hướng thẳng vào Menu với số bàn tương ứng. Nếu truy cập trực tiếp không có tham số bàn, hệ thống hiển thị bảng chọn bàn thông minh.
- **Tìm kiếm tức thì**: Tìm kiếm món ăn theo tên hoặc mô tả món.
- **Phân loại danh mục phong phú**:
  - 🍽️ Tất cả món
  - 🍲 Món chính
  - 🥘 Lẩu
  - 🥩 Nướng
  - 🍹 Nước uống
  - 🍨 Tráng miệng
  - 🍚 Món thêm
- **Sắp xếp linh hoạt**:
  - Mặc định / Phổ biến
  - 📉 Giá: Thấp ➜ Cao (Tăng dần)
  - 📈 Giá: Cao ➜ Thấp (Giảm dần)
- **Tăng / Giảm số lượng món ăn trực tiếp**: Nút `[-] [Số lượng] [+]` ngay trên thẻ món ăn hoặc trong giỏ hàng.
- **Chức năng Giỏ hàng thông minh (Theo yêu cầu đề bài)**:
  - Phân tách rõ ràng 2 trạng thái:
    - ⏳ **Món Mới Chọn (Chờ gửi bếp)**: Khách hàng có thể tăng, giảm số lượng hoặc bấm nút thùng rác 🗑️ để xoá món khỏi giỏ.
    - ✅ **Món ĐÃ ĐẶT**: **Không biến mất sau khi đặt**, hiển thị **dấu tích xanh tròn** rõ ràng kèm thời gian đặt để khách biết bếp đã nhận đơn và theo dõi được toàn bộ các món của bàn.
  - Hỗ trợ thêm ghi chú cho đầu bếp (ví dụ: ít cay, không hành, v.v.).
  - **Tự động làm sạch & Reload khi Admin thanh toán**: Khi thu ngân xác nhận thanh toán xong cho bàn này, trang khách hàng lập tức nhận tín hiệu Realtime qua Socket.io, hiển thị thông báo thanh toán thành công và tự động xóa giỏ hàng để đón lượt gọi món mới!

---

### 2. 💻 Web Quản Trị - Admin (`/admin.html`)
- **Đăng nhập quản trị**:
  - Tài khoản mặc định: `admin`
  - Mật khẩu: `admin123`
- **Xem danh sách món ăn & đơn gọi theo từng bàn (Real-time)**:
  - Hiển thị danh sách toàn bộ các bàn (Bàn 01 ➜ Bàn 20+).
  - Phân loại: Bàn đang có khách gọi món (màu cam nổi bật) và Bàn trống.
  - **Tự động cập nhật / Reload ngay lập tức**: Khi khách ở bất kỳ bàn nào bấm "Đặt món", giao diện Admin tự động cập nhật ngay lập tức mà không cần F5 thủ công, kèm âm thanh thông báo chuông "Ting!" 🔔 và thông báo Toast.
- **Chỉnh sửa Thực đơn (Menu CRUD)**:
  - Thêm món ăn mới (Tên, phân loại, giá bán, link ảnh, mô tả).
  - Chỉnh sửa thông tin món ăn.
  - Bật/Tắt trạng thái **🟢 Còn món** hoặc **🔴 Hết món**.
  - Xóa món ăn khỏi thực đơn.
  - Khi Admin cập nhật món, thực đơn bên khách hàng tự động đồng bộ tức thì.
- **Thanh toán linh hoạt (Tiền mặt & Chuyển khoản)**:
  - 💵 **Tiền mặt**: Nhập số tiền khách đưa, hệ thống tự động tính số tiền thừa thối lại cho khách.
  - 💳 **Chuyển khoản (VietQR)**: Hệ thống tự động tạo mã QR VietQR chuẩn ngân hàng kèm số tiền chính xác và nội dung chuyển khoản theo số bàn.
  - Hỗ trợ nhập tiền giảm giá (Discount).
  - Bấm **"Xác Nhận Thanh Toán Hoàn Tất"** -> Hệ thống lưu doanh thu, giải phóng bàn và gửi tín hiệu realtime cho khách.
- **Xem Lịch sử thanh toán & Doanh thu**:
  - Tổng doanh thu tích lũy.
  - Doanh thu trong ngày hôm nay.
  - Tổng số hóa đơn đã xuất.
  - Bảng chi tiết từng hóa đơn: Mã đơn, bàn, thời gian thanh toán, phương thức, danh sách món và tổng tiền.
- **Công cụ Tạo & In Mã QR Bàn (QR Generator)**:
  - Xem & Tải về trọn bộ ảnh QR code 10 bàn ăn tại: `http://localhost:3000/print-qr.html`.
  - Hỗ trợ in 10 bàn một lần dàn trang chuẩn khổ A4 để làm standee để bàn (acrylic tent card).
  - Tải từng ảnh PNG 600x600 px sắc nét lưu trong thư mục `public/qrcodes/`.
  - Admin có thể chọn bàn (1 đến 30) để xem trước và in trực tiếp trên web admin.

---

## 📁 Cấu Trúc Dự Án

```
Project_quét QR/
├── package.json              # Khai báo thư viện và script
├── server.js                 # Máy chủ Express & Socket.io Realtime API
├── data/
│   ├── db.js                 # Module quản lý cơ sở dữ liệu JSON
│   └── database.json         # Lưu trữ thực đơn, đơn hàng và lịch sử thanh toán
├── public/
│   ├── index.html            # Giao diện Web Menu khách hàng
│   ├── admin.html            # Giao diện Web Quản trị Admin
│   ├── css/
│   │   ├── style.css         # Giao diện khách hàng (Mobile-first, hiện đại)
│   │   └── admin.css         # Giao diện Dashboard Admin
│   └── js/
│       ├── app.js            # Xử lý logic gọi món, giỏ hàng, Socket.io khách
│       └── admin.js          # Xử lý logic quản trị, thanh toán, Socket.io admin
└── README.md                 # Tài liệu hướng dẫn sử dụng
```

---

## 🚀 Hướng Dẫn Cài Đặt & Chạy Ứng Dụng

### Bước 1: Mở Terminal tại thư mục dự án
```bash
cd "d:\Project_quét QR"
```

### Bước 2: Cài đặt thư viện (nếu chưa cài)
```bash
npm install
```

### Bước 3: Khởi động Server
```bash
npm start
```
Hoặc dùng chế độ tự động reload khi sửa code:
```bash
npm run dev
```

### Bước 4: Truy cập ứng dụng
Sau khi khởi động, console sẽ hiển thị địa chỉ truy cập:
- 📱 **Web Menu Khách hàng (trên máy tính)**: [http://localhost:3000/?table=1](http://localhost:3000/?table=1)
- 💻 **Web Admin Quản trị**: [http://localhost:3000/admin.html](http://localhost:3000/admin.html)

---

## 📲 Cách Dùng Điện Thoại Thật Để Quét Mã QR Test
1. Kết nối điện thoại và máy tính vào **cùng một mạng Wi-Fi**.
2. Khi khởi động server, hệ thống sẽ in ra địa chỉ IP LAN của máy bạn, ví dụ:
   ```
   📱 Quét bằng điện thoại: http://192.168.1.15:3000/?table=1
   ```
3. Mở trang Admin tại `http://localhost:3000/admin.html`, vào tab **"Tạo & In Mã QR Bàn"**.
4. Dùng camera điện thoại hoặc Zalo quét mã QR hiển thị trên màn hình. Điện thoại sẽ mở ngay thực đơn của bàn đó!
5. Bấm gọi món trên điện thoại -> Xem trang Admin trên máy tính **tự động cập nhật tức thì kèm chuông báo**!
6. Bấm "Thanh toán" trên Admin -> Web trên điện thoại **tự động thông báo thành công và xóa giỏ hàng**!

---

## 🛡️ Tài Khoản Đăng Nhập Admin
- **Tên đăng nhập**: `admin`
- **Mật khẩu**: `admin123`
