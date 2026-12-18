# Cinema Booking System v2.0 (Microservices + Auto Crawler)

Hệ thống đặt vé rạp chiếu phim theo kiến trúc Microservices đã được tái cấu trúc tinh gọn, tích hợp cơ chế **Crawl dữ liệu phim tự động (bấm nút thủ công trên Admin)** thay thế cho việc nhập liệu tay.

## Kiến trúc hệ thống

1. **API Gateway (`services/api_gateway` - Port 8000)** — Định tuyến tập trung, xác thực JWT/Admin.
2. **Auth & User Service (`services/auth-service` - Port 8002)** — Đăng ký, đăng nhập JWT tinh gọn (kích hoạt ngay không cần OTP/OAuth phức tạp) và quản lý người dùng.
3. **Cinema & Crawler Service (`services/cinema-service` - Port 8003)** — Quản lý phim, tích hợp bộ máy Crawl từ **KKPhim (PhimAPI)**, **OPhim**, và **TMDB**, tạo nhanh cụm rạp/phòng ghế chuẩn và tự động xếp lịch suất chiếu chống trùng giờ.
4. **Seat Booking Service (`services/seatbooking-service` - Port 8004)** — Đặt vé và khóa hàng bằng PostgreSQL Transaction (`SELECT ... FOR UPDATE`), mã khuyến mãi và xuất/soát vé QR (không cần Redis hay Socket.IO rời rạc).
5. **Frontend (`cinema_frontend` - Port 5173)** — React + TypeScript + TailwindCSS.

## Luồng vận hành nhanh cho Admin

1. Truy cập `/admin/movies` → Chọn nguồn (`KKPhim`, `OPhim`, hoặc `TMDB`), chọn danh mục hoặc nhập từ khóa → Bấm **"Bấm Crawl Phim Ngay"**.
2. Truy cập `/admin/cinemas` → Bấm **"Khởi Tạo 4 Rạp Mẫu"** (hoặc **Tạo Rạp Nhanh**).
3. Truy cập `/admin/showtimes` → Chọn khung giờ và số ngày → Bấm **"Tự Động Xếp Lịch Chiếu"**.
4. Khách hàng truy cập trang chủ `/` để xem Hero Banner tự động, chọn suất chiếu, chọn ghế và thanh toán nhận vé QR trong 1 chạm.

## Chạy toàn bộ hệ thống trên Windows

```bat
start_all.bat
```
