/**
 * Cổng vào app: phải có API key RevidAPI hợp lệ mới mở được.
 *
 * - Kiểm key bằng GET https://revidapi.com/v1/account (miễn phí, key sai trả 401).
 * - Key đã kiểm đúng thì nhớ 7 ngày để mất mạng vẫn mở được; có mạng thì kiểm lại ngầm.
 */
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { KHOA_KEY, docKey } from '../lib/khoa';

const DA_KIEM = 'revidapi-key-da-kiem';
const NHO_MS = 7 * 24 * 3600 * 1000;
const dauKey = (k: string) => k.length + ':' + k.slice(-6);

function daKiemGanDay(k: string): boolean {
  try {
    const v = JSON.parse(localStorage.getItem(DA_KIEM) || 'null') as { d?: string; t?: number } | null;
    return !!v && v.d === dauKey(k) && Date.now() - (v.t || 0) < NHO_MS;
  } catch { return false; }
}

/** 'dung' | 'sai' | 'mang' (không gọi được revidapi.com). */
export async function kiemKey(k: string): Promise<'dung' | 'sai' | 'mang'> {
  try {
    const r = await fetch('https://revidapi.com/v1/account', { headers: { 'x-api-key': k } });
    if (r.ok) {
      try { localStorage.setItem(DA_KIEM, JSON.stringify({ d: dauKey(k), t: Date.now() })); } catch { /* bỏ qua */ }
      return 'dung';
    }
    if (r.status === 401 || r.status === 403) {
      try { localStorage.removeItem(DA_KIEM); } catch { /* bỏ qua */ }
      return 'sai';
    }
    return 'mang';
  } catch { return 'mang'; }
}

type TrangThai = 'dang-kiem' | 'mo' | 'can-key';

export default function CongKhoa({ children }: { children: ReactNode }) {
  const [tt, setTt] = useState<TrangThai>(() => {
    const k = docKey().trim();
    if (!k) return 'can-key';
    return daKiemGanDay(k) ? 'mo' : 'dang-kiem';
  });
  const [o, setO] = useState(docKey());
  const [loi, setLoi] = useState('');
  const [dangGui, setDangGui] = useState(false);

  useEffect(() => {
    const k = docKey().trim();
    if (!k) return;
    void kiemKey(k).then((kq) => {
      if (kq === 'dung') setTt('mo');
      else if (kq === 'sai') { setLoi('API key không còn dùng được (sai, đã xoá hoặc đã đổi). Dán key mới.'); setTt('can-key'); }
      else if (!daKiemGanDay(k)) { setLoi('Không kết nối được revidapi.com để kiểm key. Kiểm tra mạng rồi thử lại.'); setTt('can-key'); }
    });
  }, []);

  if (tt === 'mo') return <>{children}</>;
  if (tt === 'dang-kiem') return <div className="min-h-screen grid place-items-center text-gray-500 text-sm">Đang kiểm API key…</div>;

  const gui = async (e: FormEvent) => {
    e.preventDefault();
    const k = o.trim();
    if (!/^sk_[\x21-\x7e]{8,}$/.test(k)) { setLoi('Key RevidAPI có dạng sk_… Kiểm tra lại đã dán đủ chưa.'); return; }
    setDangGui(true); setLoi('');
    const kq = await kiemKey(k);
    setDangGui(false);
    if (kq === 'dung') { try { localStorage.setItem(KHOA_KEY, k); } catch { /* bỏ qua */ } location.reload(); return; }
    setLoi(kq === 'sai' ? 'Key không đúng. Lấy lại key ở trang API key của RevidAPI.' : 'Không kết nối được revidapi.com. Kiểm tra mạng rồi thử lại.');
  };

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-950 text-gray-800 dark:text-gray-100 grid place-items-center px-4 py-10">
      <form onSubmit={gui} className="w-full max-w-md bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 p-6 flex flex-col gap-4">
        <div className="flex items-center gap-2">
          <span className="w-9 h-9 rounded-lg grid place-items-center text-white text-lg bg-violet-600"><i className="ri-search-eye-line" /></span>
          <div><div className="font-semibold">RevidAPI AI Research</div><div className="text-xs text-gray-500">Cần API key RevidAPI để mở app</div></div>
        </div>
        <p className="text-sm text-gray-600 dark:text-gray-300">
          Dán API key của tài khoản RevidAPI. Key chỉ lưu trong trình duyệt máy này và chỉ gửi tới revidapi.com.
          Kiểm key không tốn credit; tìm kiếm và viết báo cáo mới trừ credit.
        </p>
        <label htmlFor="cong-khoa" className="sr-only">API key</label>
        <input id="cong-khoa" type="password" autoFocus value={o} onChange={(e) => setO(e.target.value)} placeholder="sk_…"
          className="px-3 py-2.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-950 font-mono text-sm" />
        {loi && <div role="alert" className="text-sm text-rose-600">{loi}</div>}
        <button type="submit" disabled={dangGui} className="h-10 rounded-lg bg-violet-600 text-white font-medium disabled:opacity-60">
          {dangGui ? 'Đang kiểm…' : 'Mở app'}</button>
        <a href="https://revidapi.com/dashboard/api-keys" target="_blank" rel="noreferrer" className="text-xs text-violet-600">Chưa có key? Lấy ở đây</a>
      </form>
    </div>
  );
}
