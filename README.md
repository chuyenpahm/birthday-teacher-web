# Mùa quà yêu thương

Trang sinh nhật tương tác cho giáo viên. Có thể chạy ở chế độ xem trước lưu trên trình duyệt, hoặc nối Supabase để dùng tài khoản, mã mời, lời chúc và ảnh được chia sẻ qua Internet.

## Website công khai

Trang được lưu trữ qua GitHub Pages tại https://chuyenpahm.github.io/birthday-teacher-web/. Các thay đổi trên nhánh `main` sẽ tự động triển khai.

## Chạy bản xem trước

Mở `index.html` trong trình duyệt. Để tránh giới hạn khi trình duyệt mở file trực tiếp, có thể chạy máy chủ tĩnh:

```sh
python3 -m http.server 8000
```

Sau đó mở `http://localhost:8000`.

## Cây thông 3D

Mô hình cây thông được lưu tại `assets/models/christmas-tree.glb`. Three.js và OrbitControls được tải từ jsDelivr, vì vậy trình duyệt cần kết nối Internet để hiển thị mô hình. Có thể kéo hoặc vuốt để xoay quanh cây, dùng cuộn/thu phóng để chọn quà, hoặc nhấn **Xoay 360°**. Khi gửi lời chúc, mỗi người chọn một trong tám hướng đặt quà quanh cây; nếu nhiều người chọn cùng hướng, quà sẽ tự phân bổ quanh cây để tránh chồng lấp. Sau khi nhập mã xem, cô giáo có thể chọn trình chiếu hoặc tự mở từng hộp quà trên cây. Các nút quà hỗ trợ bàn phím; nếu trình duyệt không tải được mô hình 3D, danh sách quà vẫn dùng được.

## Backend Supabase đã cấu hình

Project `birthday-teacher` ở Singapore đã được tạo, schema trong `supabase/schema.sql` đã áp dụng, và `config.js` đã được điền bằng URL project cùng publishable key. Publishable key được thiết kế để dùng ở trình duyệt; không đưa `service_role` key vào website.

Để chạy website trên máy:

```sh
python3 -m http.server 8000
```

Sau đó mở `http://localhost:8000`. Trước khi dùng đăng ký/xác nhận email, vào **Authentication → URL Configuration** của project Supabase, đặt **Site URL** thành `https://chuyenpahm.github.io/birthday-teacher-web/` và thêm URL đó vào danh sách **Redirect URLs**. Công cụ quản trị hiện tại không cho phép chỉnh Auth URL Configuration, nên bước này cần thực hiện trong Supabase Dashboard.

Người tạo sự kiện đăng ký tài khoản với lựa chọn Admin, nhập tên giáo viên và chia sẻ mã mời thành viên được tạo. Admin cũng có mã xem riêng gồm 8 ký tự cho giáo viên; giáo viên bấm nút **Dành cho cô giáo: Xem lời chúc** rồi nhập mã này để xem lời chúc và ảnh mà không cần tài khoản. Lời chúc tự trình chiếu theo từng người với hiệu ứng lật trang trong khoảng 15 giây, sau đó được xếp vào thư mục riêng theo tên người gửi; cô có thể xem tiếp, quay lại hoặc mở thư mục để đọc lại. Tại phần trình chiếu, cô có thể chọn **Tải Wrapped về máy · MP4** để tạo video ngang 16:9 dài tối đa 30 giây gồm lời chúc và ảnh, rồi tải về trực tiếp. Video được dựng trên thiết bị, không có âm thanh và không tải nội dung lên máy chủ; tính năng cần trình duyệt hỗ trợ mã hóa H.264 bằng WebCodecs. Admin có thể tự gửi lời chúc trong bảng Quản trị, đổi tên giáo viên, sắp xếp hoặc xóa lời chúc. Thành viên đăng ký bằng mã mời, có thể gửi lời chúc và ảnh; người viết có thể sửa hoặc xóa bài của mình. Nếu email confirmation được bật, người dùng cần xác nhận email trước khi đăng nhập.

Schema bật Row Level Security cho dữ liệu và ảnh; thành viên chỉ đọc lời chúc thuộc sự kiện đã tham gia. Ảnh nằm trong bucket riêng tư và dùng URL ký hạn một giờ. Cần cấu hình Supabase và triển khai trang để có đồng bộ thực sự giữa thiết bị; bản xem trước không có tài khoản giữ dữ liệu riêng trong trình duyệt.
