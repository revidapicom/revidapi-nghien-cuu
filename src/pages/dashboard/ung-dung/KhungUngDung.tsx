import { useEffect, useState, type ReactNode } from 'react';
import { KHOA_KEY, docKey } from '../../../lib/khoa';

/**
 * Khung bản chạy trên máy (bản chạy riêng của KhungUngDung trên dashboard): đầu trang có ô API key,
 * đổi sáng/tối, link mã nguồn. Cùng props với KhungUngDung để trang nghiên cứu dùng nguyên.
 */
function useGiaoDien() {
  const [toi, setToi] = useState(() => {
    try { const v = localStorage.getItem('revidapi-giao-dien'); if (v) return v === 'toi'; } catch { /* bỏ qua */ }
    return matchMedia('(prefers-color-scheme: dark)').matches;
  });
  useEffect(() => {
    document.documentElement.classList.toggle('dark', toi);
    document.documentElement.style.colorScheme = toi ? 'dark' : 'light';
  }, [toi]);
  const doi = () => { const v = !toi; setToi(v); try { localStorage.setItem('revidapi-giao-dien', v ? 'toi' : 'sang'); } catch { /* bỏ qua */ } };
  return [toi, doi] as const;
}

export default function KhungLocal({ tieuDe, mo, icon, children }: {
  duong: string; tieuDe: string; mo?: string; icon?: string; children: ReactNode; quayLai?: boolean;
}) {
  const [toi, doiGiaoDien] = useGiaoDien();
  const [moKey, setMoKey] = useState(false);
  const [key, setKey] = useState(docKey);
  const [banDau] = useState(docKey);
  useEffect(() => { document.title = tieuDe + ' · RevidAPI'; }, [tieuDe]);
  const luu = (k: string) => { setKey(k); try { localStorage.setItem(KHOA_KEY, k.trim()); } catch { /* bỏ qua */ } };
  const nut = 'h-9 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 inline-flex items-center gap-1.5 text-gray-600 dark:text-gray-300';

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-950 text-gray-800 dark:text-gray-100">
      <header className="sticky top-[env(safe-area-inset-top,0px)] z-30 h-14 bg-white/95 dark:bg-gray-900/95 backdrop-blur border-b border-gray-200/80 dark:border-gray-800 flex items-center gap-3 px-4">
        <span className="flex items-center gap-2">
          <span className="w-8 h-8 rounded-lg grid place-items-center text-white bg-violet-600"><i className="ri-search-eye-line" /></span>
          <span className="leading-tight"><span className="block font-semibold text-sm text-gray-900 dark:text-gray-50">RevidAPI</span><span className="block text-[11px] text-gray-500">AI Research</span></span>
        </span>
        <div className="ml-auto flex items-center gap-1">
          <a href="https://github.com/revidapicom/revidapi-nghien-cuu" target="_blank" rel="noreferrer" className={`${nut} px-2.5 text-sm`}><i className="ri-github-line" /><span className="hidden sm:inline">Mã nguồn</span></a>
          <button type="button" onClick={doiGiaoDien} aria-label={toi ? 'Chuyển giao diện sáng' : 'Chuyển giao diện tối'} className={`${nut} w-9 justify-center`}><i className={toi ? 'ri-sun-line' : 'ri-moon-line'} /></button>
          <button type="button" aria-label="API key" aria-expanded={moKey} onClick={() => setMoKey(!moKey)} className={`${nut} px-2.5 text-sm border border-gray-200 dark:border-gray-700`}><i className="ri-key-2-line" /><span className="hidden sm:inline">API key</span></button>
        </div>
      </header>
      {moKey && (
        <div className="sticky top-14 z-20 bg-white dark:bg-gray-900 border-b border-gray-200 dark:border-gray-800 px-4 py-3 flex flex-wrap items-center gap-2 text-sm">
          <label htmlFor="o-key" className="sr-only">API key</label>
          <input id="o-key" type="password" value={key} onChange={(e) => luu(e.target.value)} onBlur={() => { if (key.trim() !== banDau) location.reload(); }} placeholder="Dán API key RevidAPI (sk_…)"
            className="flex-1 min-w-0 basis-60 px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-950" />
          <a href="https://revidapi.com/dashboard/api-keys" target="_blank" rel="noreferrer" className="text-violet-600">Lấy key</a>
          <span className="text-xs text-gray-500 w-full">Key lưu trong trình duyệt máy này và chỉ gửi tới revidapi.com. Xoá trắng ô rồi bấm ra ngoài để đăng xuất.</span>
        </div>
      )}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6">
        <div className="mb-5 flex items-start gap-3">
          {icon && <span className="w-10 h-10 rounded-xl bg-violet-600 text-white grid place-items-center shrink-0"><i className={`${icon} text-xl`} /></span>}
          <div className="min-w-0"><h1 className="text-xl font-semibold text-gray-900 dark:text-gray-50 [text-wrap:balance]">{tieuDe}</h1>{mo && <p className="text-sm text-gray-500 dark:text-gray-400 mt-0.5 max-w-3xl">{mo}</p>}</div>
        </div>
        {children}
      </main>
    </div>
  );
}
