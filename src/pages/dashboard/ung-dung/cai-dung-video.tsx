import { useEffect, useState } from 'react';
import { layKhoaTaiKhoan } from '../../../lib/khoa';

/**
 * Bộ dựng video Reup chạy trên MÁY hoặc VPS của khách (cầu nối 127.0.0.1:8791).
 * Trang Nghiên cứu, Công ty AI 1 người và Trợ lý dùng chung khung lệnh cài + video mẫu này.
 */
type Noi = 'mac' | 'windows' | 'vps';
const NOI: { id: Noi; ten: string; icon: string; ghiChu: string }[] = [
  { id: 'mac', ten: 'Máy Mac', icon: 'ri-apple-line', ghiChu: 'Mở Terminal, dán lệnh. Xong là bấm "Dựng video trên máy" ngay trên trang này.' },
  { id: 'windows', ten: 'Máy Windows', icon: 'ri-windows-line', ghiChu: 'Mở PowerShell (không cần quyền admin), dán lệnh.' },
  { id: 'vps', ten: 'VPS / Linux', icon: 'ri-server-line', ghiChu: 'Dán vào SSH. Trợ lý và agent trên VPS gọi bộ dựng ở 127.0.0.1:8791 — không mở cổng ra ngoài.' },
];

function lenh(noi: Noi, khoa: string) {
  if (noi === 'vps') return `curl -fsSL https://revidapi.com/tai-app/dung-video.sh | bash -s -- ${khoa}`;
  if (noi === 'mac') return `curl -fsSL https://revidapi.com/tai-app/dung-video-mac.sh | bash -s -- ${khoa}`;
  return `$env:REVIDAPI_KEY="${khoa}"; irm https://revidapi.com/tai-app/dung-video-windows.ps1 | iex`;
}

const QUY_TRINH = [
  { ten: 'Dán link video gốc', mo: 'TikTok, Douyin, Reels hoặc YouTube Shorts. Bộ dựng tải video về máy bạn.' },
  { ten: 'Nghiên cứu sản phẩm', mo: 'AI xem từng cảnh, đọc tài liệu shop trong Bộ não để nói đúng sản phẩm, đúng giá.' },
  { ten: 'Viết lời mới', mo: 'Lời đọc vừa từng shot, bỏ câu hứa hẹn quá đà; bạn sửa được trước khi dựng.' },
  { ten: 'Cắt và lồng tiếng', mo: 'Giữ đúng các shot gốc theo thứ tự, tối đa 2 cảnh minh hoạ; lồng giọng bạn chọn, phụ đề không che giữa khung.' },
  { ten: 'Xuất và đăng', mo: 'Nhận file MP4 9:16, tải lên TikTok, Facebook hoặc YouTube.' },
];

export default function CaiDungVideo({ gon }: { gon?: boolean }) {
  const [noi, setNoi] = useState<Noi>(() => (/Mac/.test(navigator.platform) ? 'mac' : /Win/.test(navigator.platform) ? 'windows' : 'vps'));
  const [khoa, setKhoa] = useState('');
  const [hien, setHien] = useState(false);
  const [daChep, setDaChep] = useState(false);
  const [loi, setLoi] = useState('');

  useEffect(() => { void layKhoaTaiKhoan().then(setKhoa).catch((e) => setLoi(e.message)); }, []);

  const day = khoa ? lenh(noi, khoa) : '';
  const che = khoa ? lenh(noi, khoa.slice(0, 6) + '•'.repeat(10) + khoa.slice(-4)) : '';
  async function chep() {
    try { await navigator.clipboard.writeText(day); setDaChep(true); setTimeout(() => setDaChep(false), 2000); }
    catch { setHien(true); }
  }

  return (
    <section className="rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 p-5">
      <h2 className="font-semibold text-gray-900 dark:text-gray-100">Cài bộ dựng video — một lệnh</h2>
      <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">Dựng chạy trên máy bạn: tải video, nghe lời, dịch, lồng tiếng, ghép cảnh. Chỉ giọng đọc và AI tính credit như bình thường.</p>
      <div className="flex flex-wrap gap-2 mt-3" role="tablist">
        {NOI.map((n) => (
          <button key={n.id} type="button" role="tab" aria-selected={noi === n.id} onClick={() => setNoi(n.id)}
            className={`px-3 py-1.5 rounded-lg text-sm border ${noi === n.id ? 'border-[#2f9e44] bg-[#2f9e44]/10 text-[#2f9e44]' : 'border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300'}`}>
            <i className={`${n.icon} mr-1`} />{n.ten}
          </button>
        ))}
      </div>
      <p className="text-sm text-gray-500 dark:text-gray-400 mt-3">{NOI.find((n) => n.id === noi)!.ghiChu}</p>
      {loi ? <p className="mt-3 text-sm text-red-700 dark:text-red-300">{loi}</p> : (
        <div className="mt-3 flex items-stretch gap-2">
          <code className="flex-1 min-w-0 overflow-x-auto whitespace-nowrap rounded-lg bg-gray-900 text-gray-100 px-3 py-2.5 text-[13px] font-mono">
            {hien ? day : che || 'Đang lấy API key…'}
          </code>
          <button type="button" onClick={() => setHien((v) => !v)} title={hien ? 'Che khoá' : 'Hiện khoá'}
            className="px-3 rounded-lg border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300">
            <i className={hien ? 'ri-eye-off-line' : 'ri-eye-line'} />
          </button>
          <button type="button" onClick={() => void chep()} disabled={!khoa}
            className="px-4 rounded-lg bg-[#2f9e44] text-white text-sm font-medium disabled:opacity-40">
            {daChep ? 'Đã chép' : 'Sao chép'}
          </button>
        </div>
      )}
      <p className="text-xs text-gray-500 dark:text-gray-400 mt-2">Lệnh chứa API key của bạn — đừng gửi cho người khác. Cập nhật: chạy lại lệnh.</p>
      {!gon && (
        <ol className="mt-5 grid gap-3 sm:grid-cols-5">
          {QUY_TRINH.map((b, i) => (
            <li key={b.ten} className="rounded-xl border border-gray-200 dark:border-gray-700 p-3">
              <p className="text-xs font-semibold text-[#2f9e44]">Bước {i + 1}</p>
              <p className="text-sm font-medium text-gray-900 dark:text-gray-100 mt-0.5">{b.ten}</p>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">{b.mo}</p>
            </li>
          ))}
        </ol>
      )}
      {!gon && (
        <div className="mt-5 grid gap-4 sm:grid-cols-[1fr_220px] items-start rounded-xl border border-gray-200 dark:border-gray-700 p-4">
          <div>
            <p className="text-xs font-semibold text-[#2f9e44]">Xem thử · ví dụ chạy thật</p>
            <p className="font-medium text-gray-900 dark:text-gray-100 mt-0.5">Tiệm bánh Mây — từ khoá "bánh kem online Hà Nội"</p>
            <ul className="mt-2 space-y-1.5 text-sm text-gray-600 dark:text-gray-300">
              <li><b>Video top:</b> LaFuong Pastry, 1.050.851 lượt xem trong 90 ngày.</li>
              <li><b>Nỗi lo từ bình luận:</b> bánh nhận không giống ảnh đặt; sợ bánh hỏng khi giao.</li>
              <li><b>Lời mới:</b> "Các vợ đặt bánh online sợ nhất lúc nhận về lệch mẫu đúng không?" → báo giá 15 phút, nội thành giao 2 giờ, khiếu nại xử 30 phút.</li>
              <li><b>Kết quả:</b> MP4 dọc 9:16, 17,8 giây, lồng giọng Việt.</li>
            </ul>
          </div>
          <video src="/assets/demo/tiem-banh-may.mp4" poster="/assets/demo/tiem-banh-may.jpg" controls playsInline preload="none"
            className="w-full max-w-[220px] aspect-[9/16] rounded-lg bg-black" />
        </div>
      )}
    </section>
  );
}
