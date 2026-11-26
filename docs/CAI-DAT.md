# Cài đặt AI Research

App chạy hoàn toàn trên trình duyệt. Báo cáo lưu trong IndexedDB của trình duyệt đang dùng. Mọi lệnh tìm kiếm và AI đi qua RevidAPI.

## 0. Lấy API key RevidAPI (bắt buộc)

1. Đăng ký ở [revidapi.com](https://revidapi.com).
2. Vào [Dashboard → API key](https://revidapi.com/dashboard/api-keys) và tạo key. Key có dạng `sk_...`.
3. Nên đặt trần chi tiêu theo ngày cho key.

App kiểm key bằng `GET https://revidapi.com/v1/account`, lệnh này miễn phí. Key đúng thì app mở. Key sai thì app báo lỗi và dừng ở màn hình nhập key.

> Đừng dán key vào nhóm chat, issue GitHub hay ảnh chụp màn hình. Ai có key là tiêu được credit của bạn.

## 1. Chạy trên máy

Cần Node.js 20 trở lên.

```bash
git clone https://github.com/revidapicom/revidapi-nghien-cuu.git
cd revidapi-nghien-cuu
npm install
npm run dev
```

Mở http://localhost:5173.

**Bước 1. Dán key** rồi bấm **Mở app**.

![Màn hình cần key](images/01-can-key.png)

Nếu dán sai key, app báo ngay:

![Key sai](images/02-key-sai.png)

**Bước 2. Nhập ngành hàng.** Chỉ ô *Bạn kinh doanh gì?* là bắt buộc. Điền thêm đối thủ đã biết và thương hiệu của bạn để AI không xếp bạn vào nhóm đối thủ.

![Trang chính](images/03-trang-chinh.png)

Chọn hướng tìm:

| Hướng | Khi nào dùng |
|---|---|
| Theo top | Muốn biết video nhiều lượt xem nhất ngành trong 90 ngày |
| Theo trend | Muốn bắt video 7 ngày qua đang lên nhanh, tính theo lượt xem mỗi giờ |
| Từ tài liệu | Dán giới thiệu, danh mục sản phẩm hoặc bảng giá; AI tự rút từ khoá từ đó |

**Bước 3. Bấm Lập báo cáo.** Một báo cáo thường mất 2–5 phút. Bấm **Dừng** để dừng giữa chừng, app sẽ viết báo cáo từ dữ liệu đã có.

## 2. Nâng cao

![Nâng cao](images/04-nang-cao.png)

| Mục | Ý nghĩa |
|---|---|
| Model AI | Model viết báo cáo; giá theo bảng giá RevidAPI |
| Trần credit dữ liệu | Giới hạn credit tìm kiếm cho mỗi báo cáo (mặc định 100) |
| Chỉ lấy bài trong | Khung thời gian của bài được đưa vào báo cáo |
| Độ dài video | Lọc theo độ dài video |
| Nền tảng được tìm | Bỏ tick nền tảng không cần để tiết kiệm credit |
| Tự lập báo cáo theo lịch | Lập báo cáo vào các giờ đã chọn mỗi ngày, **chỉ chạy khi trang đang mở** |

## 3. Dựng video từ báo cáo (tuỳ chọn)

Phía dưới trang có lệnh cài bộ dựng video cho Mac, Windows và VPS. Bộ dựng chạy trên máy bạn, nghe ở `127.0.0.1:8791` và không mở cổng ra ngoài. Cài xong, bấm **Dựng video trên máy** ngay trong báo cáo. Bộ dựng cũng giữ lịch tự lập báo cáo khi bạn đã đóng trang.

Mã nguồn bộ dựng: [revidapi-reup-video](https://github.com/revidapicom/revidapi-reup-video).

Lệnh cài có chứa key của bạn, vì vậy chỉ dán lệnh đó trên máy của chính bạn.

## 4. Cài lên máy chủ

```bash
npm install
npm run build
```

Thư mục `dist/` là bản tĩnh và dùng đường dẫn tương đối. Bạn chép thư mục này lên bất kỳ web server nào (nginx, Caddy, Cloudflare Pages, hosting thường) hoặc đặt vào thư mục con cũng được. Xem thử trên máy bằng `npm run preview`.

Mỗi trình duyệt giữ báo cáo riêng, và mỗi người dùng nhập key của chính họ.

## 5. Gỡ lỗi

| Hiện tượng | Cách xử lý |
|---|---|
| "Key không đúng" | Key bị thu hồi hoặc dán thiếu ký tự. Tạo key mới ở trang API key |
| "Không kết nối được revidapi.com" | Mất mạng hoặc revidapi.com đang bận. App vẫn mở nếu key đã kiểm thành công trong 7 ngày qua |
| Báo cáo ít nguồn | Mở **Nâng cao**: nới khung thời gian, bật thêm nền tảng hoặc tăng trần credit |
| Hết credit giữa chừng | Nạp thêm credit rồi lập lại; báo cáo dở dang không bị trừ phần chưa chạy |
| Mất báo cáo | Báo cáo nằm trong trình duyệt; xoá dữ liệu trang web hoặc dùng trình duyệt khác thì không thấy |
| Đổi hoặc xoá key | Bấm **API key** ở góc trên. Xoá trống ô key rồi bấm ra ngoài để thoát |
