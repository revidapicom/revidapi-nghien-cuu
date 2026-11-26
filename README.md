# RevidAPI AI Research

Nghiên cứu thị trường bằng AI, chạy trên trình duyệt. Bạn nhập ngành hàng, app tự tìm video và bài viết trên TikTok, YouTube, Facebook, X, Google, Instagram, Douyin, Kuaishou và thư viện quảng cáo TikTok, đọc bình luận của khách rồi viết báo cáo kèm đề xuất hành động. Báo cáo lưu trên máy bạn (IndexedDB). Dữ liệu và AI đi qua [RevidAPI](https://revidapi.com).

> **Cần API key RevidAPI để mở app.** Mỗi lần mở, app kiểm key với revidapi.com. Lệnh kiểm này miễn phí, không trừ credit. Nếu key không hợp lệ, app dừng ở màn hình nhập key. Lấy key ở [revidapi.com/dashboard/api-keys](https://revidapi.com/dashboard/api-keys).

![Trang chính](docs/images/03-trang-chinh.png)

## Báo cáo gồm những gì

| Phần | Nội dung |
|---|---|
| Tóm tắt | Ba đến năm điều quan trọng nhất trong khung thời gian bạn chọn |
| Xu hướng | Chủ đề, video, bài đang lên trong ngành |
| Đối thủ | Thương hiệu và kênh xuất hiện nhiều nhất |
| Khách than gì | Nỗi đau rút từ review, phàn nàn, so sánh, giá |
| Chân dung & tệp khách | Ai mua, vì sao chưa mua, nên nhắm tệp nào |
| Hướng tiếp cận | Kênh, góc nội dung và từ khoá cho từng tệp |
| Đề xuất hành động | Việc cụ thể trong 7 ngày, xếp theo ưu tiên |

Mọi nhận định trong báo cáo đều đánh số nguồn, bấm vào là mở đúng video hay bài viết gốc. Bài đã xuất hiện trong báo cáo trước sẽ không bị lặp lại.

## Chạy nhanh

Cần Node.js 20 trở lên.

```bash
git clone https://github.com/revidapicom/revidapi-nghien-cuu.git
cd revidapi-nghien-cuu
npm install
npm run dev
```

Mở http://localhost:5173, dán API key RevidAPI rồi bấm **Mở app**.

![Cần API key](docs/images/01-can-key.png)

Hướng dẫn đầy đủ (chi phí, cài lên máy chủ, lập báo cáo theo lịch, gỡ lỗi) ở [docs/CAI-DAT.md](docs/CAI-DAT.md).

## Chi phí

Mỗi lần lập báo cáo tốn hai khoản:

- **Credit dữ liệu**: tìm kiếm và đọc bình luận trên các nền tảng. Ô *Trần credit dữ liệu mỗi báo cáo* (mặc định 100) giới hạn khoản này. Hết trần thì app dừng tìm và viết báo cáo từ dữ liệu đã có.
- **Token AI**: tính theo model bạn chọn ở **Nâng cao**, giống như chat thường.

Mở app, xem báo cáo cũ và đổi cài đặt không tốn credit.

## Vì sao bắt buộc key

Mọi lệnh đi thẳng tới `https://revidapi.com/v1`. Địa chỉ này viết cứng trong mã, không đổi bằng biến môi trường được. Key chỉ lưu trong trình duyệt của máy đang dùng và chỉ được gửi tới revidapi.com.

## Dùng cùng các app khác

- [revidapi-reup-video](https://github.com/revidapicom/revidapi-reup-video): bộ dựng video chạy trên máy bạn. Đã cài thì từ báo cáo bấm **Dựng video trên máy** để dựng lại video đang lên trong ngành.
- [revidapi-quan-ly-shop](https://github.com/revidapicom/revidapi-quan-ly-shop): quản lý đơn, kho, khách và lịch đăng bài.
- [revidapi-kenh-chat](https://github.com/revidapicom/revidapi-kenh-chat): bot trả lời khách trên Zalo, Fanpage, Telegram và website.

## Giấy phép

MIT
