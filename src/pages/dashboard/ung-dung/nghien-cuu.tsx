import { useCallback, useEffect, useRef, useState } from 'react';
import KhungUngDung from './KhungUngDung';
import CaiDungVideo from './cai-dung-video';
import ChuMarkdown from '../components/ChuMarkdown';
import { listChatModels, type ChatModel } from '../../../lib/chat-api';
import { hoiAI, goiV1 } from '../../../lib/ung-dung';
import { layKhoaTaiKhoan } from '../../../lib/khoa';
import {
  NEN, NEN_TQ, NEN_THAM_KHAO, KHUNG, CREDIT_MOI_LUOT, GIO_MAC_DINH, timDaKenh, locKhung, xepHang, locDoDai, dungTuKhoa, diemTu, DO_DAI, layBinhLuanBai,
  danhDauKiem, bangNguon, csv, baiRaDong, khungDenHan, lanToi,
  type Bai, type Nen, type Khung, type DoDai, type BinhLuan, type Lich,
} from '../../../lib/nghien-cuu';
import { docBo, docLich, ghi, xoa, type BoDuLieu } from '../../../lib/nghien-cuu-db';
import { ghi as ghiNao, docHet as docNao, type TaiLieu } from '../../../lib/van-hanh-db';
import { ngCanhCongTy } from '../../../local/tri-thuc';

/**
 * AI Research — một nút "Lập báo cáo": AI lập kế hoạch tìm → lấy dữ liệu đa kênh + bình luận
 * → AI viết báo cáo có trích [số] nguồn → lưu IndexedDB trên máy khách. Lịch tự chạy khi trang mở.
 */
type Huong = 'tai-lieu' | 'top' | 'trend';
type HoSo = { nganh: string; khuVuc: string; doiThu: string; taiLieu: string; huong: Huong; thuongHieu: string };
const HS_MAC_DINH: HoSo = { nganh: '', khuVuc: '', doiThu: '', taiLieu: '', huong: 'top', thuongHieu: '' };
const HUONG: { id: Huong; ten: string; mo: string }[] = [
  { id: 'top', ten: 'Theo top', mo: 'Video nhiều xem nhất ngành trong 90 ngày' },
  { id: 'trend', ten: 'Theo trend', mo: 'Video đăng 7 ngày qua đang lên nhanh nhất (xem/giờ)' },
  { id: 'tai-lieu', ten: 'Từ tài liệu', mo: 'AI đọc tài liệu doanh nghiệp để ra từ khoá' },
];
type CaiDat = { model: string; khung: Khung; tran: number; nen: Nen[]; doDai?: DoDai };
type Buoc = { ten: string; tt: 'cho' | 'dang' | 'xong' | 'loi'; ghiChu?: string };
type TruyVan = { tu: string; nen: Nen[] };

const KHOA_HS = 'nc-hoso';
const KHOA_CD = 'nc-caidat';
const ID_LICH = 'bao-cao';
const CD_MAC_DINH: CaiDat = { model: '', khung: '7', tran: 100, nen: ['tiktok', 'youtube', 'x', 'fb', 'web'] };
const KHOA_CD_X = 'nc-da-them-x';

const docLs = <T,>(k: string, mac: T): T => { try { return { ...mac, ...JSON.parse(localStorage.getItem(k) || '{}') }; } catch { return mac; } };
const ghiLs = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* bỏ qua */ } };

const LUAT_TRICH = ' Mỗi nhận định PHẢI kết thúc bằng số nguồn trong ngoặc vuông như [3] hoặc [2][7], lấy từ danh sách nguồn. '
  + 'Không có nguồn thì không viết. Không bịa số. Trả lời tiếng Việt, gạch đầu dòng ngắn.';
const HE_KE_HOACH = 'Bạn lập kế hoạch nghiên cứu thị trường Việt Nam. Trả về DUY NHẤT JSON dạng '
  + '{"truyVan":[{"tu":"từ khoá","nen":["tiktok","youtube"]}]}. nen chỉ lấy trong danh sách nền tảng được dùng. '
  + 'Từ khoá tiếng Việt, RIÊNG douyin và kuaishou phải là một truy vấn riêng với từ khoá tiếng Trung giản thể (vd máy lọc nước → 净水器), instagram nên dùng từ tiếng Anh. '
  + 'Tối đa 6 truy vấn: 1-2 về thị trường/đối thủ, còn lại tìm NỖI ĐAU khách theo nhiều cách khác nhau (review, phàn nàn, có nên mua, so sánh, lỗi hay gặp, giá). '
  + 'Từ khoá ngắn 2-5 chữ đúng như khách hàng tự gõ.';
const HE_BAO_CAO = 'Bạn là trưởng phòng nghiên cứu thị trường, viết báo cáo cho chủ doanh nghiệp. Dùng đúng các mục markdown sau: '
  + '## Tóm tắt (3-5 ý quan trọng nhất), ## Xu hướng đang lên, ## Đối thủ & thương hiệu, ## Khách hàng than gì, '
  + '## Video top đúng ngách (bảng 5-10 dòng, xếp theo lượt xem giảm dần: Video [n] | Nền tảng | Lượt xem | Đánh vào nỗi đau nào (lấy từ mục Khách hàng than gì) | Vì sao chạy: câu mở/góc nội dung; CHỈ lấy video thật sự cùng ngách, bỏ video lạc đề dù nhiều view; ghi rõ nếu không đủ video đúng ngách), '
  + '## Chân dung khách hàng (ai, tuổi/nghề nếu thấy, nhu cầu, rào cản mua), ## Tệp khách hàng nên nhắm (2-4 tệp, mỗi tệp một dòng), '
  + '## Hướng tiếp cận & từ khoá (mỗi tệp: kênh, góc nội dung, 3-5 từ khoá/hashtag), '
  + '## Đề xuất hành động (đánh số theo ưu tiên, mỗi đề xuất ghi việc cụ thể làm trong 7 ngày), ## Rủi ro cần theo dõi.' + LUAT_TRICH;

const so = (n: number) => n ? n.toLocaleString('vi-VN') : '—';
const tenNen = (n: Nen) => NEN.find((x) => x.id === n)!.ten;
const the = 'rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900';
const oNhap = 'mt-1 w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50/60 dark:bg-gray-800 text-[15px] text-gray-800 dark:text-gray-100';
const nhan = 'text-xs font-medium text-gray-500 dark:text-gray-400';

function taiCsv(tenTep: string, dong: Record<string, unknown>[]) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv(dong)], { type: 'text/csv;charset=utf-8' }));
  a.download = tenTep.replace(/[^\p{L}\d-]+/gu, '-') + '.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/** Kế hoạch AI → cắt cho vừa trần credit (5 credit/nền tảng/truy vấn, chừa 10 cho bình luận). */
async function lapKeHoach(hs: HoSo, cd: CaiDat, signal?: AbortSignal): Promise<TruyVan[]> {
  const macDinh: TruyVan[] = [
    { tu: hs.nganh, nen: cd.nen.filter((n) => !NEN_TQ.includes(n)) },
    { tu: `${hs.nganh} review`, nen: cd.nen.filter((n) => n !== 'web' && !NEN_TQ.includes(n)) },
    ...hs.doiThu.split(/[,;]/).map((d) => d.trim()).filter(Boolean).slice(0, 2).map((d) => ({ tu: d, nen: ['web', 'tiktok'] as Nen[] })),
  ];
  let ds = macDinh;
  // Model suy luận (deepseek) nghĩ ~60 giây mới trả lời; quá 120 giây mới dùng kế hoạch mặc định.
  const het = AbortSignal.timeout(120000);
  try {
    const ra = await hoiAI(cd.model, [
      { role: 'system', content: HE_KE_HOACH },
      { role: 'user', content: `Hướng tìm: ${HUONG.find((x) => x.id === hs.huong)!.mo}${hs.huong === 'trend' ? ' (thêm chữ như mới, 2026, trend vào từ khoá)' : ''}\n`
        + (hs.taiLieu.trim() ? `Tài liệu doanh nghiệp (trích):\n${hs.taiLieu.slice(0, 6000)}\n` : '')
        + `Ngành/sản phẩm: ${hs.nganh}\nKhu vực: ${hs.khuVuc || 'Việt Nam'}\nĐối thủ đã biết: ${hs.doiThu || 'chưa rõ'}\nNền tảng được dùng: ${cd.nen.join(', ')}` },
    ], signal ? AbortSignal.any([signal, het]) : het);
    const m = /\{[\s\S]*\}/.exec(ra.replace(/```json|```/g, ''));
    const tv = (m ? JSON.parse(m[0]).truyVan : []) as TruyVan[];
    const sach = tv.map((t) => ({ tu: String(t.tu || '').trim(), nen: (t.nen || []).filter((n) => cd.nen.includes(n)) }))
      .filter((t) => t.tu && t.nen.length);
    if (sach.length) ds = sach;
  } catch (e) { if (signal?.aborted) throw e; }
  // Kế hoạch mặc định không có từ khoá tiếng Trung → dịch riêng một câu ngắn để Douyin/Kuaishou không bị bỏ.
  const tq = cd.nen.filter((n) => NEN_TQ.includes(n));
  if (ds === macDinh && tq.length) {
    try {
      const zh = (await hoiAI(cd.model, [{ role: 'user', content: `Dịch sang tiếng Trung giản thể đúng từ người Trung Quốc gõ tìm video, chỉ trả từ khoá, không giải thích: ${hs.nganh}` }],
        signal ? AbortSignal.any([signal, AbortSignal.timeout(90000)]) : AbortSignal.timeout(90000))).split('\n')[0].replace(/["'`。.]/g, '').trim();
      if (/\p{Script=Han}/u.test(zh)) ds = [...ds.slice(0, 2), { tu: zh.slice(0, 30), nen: tq }, ...ds.slice(2)];
    } catch (e) { if (signal?.aborted) throw e; }
  }
  const ra: TruyVan[] = []; let tien = 10;
  for (const t of ds.slice(0, 5)) {
    const nen = t.nen.slice(0, Math.floor((cd.tran - tien) / CREDIT_MOI_LUOT));
    if (!nen.length) break;
    ra.push({ ...t, nen }); tien += nen.length * CREDIT_MOI_LUOT;
  }
  return ra;
}

/** Chạy trọn một báo cáo; báo từng bước qua `bao`. Trả bộ dữ liệu đã lưu. */
async function lapBaoCao(hs: HoSo, cd: CaiDat, nguon: 'tay' | 'lich', daDung: Set<string>, bao: (b: Buoc[]) => void,
                         viet?: (chu: string) => void, signal?: AbortSignal): Promise<BoDuLieu> {
  const buoc: Buoc[] = [
    { ten: 'AI lập kế hoạch tìm kiếm', tt: 'cho' }, { ten: 'Lấy dữ liệu đa kênh', tt: 'cho' },
    { ten: 'Đọc bình luận khách', tt: 'cho' }, { ten: 'AI viết báo cáo & đề xuất', tt: 'cho' },
  ];
  const dat = (i: number, tt: Buoc['tt'], ghiChu?: string) => { buoc[i] = { ...buoc[i], tt, ghiChu }; bao([...buoc]); };
  // Model suy nghĩ ngầm có khi cả phút mới ra chữ đầu: đếm giây để khách biết app không treo.
  const dem = async <T,>(i: number, f: (thoiDem: () => void) => Promise<T>) => {
    const t0 = Date.now();
    const t = setInterval(() => dat(i, 'dang', `AI đang suy nghĩ… ${Math.round((Date.now() - t0) / 1000)} giây`), 1000);
    try { return await f(() => { clearInterval(t); }); } finally { clearInterval(t); }
  };

  dat(0, 'dang');
  const kh = await dem(0, () => lapKeHoach(hs, cd, signal));
  dat(0, 'xong', kh.map((t) => `“${t.tu}”`).join(' · '));

  dat(1, 'dang');
  let tatCa: Bai[] = []; const loi: string[] = []; let credit = 0;
  // Nền tảng trả trống/lỗi ở lượt đầu thì bỏ ở các lượt sau: đỡ tốn credit cho nguồn đang không có dữ liệu.
  const boQua = new Set<Nen>();
  for (const [i, t] of kh.entries()) {
    if (signal?.aborted) throw new DOMException('dừng', 'AbortError');
    const nen = t.nen.filter((n) => !boQua.has(n));
    if (!nen.length) continue;
    dat(1, 'dang', `${i + 1}/${kh.length}: “${t.tu}” trên ${nen.map(tenNen).join(', ')}`);
    const r = await timDaKenh(t.tu, nen);
    credit += nen.length * CREDIT_MOI_LUOT;
    tatCa.push(...r.bai.filter((b) => dungTuKhoa(b, t.tu))); loi.push(...r.loi.map((l) => `“${t.tu}” ${l}`));
    for (const n of nen) if (!r.bai.some((b) => b.nen === n)) boQua.add(n);
  }
  // Chống trùng: bài đã nằm trong báo cáo trước thì không đưa lại (hôm qua chọn rồi, hôm nay không gợi lại).
  const thay = new Set<string>(daDung); const truoc = tatCa.length;
  const moi = tatCa.filter((b) => !thay.has(b.id) && thay.add(b.id));
  const thamKhao = NEN_THAM_KHAO.flatMap((n) => moi.filter((b) => b.nen === n)
    .sort((a, b) => (b.xem || b.thich) - (a.xem || a.thich)).slice(0, 8));
  // Khung khách chọn luôn được tôn trọng; trend chỉ hẹp lại tối đa 7 ngày.
  const khung = hs.huong === 'trend' && !['ngay', '3', '7'].includes(cd.khung) ? '7' : cd.khung;
  tatCa = [...xepHang(locDoDai(locKhung(moi.filter((b) => !NEN_THAM_KHAO.includes(b.nen)), khung), cd.doDai || 'all'), hs.huong), ...thamKhao];
  dat(1, tatCa.length ? 'xong' : 'loi', `${tatCa.length} bài mới${truoc > tatCa.length ? ` · bỏ ${truoc - tatCa.length} trùng/cũ` : ''}${boQua.size ? ` · ${[...boQua].map(tenNen).join(', ')} không có kết quả, đã bỏ qua` : ''}`);
  if (!tatCa.length) throw new Error('Không lấy được dữ liệu nào. ' + loi.slice(0, 3).join('; '));

  dat(2, 'dang');
  const binhLuan: BinhLuan[] = [];
  for (const b of tatCa.filter((x) => x.nen === 'tiktok' || x.nen === 'youtube').slice(0, 2)) {
    try { binhLuan.push(...await layBinhLuanBai(b)); credit += CREDIT_MOI_LUOT; } catch { /* bỏ qua bài lỗi */ }
  }
  dat(2, 'xong', `${binhLuan.length} bình luận`);

  dat(3, 'dang');
  const soNguon = Math.min(tatCa.length, 60);
  // Bộ não: tài liệu shop đã nạp (bảng giá, chính sách…) để đề xuất bám đúng sản phẩm thật, không đoán.
  const nao = await ngCanhCongTy(hs.nganh).catch(() => null);
  const coNao = !!nao && !nao.chu.startsWith('Công ty chưa nạp');
  const bl = binhLuan.slice(0, 60).map((c) => `- "${c.chu.replace(/\s+/g, ' ')}" (${c.thich} thích, bài: ${c.bai})`).join('\n');
  const ra = await dem(3, (thoiDem) => hoiAI(cd.model, [
    { role: 'system', content: HE_BAO_CAO },
    { role: 'user', content: `Doanh nghiệp: ${hs.nganh}${hs.thuongHieu ? ` · Thương hiệu của chính người đọc: ${hs.thuongHieu} (KHÔNG xếp vào đối thủ; nếu nguồn nhắc tới thì ghi là "bạn")` : ''} · Khu vực: ${hs.khuVuc || 'Việt Nam'} · Đối thủ đã biết: ${hs.doiThu || 'chưa rõ'}\n`
      + `Khung thời gian: ${KHUNG.find((k) => k.id === cd.khung)!.ten}\n\nNGUỒN:\n${bangNguon(tatCa, 60)}`
      + (coNao ? `\n\nTÀI LIỆU CỦA CHÍNH DOANH NGHIỆP (Bộ não — chỉ dùng cho Đề xuất hành động và Hướng tiếp cận, ghi "(theo tài liệu của bạn)", không đánh số nguồn, không dùng làm bằng chứng thị trường):\n${nao!.chu.slice(0, 6000)}` : '')
      + (bl ? `\n\nBÌNH LUẬN KHÁCH (trích từ video top, dẫn bằng số nguồn của video đó):\n${bl}` : '') },
  ], signal, (c) => { if (buoc[3].ghiChu !== 'Đang viết…') { thoiDem(); dat(3, 'dang', 'Đang viết…'); } viet?.(c); }));
  const kiem = danhDauKiem(ra, soNguon);
  dat(3, 'xong', `${kiem.daKiem} ý có nguồn${kiem.chuaKiem ? ` · ${kiem.chuaKiem} ý chưa kiểm` : ''}`);

  const bo: BoDuLieu = {
    id: crypto.randomUUID(), ten: hs.nganh, loai: 'bao-cao', tuKhoa: kh.map((t) => t.tu).join(' | '),
    nen: [...new Set(kh.flatMap((t) => t.nen))], luc: Date.now(), nguon, bai: tatCa, binhLuan, phanTich: kiem.chu, credit,
  };
  await ghi('bo', bo);
  await luuVaoNao(bo);
  return bo;
}

export default function NghienCuu() {
  const [hs, setHs] = useState<HoSo>(() => docLs(KHOA_HS, HS_MAC_DINH));
  const [cd, setCd] = useState<CaiDat>(() => {
    const c = docLs(KHOA_CD, CD_MAC_DINH);
    // Cài đặt cũ lưu trước khi có X: bật X một lần.
    try { if (!localStorage.getItem(KHOA_CD_X)) { localStorage.setItem(KHOA_CD_X, '1'); if (!c.nen.includes('x')) c.nen = [...c.nen, 'x']; } } catch { /* bỏ qua */ }
    return c;
  });
  const [models, setModels] = useState<ChatModel[]>([]);
  const [ds, setDs] = useState<BoDuLieu[]>([]);
  const [chon, setChon] = useState<BoDuLieu | null>(null);
  const [lich, setLich] = useState<Lich | null>(null);
  const [buoc, setBuoc] = useState<Buoc[]>([]);
  const [nhap, setNhap] = useState('');
  const [loi, setLoi] = useState('');
  const [moCai, setMoCai] = useState(false);
  const dung = useRef<AbortController | null>(null);
  const dangChay = useRef(false);
  const chay = buoc.some((b) => b.tt === 'dang');

  useEffect(() => { ghiLs(KHOA_HS, hs); }, [hs]);
  useEffect(() => { ghiLs(KHOA_CD, cd); }, [cd]);

  const napLai = useCallback(async () => {
    const [b, l] = await Promise.all([docBo(), docLich()]);
    const bc = b.filter((x) => x.loai === 'bao-cao');
    setDs(bc); setLich(l.find((x) => x.id === ID_LICH) || null);
    return bc;
  }, []);

  useEffect(() => {
    void napLai().then((bc) => setChon((c) => c || bc[0] || null));
    void listChatModels().then((c) => {
      const m = c.data.filter((x) => !x.free && !/review|embed|tts|image/i.test(x.id));
      setModels(m);
      setCd((v) => (v.model && m.some((x) => x.id === v.model)) ? v
        : { ...v, model: m.find((x) => x.id === 'deepseek-v4-pro')?.id || m[0]?.id || '' });
    }).catch(() => {});
  }, [napLai]);

  const batDau = useCallback(async (nguon: 'tay' | 'lich', h = hs) => {
    if (dangChay.current || !h.nganh.trim()) return;
    dangChay.current = true;
    const ac = new AbortController(); dung.current = ac;
    setLoi(''); setNhap(''); setChon(null);
    try {
      const daDung = new Set((await docBo()).flatMap((b) => b.bai.map((x) => x.id)));
      // Bước lấy dữ liệu không nhận tín hiệu huỷ, nên Dừng phải cắt ngay ở đây chứ không chờ bước đó xong.
      const huy = new Promise<never>((_, loi) => ac.signal.addEventListener('abort', () => loi(new Error('Đã dừng.')), { once: true }));
      const bo = await Promise.race([lapBaoCao(h, cd, nguon, daDung, setBuoc, setNhap, ac.signal), huy]);
      await napLai(); setChon(bo); setBuoc([]);
    } catch (e) {
      setBuoc([]);
      setLoi(ac.signal.aborted ? 'Đã dừng.' : e instanceof Error ? e.message : 'Lỗi không rõ');
    } finally { dangChay.current = false; dung.current = null; }
  }, [hs, cd, napLai]);

  // Lịch: chỉ chạy khi trang đang mở, mỗi phút xem khung giờ nào đến hạn.
  const batDauRef = useRef(batDau);
  batDauRef.current = batDau;
  useEffect(() => {
    const quet = async () => {
      const l = (await docLich()).find((x) => x.id === ID_LICH);
      const k = l && khungDenHan(l);
      if (!l || !k || dangChay.current) return;
      await ghi('lich', { ...l, daChay: [...l.daChay.slice(-60), k] });
      await batDauRef.current('lich', { ...docLs(KHOA_HS, HS_MAC_DINH), nganh: l.tuKhoa });
    };
    void quet();
    const t = setInterval(() => void quet(), 60_000);
    return () => clearInterval(t);
  }, []);

  const doiLich = (p: Partial<Lich>) => {
    const l: Lich = { id: ID_LICH, tuKhoa: hs.nganh, nen: ['web'], gio: GIO_MAC_DINH, tuNgay: '', denNgay: '', bat: false, daChay: [], ...lich, ...p };
    setLich(l); void ghi('lich', l); void guiLichMay(l);
  };
  // Cầu nối trên máy giữ một bản lịch để tự nghiên cứu → dựng video cả khi trình duyệt đã tắt.
  const [lichMay, setLichMay] = useState<'' | 'ok' | 'khong'>('');
  useEffect(() => { void fetch(CAU + '/suc-khoe', { signal: AbortSignal.timeout(3000) }).then((r) => setLichMay(r.ok ? 'ok' : 'khong'), () => setLichMay('khong')); }, []);
  const guiLichMay = async (l: Lich) => {
    try {
      const khoa = await layKhoaTaiKhoan();
      const r = await fetch(CAU + '/lich', { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': khoa },
        body: JSON.stringify({ bat: l.bat, tuKhoa: l.tuKhoa, gio: l.gio, huong: hs.huong === 'trend' ? 'trend' : 'top',
          nganh: hs.thuongHieu || hs.nganh, moTa: hs.taiLieu.slice(0, 3000) }), signal: AbortSignal.timeout(4000) });
      setLichMay(r.ok ? 'ok' : 'khong');
    } catch { setLichMay('khong'); }
  };
  const gioLich = lich?.gio || GIO_MAC_DINH;

  return (
    <KhungUngDung duong="/dashboard/ung-dung/nghien-cuu" tieuDe="AI Research" icon="ri-search-eye-line"
      mo="Nhập ngành của bạn, AI tự tìm trên TikTok, YouTube, Facebook, X, Google, Instagram, Douyin, Kuaishou và quảng cáo TikTok, đọc bình luận khách rồi viết báo cáo kèm đề xuất. Dữ liệu lưu trên máy bạn.">
      <div className="grid gap-5 lg:grid-cols-[15rem_1fr]">
        <aside className="order-2 lg:order-1">
          <div className="flex items-center justify-between mb-2">
            <h2 className={nhan + ' uppercase tracking-wide'}>Báo cáo đã lập</h2>
            <button type="button" onClick={() => { setChon(null); setLoi(''); }}
              className="text-xs text-[#2f9e44] hover:underline"><i className="ri-add-line" />Mới</button>
          </div>
          {!ds.length && <p className="text-sm text-gray-500 dark:text-gray-400">Chưa có báo cáo. Báo cáo bạn lập sẽ nằm ở đây.</p>}
          <ul className="flex flex-col gap-1 max-h-[70vh] overflow-y-auto">
            {ds.map((b) => (
              <li key={b.id}>
                <button type="button" onClick={() => { if (!chay) { setChon(b); setLoi(''); } }}
                  className={`w-full text-left px-3 py-2 rounded-lg text-sm transition-colors ${chon?.id === b.id
                    ? 'bg-[#2f9e44]/10 text-[#2f9e44]' : 'text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800'}`}>
                  <span className="block font-medium truncate">{b.ten}</span>
                  <span className="block text-xs opacity-70">
                    {new Date(b.luc).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' })}
                    {b.nguon === 'lich' && <> · <i className="ri-time-line" /> theo lịch</>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </aside>

        <section className="order-1 lg:order-2 min-w-0 flex flex-col gap-4">
          <form className={`${the} p-5`} onSubmit={(e) => { e.preventDefault(); void batDau('tay'); }}>
            <div className="grid gap-3 sm:grid-cols-[2fr_1fr]">
              <label className={nhan}>Bạn kinh doanh gì?
                <input id="nc-nganh" className={oNhap} placeholder="VD: máy lọc nước gia đình" value={hs.nganh}
                  onChange={(e) => setHs({ ...hs, nganh: e.target.value })} />
              </label>
              <label className={nhan}>Khu vực
                <input id="nc-khuvuc" className={oNhap} placeholder="Toàn quốc" value={hs.khuVuc}
                  onChange={(e) => setHs({ ...hs, khuVuc: e.target.value })} />
              </label>
              <label className={nhan}>Đối thủ đã biết (không bắt buộc, cách nhau bằng dấu phẩy)
                <input id="nc-doithu" className={oNhap} placeholder="VD: Karofi, Kangaroo" value={hs.doiThu}
                  onChange={(e) => setHs({ ...hs, doiThu: e.target.value })} />
              </label>
              <label className={nhan}>Thương hiệu của bạn
                <input id="nc-thuonghieu" className={oNhap} placeholder="Để AI không xếp bạn vào đối thủ" value={hs.thuongHieu}
                  onChange={(e) => setHs({ ...hs, thuongHieu: e.target.value })} />
              </label>
              <div className="sm:col-span-2">
                <span className={nhan}>Tìm theo hướng</span>
                <div className="mt-1 grid gap-2 sm:grid-cols-3" role="radiogroup">
                  {HUONG.map((x) => (
                    <button key={x.id} type="button" role="radio" aria-checked={hs.huong === x.id} onClick={() => setHs({ ...hs, huong: x.id })}
                      className={`text-left px-3 py-2 rounded-lg border text-sm ${hs.huong === x.id ? 'border-[#2f9e44] bg-[#2f9e44]/10' : 'border-gray-200 dark:border-gray-700'}`}>
                      <b className={`font-medium ${hs.huong === x.id ? 'text-[#2f9e44]' : 'text-gray-800 dark:text-gray-100'}`}>{x.ten}</b>
                      <span className="block text-xs text-gray-500 dark:text-gray-400">{x.mo}</span>
                    </button>
                  ))}
                </div>
              </div>
              {hs.huong === 'tai-lieu' && (
                <label className={`${nhan} sm:col-span-2`}>Dán tài liệu doanh nghiệp (giới thiệu, sản phẩm, bảng giá…)
                  <textarea id="nc-tailieu" rows={4} className={oNhap} value={hs.taiLieu}
                    onChange={(e) => setHs({ ...hs, taiLieu: e.target.value })} />
                </label>
              )}
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              {chay
                ? <button type="button" onClick={() => dung.current?.abort()} className="h-10 px-5 rounded-lg border border-gray-300 dark:border-gray-600 font-medium text-gray-700 dark:text-gray-200">
                    <i className="ri-stop-circle-line mr-1" />Dừng</button>
                : <button type="submit" disabled={!hs.nganh.trim() || !cd.model || !cd.nen.length}
                    className="h-10 px-5 rounded-lg bg-[#2f9e44] hover:bg-[#278a3a] disabled:opacity-50 text-white font-medium">
                    <i className="ri-file-chart-line mr-1" />Lập báo cáo</button>}
              <span className="text-xs text-gray-500 dark:text-gray-400">Tối đa {cd.tran} credit dữ liệu + token AI · bài trong {KHUNG.find((k) => k.id === cd.khung)!.ten.toLowerCase()}</span>
              <button type="button" onClick={() => setMoCai(!moCai)} aria-expanded={moCai}
                className="ml-auto text-sm text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white">
                <i className="ri-settings-3-line mr-1" />Nâng cao{lich?.bat && <span className="ml-1 text-[#2f9e44]">· lịch bật</span>}
              </button>
            </div>

            {moCai && (
              <div className="mt-4 pt-4 border-t border-gray-100 dark:border-gray-800 grid gap-4 sm:grid-cols-2">
                <label className={nhan}>Model AI
                  <select id="nc-model" value={cd.model} onChange={(e) => setCd({ ...cd, model: e.target.value })} className={oNhap}>
                    {models.map((m) => <option key={m.id} value={m.id}>{m.label || m.id}</option>)}
                  </select>
                </label>
                <label className={nhan}>Trần credit dữ liệu mỗi báo cáo
                  <input id="nc-tran" type="number" min={20} step={5} value={cd.tran} className={oNhap}
                    onChange={(e) => setCd({ ...cd, tran: Math.max(20, Number(e.target.value) || 20) })} />
                </label>
                <div>
                  <span className={nhan}>Chỉ lấy bài trong</span>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {KHUNG.map((k) => (
                      <button key={k.id} type="button" onClick={() => setCd({ ...cd, khung: k.id })}
                        className={`px-2.5 py-1 rounded-md text-sm border ${cd.khung === k.id ? 'border-[#2f9e44] bg-[#2f9e44]/10 text-[#2f9e44]' : 'border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300'}`}>{k.ten}</button>
                    ))}
                  </div>
                </div>
                <div>
                  <span className={nhan}>Độ dài video</span>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {DO_DAI.map((d) => (
                      <button key={d.id} type="button" onClick={() => setCd({ ...cd, doDai: d.id })}
                        className={`px-2.5 py-1 rounded-md text-sm border ${(cd.doDai || 'all') === d.id ? 'border-[#2f9e44] bg-[#2f9e44]/10 text-[#2f9e44]' : 'border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300'}`}>{d.ten}</button>
                    ))}
                  </div>
                </div>
                <div>
                  <span className={nhan}>Nền tảng được tìm</span>
                  <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
                    {NEN.map((n) => (
                      <label key={n.id} className="text-sm text-gray-700 dark:text-gray-200 flex items-center gap-1.5">
                        <input type="checkbox" checked={cd.nen.includes(n.id)} className="accent-[#2f9e44]"
                          onChange={(e) => setCd({ ...cd, nen: e.target.checked ? [...cd.nen, n.id] : cd.nen.filter((x) => x !== n.id) })} />
                        {n.ten}
                      </label>
                    ))}
                  </div>
                </div>
                <div className="sm:col-span-2 rounded-xl bg-gray-50 dark:bg-gray-800/60 p-3">
                  <label className="flex items-center gap-2 text-sm font-medium text-gray-800 dark:text-gray-100">
                    <input type="checkbox" className="accent-[#2f9e44]" checked={!!lich?.bat} disabled={!hs.nganh.trim()}
                      onChange={(e) => doiLich({ bat: e.target.checked, tuKhoa: hs.nganh })} />
                    Tự lập báo cáo theo lịch mỗi ngày
                  </label>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    {Array.from({ length: 18 }, (_, i) => i + 6).map((g) => {
                      const co = gioLich.includes(g);
                      return (
                        <button key={g} type="button" aria-pressed={co}
                          onClick={() => doiLich({ gio: co ? gioLich.filter((x) => x !== g) : [...gioLich, g].sort((a, b) => a - b) })}
                          className={`w-10 h-8 rounded-md text-xs tabular-nums border ${co ? 'border-[#2f9e44] bg-[#2f9e44] text-white' : 'border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300'}`}>{g}h</button>
                      );
                    })}
                  </div>
                  <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
                    {lich?.bat ? `Lần tới: ${lanToi(lich)}. ` : ''}{lichMay === 'ok'
                      ? `Bộ dựng trên máy đã nhận lịch: đến giờ tự tìm video ${hs.huong === 'trend' ? 'trend 7 ngày' : 'top 90 ngày'}, đọc bình luận lấy nỗi đau rồi dựng video vào thư mục ket-qua, kể cả khi đã tắt trình duyệt.`
                      : `Chưa thấy bộ dựng trên máy nên chỉ lập báo cáo khi trang này đang mở. Cài bộ dựng ở dưới để lịch tự ra video.`} Mỗi lần tối đa {cd.tran} credit dữ liệu.
                  </p>
                </div>
              </div>
            )}
          </form>

          {loi && <p className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-700 dark:text-red-300">{loi}</p>}

          {buoc.length > 0 && (
            <div className={`${the} p-5`}>
              <ol className="flex flex-col gap-2.5">
                {buoc.map((b) => (
                  <li key={b.ten} className="flex items-start gap-2.5 text-sm">
                    <span className="mt-0.5 w-5 h-5 shrink-0 flex items-center justify-center">
                      {b.tt === 'dang' ? <span className="w-4 h-4 border-2 border-[#2f9e44] border-t-transparent rounded-full animate-spin" />
                        : b.tt === 'xong' ? <i className="ri-checkbox-circle-fill text-[#2f9e44] text-lg" />
                        : b.tt === 'loi' ? <i className="ri-error-warning-fill text-red-500 text-lg" />
                        : <i className="ri-checkbox-blank-circle-line text-gray-300 dark:text-gray-600 text-lg" />}
                    </span>
                    <span className={b.tt === 'cho' ? 'text-gray-400 dark:text-gray-500' : 'text-gray-800 dark:text-gray-100'}>
                      {b.ten}{b.ghiChu && <span className="block text-xs text-gray-500 dark:text-gray-400">{b.ghiChu}</span>}
                    </span>
                  </li>
                ))}
              </ol>
              {nhap && <div className="mt-4 pt-4 border-t border-gray-100 dark:border-gray-800"><ChuMarkdown chu={nhap} /></div>}
            </div>
          )}

          {chon && !chay && <BaoCao bo={chon} model={cd.model} luu={async (b) => { await ghi('bo', b); setChon(b); }} xoaDi={async () => { await xoa('bo', chon.id); const bc = await napLai(); setChon(bc[0] || null); }} />}

          {!chon && !chay && !loi && (
            <div className={`${the} p-6 text-sm text-gray-600 dark:text-gray-300`}>
              <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100 mb-3">Báo cáo gồm những gì</h2>
              <ul className="grid gap-3 sm:grid-cols-2">
                {[
                  ['ri-lightbulb-flash-line', 'Tóm tắt', 'Ba đến năm điều quan trọng nhất trong khung thời gian bạn chọn.'],
                  ['ri-line-chart-line', 'Xu hướng', 'Chủ đề, video, bài đang lên trong ngành.'],
                  ['ri-team-line', 'Đối thủ', 'Thương hiệu và kênh xuất hiện nhiều nhất.'],
                  ['ri-chat-quote-line', 'Khách than gì', 'Tìm nỗi đau theo nhiều cách: review, phàn nàn, so sánh, giá.'],
                  ['ri-user-heart-line', 'Chân dung & tệp khách', 'Ai mua, vì sao chưa mua, nên nhắm tệp nào.'],
                  ['ri-focus-3-line', 'Hướng tiếp cận', 'Mỗi tệp: kênh, góc nội dung, từ khoá nên dùng.'],
                  ['ri-list-ordered', 'Đề xuất hành động', 'Việc cụ thể làm trong 7 ngày, xếp theo ưu tiên.'],
                  ['ri-links-line', 'Không trùng lặp', 'Bài đã có trong báo cáo trước sẽ không bị đưa lại.'],
                ].map(([ic, t, m]) => (
                  <li key={t} className="flex gap-2.5"><i className={`${ic} text-lg text-[#2f9e44]`} />
                    <span><b className="font-medium text-gray-900 dark:text-gray-100">{t}</b><br />{m}</span></li>
                ))}
              </ul>
            </div>
          )}
        </section>
      </div>
      <VideoDaDung />
      <div className="mt-6"><CaiDungVideo /></div>
    </KhungUngDung>
  );
}

const HE_NOI_DUNG = 'Bạn là người làm nội dung cho doanh nghiệp nhỏ Việt Nam. Từ báo cáo thị trường dưới đây, viết sẵn để đăng ngay, markdown, đúng các mục: '
  + '## 3 kịch bản video ngắn (mỗi cái: câu mở 3 giây đầu, 3-5 cảnh, lời kêu gọi cuối, hashtag; nhắm một nỗi đau trong báo cáo), '
  + '## 2 bài đăng Facebook (mỗi bài 80-150 chữ, có câu mở gây chú ý, kết bằng lời mời nhắn tin), '
  + '## Lịch đăng 7 ngày (bảng: Ngày | Kênh | Nội dung nào | Giờ đăng). Viết tự nhiên, không hứa quá, không bịa số liệu.';

/** Sau báo cáo: bấm một nút ra bài đăng sẵn, rồi đi tiếp sang đăng bài / tìm khách. */
const VIDEO: Nen[] = ['tiktok', 'youtube', 'instagram', 'douyin', 'kuaishou', 'qc'];
const HE_LAM_LAI = 'Bạn là biên kịch video ngắn cho doanh nghiệp Việt Nam. Từ một video đang chạy tốt (có thể tiếng Trung/Anh), '
  + 'viết kịch bản video MỚI 30-45 giây cho doanh nghiệp này: giữ góc nội dung và cấu trúc câu mở đã giúp video chạy, '
  + 'nhưng lời, cảnh quay và sản phẩm là của doanh nghiệp, không chép nguyên. Gồm: Câu mở 3 giây, bảng cảnh (giây | hình | lời), chữ trên màn, CTA, 5 hashtag. '
  + 'Dòng cuối cùng ghi đúng dạng: PROMPT VIDEO: <một câu tiếng Anh tả cảnh quay chính, dọc 9:16, không chữ, không logo> để đưa vào AI tạo video.';

/** Video top: tải bản gốc (reup) hoặc viết kịch bản làm lại theo góc của nó. */
// Cầu nối dựng video chạy trên máy khách (node may-chu.mjs). Trang chỉ gửi lệnh và đọc tiến độ; dựng, giọng, Remotion đều chạy trên máy.
const CAU = 'http://127.0.0.1:8791';
// Bản chạy riêng không có Video Studio, Tìm khách: mở các trang đó trên revidapi.com.
const WEB = 'https://revidapi.com';
const CHE_DO = [
  { id: 'tu-dong', ten: 'Tự động', ghi: 'Video nước ngoài thì dịch sang tiếng Việt, video tiếng Việt thì viết lại + cắt sản phẩm' },
  { id: 'dich', ten: 'Dịch sang tiếng Việt', ghi: 'Video nước ngoài: nghe lời, dịch, lồng giọng Việt, làm mờ phụ đề cũ' },
  { id: 'viet-lai', ten: 'Viết lại + cắt sản phẩm', ghi: 'Cắt cảnh chỉ có sản phẩm từ video gốc, ghép Pexels, giọng mới' },
  { id: 'tao-moi', ten: 'Video mới theo mẫu', ghi: 'Góc kể khác, dùng tư liệu gốc + ảnh/video của bạn' },
] as const;
const KIEU = [
  { id: 'lam-lai', ten: 'Làm lại video gốc' }, { id: 'noi-dau', ten: 'Nỗi đau → giải pháp' }, { id: 'huong-dan', ten: 'Hướng dẫn dùng' }, { id: 'so-sanh', ten: 'So sánh' },
  { id: 'truoc-sau', ten: 'Trước / sau' }, { id: 'review', ten: 'Review thật' }, { id: 'hoi-dap', ten: 'Hỏi đáp' },
  { id: 'khuyen-mai', ten: 'Khuyến mãi' }, { id: 'cau-chuyen', ten: 'Câu chuyện' }, { id: 'meme', ten: 'Hài / meme' },
] as const;
const GIONG = [
  { id: '9019', ten: 'Giọng: Vy Tin Tức' }, { id: '9007', ten: 'Giọng: Adam 1 (Bắc)' }, { id: '9005', ten: 'Giọng: Adam 2 (Nam)' },
  { id: '9038', ten: 'Giọng: Adam 3 (Nam)' }, { id: '9039', ten: 'Giọng: Adam 4 (Nam)' },
] as const;
const NGUON_CANH = [
  { id: 'pexels', ten: 'Cảnh Pexels' }, { id: 'anh-ai', ten: 'Ảnh AI' }, { id: 'video-ai', ten: 'Video AI (tối đa 3 cảnh)' },
] as const;
// Mỗi gạch đầu dòng trong mục "Khách hàng than gì" của báo cáo là một nỗi đau riêng, kèm dẫn chứng.
const tachNoiDau = (phanTich?: string) => ((/##[^\n#]*(?:than gì|[Nn]ỗi đau)[^\n]*\n([\s\S]*?)(?=\n## |$)/.exec(phanTich || '')?.[1]) || '')
  .split('\n').filter((d) => !/^\s*(?:#|\|)/.test(d)).map((d) => d.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').replace(/\[\d+\]/g, '').replace(/\*\*/g, '').trim())
  .filter((d) => d.length > 8).slice(0, 12);
type Viec = { khoa: string; nhan: string; id?: string; trangThai: string; nhatKy: string[]; tep?: string; loi?: string };

/** Phần báo cáo nói về đúng video này (dòng bảng Video top [n] + bình luận của nó) — để bộ dựng làm lại theo lý do video chạy. */
function nghienCuuVideo(bo: BoDuLieu, b: Bai) {
  const n = bo.bai.findIndex((x) => x.link === b.link) + 1;
  const dong = n ? (bo.phanTich || '').split('\n').filter((d) => d.includes(`[${n}]`) && /^\s*\|/.test(d)).slice(0, 2).join('\n') : '';
  const bl = (bo.binhLuan || []).filter((c) => c.link === b.link || c.bai === b.id).sort((x, y) => y.thich - x.thich)
    .slice(0, 8).map((c) => `"${c.chu.slice(0, 140)}"`).join('\n');
  return [dong && `Báo cáo phân tích video này (vì sao chạy, đánh vào nỗi đau nào):\n${dong}`, bl && `Bình luận thật dưới video này:\n${bl}`].filter(Boolean).join('\n\n');
}

function DungTrenMay({ b, bo, tuChay }: { b: Bai; bo: BoDuLieu; tuChay?: boolean }) {
  const [cheDo, setCheDo] = useState<string>('tu-dong');
  const [thuMuc, setThuMuc] = useState('');
  const [ai, setAi] = useState(false);
  const [nguonCanh, setNguonCanh] = useState<string>('pexels');
  const [giong, setGiong] = useState('9019');
  const [xungHo, setXungHo] = useState('');
  const [vanPhong, setVanPhong] = useState('');
  const dsNoiDau = tachNoiDau(bo.phanTich);
  const [chonDau, setChonDau] = useState<number[]>(() => (dsNoiDau.length ? [0] : []));
  const [chonKieu, setChonKieu] = useState<string[]>(['lam-lai']);
  const [viec, setViec] = useState<Viec[]>([]);
  const [loi, setLoi] = useState('');
  const [chuaCai, setChuaCai] = useState(false);
  const hen = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearInterval(hen.current), []);
  const lat = <T,>(ds: T[], x: T) => (ds.includes(x) ? ds.filter((y) => y !== x) : [...ds, x]);
  const bat = async () => {
    setLoi(''); setChuaCai(false); window.clearInterval(hen.current);
    // Dịch thì chỉ một video; còn lại mỗi cặp nỗi đau × kiểu là một video.
    const cap = cheDo === 'dich' ? [{ dau: -1, kieu: '' }]
      : (chonDau.length ? chonDau : [-1]).flatMap((dau) => chonKieu.map((kieu) => ({ dau, kieu })));
    const ds: Viec[] = cap.map((c) => ({ khoa: `${c.dau}-${c.kieu}`, nhan: [KIEU.find((k) => k.id === c.kieu)?.ten, dsNoiDau[c.dau]?.slice(0, 60)].filter(Boolean).join(' · ') || 'Video', trangThai: 'cho', nhatKy: [] }));
    setViec(ds);
    try {
      const khoa = await layKhoaTaiKhoan();
      for (const [i, c] of cap.entries()) {
        const dau = dsNoiDau[c.dau];
        const r = await fetch(`${CAU}/dung`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': khoa },
          body: JSON.stringify({ url: b.link, nen: b.nen, cheDo, thuMuc: thuMuc.trim() || undefined, ai, nganh: bo.ten,
            noiDau: (dau || dsNoiDau.join('; ')).slice(0, 500) || undefined, kieu: c.kieu || undefined,
            gocNoiDung: [dau && `Nỗi đau chọn từ nghiên cứu mạng xã hội, kèm dẫn chứng: ${dau}`, nghienCuuVideo(bo, b)].filter(Boolean).join('\n\n').slice(0, 2000) || undefined,
            canhDoiSong: cheDo === 'dich' ? undefined : nguonCanh, giong,
            xungHo: xungHo.trim() || undefined, vanPhong: vanPhong.trim().slice(0, 500) || undefined }) });
        const j = await r.json();
        if (!r.ok) throw new Error(j.loi || `Lỗi ${r.status}`);
        ds[i] = { ...ds[i], id: j.id };
      }
      setViec([...ds]);
      hen.current = window.setInterval(async () => {
        const moi = await Promise.all(ds.map(async (d) => (d.trangThai === 'xong' || d.trangThai === 'loi' || d.trangThai === 'da-dung' ? d
          : await fetch(`${CAU}/viec/${d.id}`).then(async (r) => r.status === 404
            ? { ...d, trangThai: 'loi', loi: 'Máy dựng vừa khởi động lại nên việc này đã mất. Bấm dựng lại.' }
            : { ...d, ...((await r.json().catch(() => null)) || {}) }).catch(() => d))));
        ds.splice(0, ds.length, ...moi); setViec(moi);
        if (moi.every((d) => d.trangThai === 'xong' || d.trangThai === 'loi' || d.trangThai === 'da-dung')) window.clearInterval(hen.current);
      }, 3000);
    } catch (e) {
      setViec([]);
      if (e instanceof TypeError) setChuaCai(true); else setLoi((e as Error).message);
    }
  };
  const dung = async () => {
    await Promise.all(viec.filter((d) => d.id && (d.trangThai === 'cho' || d.trangThai === 'dang-chay'))
      .map((d) => fetch(`${CAU}/viec/${d.id}/dung`, { method: 'POST' }).catch(() => null)));
    window.clearInterval(hen.current);
    setViec((ds) => ds.map((d) => (d.trangThai === 'cho' || d.trangThai === 'dang-chay' ? { ...d, trangThai: 'da-dung', loi: 'Đã dừng' } : d)));
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (tuChay) void bat(); }, []);
  const dangChay = viec.some((d) => d.trangThai === 'cho' || d.trangThai === 'dang-chay');
  const soVideo = cheDo === 'dich' ? 1 : Math.max(1, chonDau.length) * chonKieu.length;
  const nut = (bat: boolean) => `cursor-pointer rounded-full border px-2.5 py-1 ${bat ? 'border-[#2f9e44] text-[#2f9e44] bg-[#2f9e44]/5' : 'border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300'}`;
  return (
    <div className="mt-2 rounded-lg border border-gray-200 dark:border-gray-700 p-3 text-xs">
      <div className="flex flex-wrap gap-2">
        {CHE_DO.map((c) => (
          <label key={c.id} title={c.ghi} className={`cursor-pointer rounded-full border px-2.5 py-1 ${cheDo === c.id ? 'border-[#2f9e44] text-[#2f9e44] bg-[#2f9e44]/5' : 'border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300'}`}>
            <input type="radio" name={`cd-${b.id}`} className="sr-only" checked={cheDo === c.id} onChange={() => setCheDo(c.id)} />{c.ten}
          </label>
        ))}
      </div>
      <p className="mt-1.5 text-gray-500">{CHE_DO.find((c) => c.id === cheDo)?.ghi}</p>
      {cheDo !== 'dich' && (
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <input value={thuMuc} onChange={(e) => setThuMuc(e.target.value)} placeholder="Thư mục ảnh/video sản phẩm trên máy (tuỳ chọn), vd /Users/ban/san-pham"
            className="flex-1 min-w-[14rem] rounded-md border border-gray-200 dark:border-gray-700 bg-transparent px-2 py-1" />
          <label className="flex items-center gap-1.5 text-gray-600 dark:text-gray-300"><input type="checkbox" checked={ai} onChange={(e) => setAi(e.target.checked)} />Thiếu cảnh thì tạo ảnh AI</label>
          <select value={giong} onChange={(e) => setGiong(e.target.value)} className="rounded-md border border-gray-200 dark:border-gray-700 bg-transparent px-2 py-1">
            {GIONG.map((g) => <option key={g.id} value={g.id}>{g.ten}</option>)}
          </select>
          <input value={xungHo} onChange={(e) => setXungHo(e.target.value)} placeholder="Xưng hô, vd: anh — các vợ"
            className="w-44 rounded-md border border-gray-200 dark:border-gray-700 bg-transparent px-2 py-1" />
          <input value={vanPhong} onChange={(e) => setVanPhong(e.target.value)} placeholder="Văn phong, vd: hài hước, lầy lội, thông tin chuẩn"
            className="flex-1 min-w-[14rem] rounded-md border border-gray-200 dark:border-gray-700 bg-transparent px-2 py-1" />
        </div>
      )}
      {cheDo !== 'dich' && (
        <div className="mt-3 space-y-2">
          <p className="font-medium text-gray-700 dark:text-gray-200">Nỗi đau từ nghiên cứu (chọn nhiều)</p>
          {dsNoiDau.length ? (
            <div className="flex flex-col gap-1">
              {dsNoiDau.map((d, i) => (
                <label key={i} className="flex items-start gap-1.5 text-gray-600 dark:text-gray-300">
                  <input type="checkbox" className="mt-0.5 accent-[#2f9e44]" checked={chonDau.includes(i)} onChange={() => setChonDau(lat(chonDau, i))} />{d}
                </label>
              ))}
            </div>
          ) : <p className="text-gray-500">Báo cáo chưa có mục "Khách hàng than gì" — video sẽ tự chọn nỗi đau chung của ngành.</p>}
          <p className="font-medium text-gray-700 dark:text-gray-200">Kiểu video (chọn nhiều)</p>
          <div className="flex flex-wrap gap-2">
            {KIEU.map((k) => (
              <label key={k.id} className={nut(chonKieu.includes(k.id))}>
                <input type="checkbox" className="sr-only" checked={chonKieu.includes(k.id)} onChange={() => setChonKieu(chonKieu.includes(k.id) && chonKieu.length === 1 ? chonKieu : lat(chonKieu, k.id))} />{k.ten}
              </label>
            ))}
          </div>
          <p className="font-medium text-gray-700 dark:text-gray-200">Cảnh minh hoạ đời sống</p>
          <div className="flex flex-wrap gap-2">
            {NGUON_CANH.map((n) => (
              <label key={n.id} className={nut(nguonCanh === n.id)}>
                <input type="radio" name={`nc-${b.id}`} className="sr-only" checked={nguonCanh === n.id} onChange={() => setNguonCanh(n.id)} />{n.ten}
              </label>
            ))}
          </div>
        </div>
      )}
      <div className="mt-2 flex items-center gap-3">
        <button type="button" onClick={() => void bat()} disabled={!!dangChay} className="rounded-md bg-[#2f9e44] px-3 py-1.5 font-medium text-white disabled:opacity-50">
          <i className="ri-play-circle-line mr-1" />{dangChay ? 'Đang dựng…' : `Dựng ${soVideo} video trên máy`}
        </button>
        {dangChay && <button type="button" onClick={() => void dung()} className="rounded-md border border-red-300 px-3 py-1.5 font-medium text-red-600"><i className="ri-stop-circle-line mr-1" />Dừng</button>}
        <span className="text-gray-500">{soVideo > 1 ? `${soVideo} video = ${cheDo === 'dich' ? 1 : Math.max(1, chonDau.length)} nỗi đau × ${chonKieu.length} kiểu. ` : ''}Mỗi video khoảng 55 credit (giọng, nhận dạng hình){nguonCanh !== 'pexels' && cheDo !== 'dich' ? ', cộng ảnh/video AI' : ''}.</span>
      </div>
      {loi && <p className="mt-2 text-red-600">{loi}</p>}
      {chuaCai && (
        <div className="mt-2">
          <p className="mb-2 text-amber-700 dark:text-amber-300">Máy này chưa chạy bộ dựng video. Dán lệnh dưới vào Terminal (một lần), xong bấm lại "Dựng video trên máy".</p>
          <CaiDungVideo gon />
        </div>
      )}
      {viec.map((v) => (
        <div key={v.khoa} className="mt-2 border-t border-gray-100 dark:border-gray-800 pt-2">
          <p className="font-medium text-gray-700 dark:text-gray-200">{v.nhan}</p>
          {v.trangThai !== 'xong' && <pre className="mt-1 max-h-32 overflow-auto whitespace-pre-wrap text-gray-500">{v.loi || v.nhatKy.slice(-4).join('\n') || 'Đang xếp hàng…'}</pre>}
          {v.tep && (
            <div className="mt-1">
              <video src={CAU + v.tep} controls className="max-h-96 rounded-md bg-black" />
              <a href={CAU + v.tep} target="_blank" rel="noreferrer" className="mt-1 inline-block font-medium text-[#2f9e44] hover:underline"><i className="ri-download-2-line mr-1" />Mở / tải video</a>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

function VideoLamLai({ ds, model, bo }: { ds: Bai[]; model: string; bo: BoDuLieu }) {
  const [trang, setTrang] = useState<Record<string, string>>({});
  const [file, setFile] = useState<Record<string, string>>({});
  const [kb, setKb] = useState<{ id: string; chu: string } | null>(null);
  const [moDung, setMoDung] = useState('');
  const [tuDong, setTuDong] = useState(false);
  const top = ds.filter((b) => b.nen !== 'qc').slice(0, 3).map((b) => b.id);
  const dat = (id: string, v: string) => setTrang((t) => ({ ...t, [id]: v }));
  const tai = async (b: Bai) => {
    dat(b.id, 'Đang lấy link…');
    try {
      const j = await goiV1<any>('/v1/download', { url: b.link });
      const u = j?.video_url || j?.data?.video_url;
      if (!u) throw new Error('Không lấy được file video');
      setFile((f) => ({ ...f, [b.id]: u })); dat(b.id, '');
    } catch (e) { dat(b.id, e instanceof Error ? e.message : 'Lỗi tải'); }
  };
  const lamLai = async (b: Bai) => {
    setKb({ id: b.id, chu: '' });
    try {
      const r = await hoiAI(model, [{ role: 'system', content: HE_LAM_LAI }, { role: 'user', content:
        `Doanh nghiệp: ${bo.ten}\nNỗi đau khách (từ báo cáo):\n${tachNoiDau(bo.phanTich).join('\n').replace(/\[\d+\]/g, '').slice(0, 1500)}\n\nVIDEO MẪU (${tenNen(b.nen)}, ${b.xem ? b.xem + ' xem, ' : ''}${b.thich} thích): ${b.tieuDe}` }],
        AbortSignal.timeout(180000), (c) => setKb({ id: b.id, chu: c }));
      if (!r) setKb({ id: b.id, chu: 'AI không trả lời. Bấm lại hoặc đổi model.' });
    } catch (e) { setKb({ id: b.id, chu: e instanceof Error && e.name !== 'TimeoutError' ? e.message : 'AI trả lời quá 3 phút. Bấm lại hoặc đổi model nhanh hơn.' }); }
  };
  return (
    <div className="mt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-semibold text-gray-800 dark:text-gray-100">Video mẫu để reup hoặc làm lại</h4>
        {!tuDong && ds.some((b) => b.nen !== 'qc') && <button type="button" onClick={() => setTuDong(true)} className="text-xs font-medium text-[#2f9e44] hover:underline"><i className="ri-magic-line mr-0.5" />Dựng tự động 3 video top</button>}
      </div>
      {tuDong && <p className="mt-1 text-xs text-gray-500">Đang dựng lần lượt trên máy bạn: video nước ngoài được dịch sang tiếng Việt, video tiếng Việt được viết lại và cắt cảnh sản phẩm.</p>}
      <ul className="mt-2 divide-y divide-gray-100 dark:divide-gray-800 text-sm">
        {ds.map((b) => (
          <li key={b.id} className="py-2.5">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <a href={b.link} target="_blank" rel="noreferrer" className="flex-1 min-w-[12rem] text-gray-700 dark:text-gray-200 hover:text-[#2f9e44] line-clamp-1">
                <span className="text-gray-400 mr-1.5">{tenNen(b.nen)}</span>{b.tieuDe || '(không có mô tả)'}
              </a>
              <span className="text-xs text-gray-500 tabular-nums">{b.xem ? `${b.xem.toLocaleString('vi')} xem` : `${b.thich.toLocaleString('vi')} thích`}{b.ngay ? ` · ${new Date(b.ngay).toLocaleDateString('vi-VN')}` : ''}{b.giay ? ` · ${Math.floor(b.giay / 60)}:${String(b.giay % 60).padStart(2, '0')}` : ''}</span>
              {b.nen !== 'qc' && <button type="button" onClick={() => void tai(b)} className="text-xs font-medium text-gray-600 dark:text-gray-300 hover:text-[#2f9e44]"><i className="ri-download-2-line mr-0.5" />Tải gốc để reup · 5 credit</button>}
              <button type="button" onClick={() => void lamLai(b)} disabled={!model} className="text-xs font-medium text-[#2f9e44] hover:underline disabled:opacity-50"><i className="ri-movie-2-line mr-0.5" />Kịch bản làm lại</button>
              {b.nen !== 'qc' && <button type="button" onClick={() => setMoDung(moDung === b.id ? '' : b.id)} className="text-xs font-medium text-[#2f9e44] hover:underline"><i className="ri-clapperboard-line mr-0.5" />Dựng lại video</button>}
            </div>
            {trang[b.id] && <p className="mt-1 text-xs text-gray-500">{trang[b.id]}</p>}
            {file[b.id] && <a href={file[b.id]} target="_blank" rel="noreferrer" className="mt-1 inline-block text-xs font-medium text-[#2f9e44] hover:underline"><i className="ri-file-video-line mr-1" />Mở file video gốc (link có hạn, nên tải về ngay)</a>}
            {(moDung === b.id || (tuDong && top.includes(b.id))) && <DungTrenMay key={tuDong ? 'td' : 'tay'} b={b} bo={bo} tuChay={tuDong && top.includes(b.id)} />}
            {kb?.id === b.id && (
              <div className="mt-2 rounded-lg bg-gray-50 dark:bg-gray-800/60 p-3">
                {kb.chu ? <ChuMarkdown chu={kb.chu.replace(/(\|[^\n]*)\n\s*\n(?=\s*\|)/g, "$1\n")} /> : <p className="text-gray-500">AI đang nghĩ rồi viết, model suy luận có thể mất 1–2 phút…</p>}
                {kb.chu && <div className="mt-2 flex gap-3 text-xs">
                  <button type="button" onClick={() => void navigator.clipboard?.writeText(kb.chu)} className="text-gray-600 dark:text-gray-300 hover:text-[#2f9e44]"><i className="ri-file-copy-line mr-1" />Chép</button>
                  <a target="_blank" rel="noreferrer" href={`${WEB}/dashboard/video-studio?${new URLSearchParams({ prompt: /PROMPT VIDEO:\s*(.+)/i.exec(kb.chu)?.[1]?.replace(/[*`]/g, '').trim() || b.tieuDe.slice(0, 300), ...(file[b.id] ? { video: file[b.id] } : {}) })}`} className="text-[#2f9e44] hover:underline"><i className="ri-clapperboard-line mr-1" />Dựng video trong Video Studio</a>
                </div>}
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function LamGiTiep({ bo, model, luu }: { bo: BoDuLieu; model: string; luu: (b: BoDuLieu) => Promise<void> }) {
  const [chu, setChu] = useState('');
  const [dang, setDang] = useState(false);
  const [loi, setLoi] = useState('');
  useEffect(() => { setChu(''); setLoi(''); }, [bo.id]);
  const viet = async () => {
    setDang(true); setLoi(''); setChu('');
    try {
      const ra = await hoiAI(model, [{ role: 'system', content: HE_NOI_DUNG },
        { role: 'user', content: `Doanh nghiệp: ${bo.ten}\n\nBÁO CÁO:\n${(bo.phanTich || '').replace(/\[\d+\]/g, '')}\n\nVIDEO/BÀI ĐANG CHẠY TỐT (học cách mở đầu, góc nhìn):\n${mau.map((b) => `- [${b.nen}] ${b.tieuDe.replace(/\s+/g, ' ').slice(0, 160)} (${b.xem} xem)`).join('\n')}` }], undefined, setChu);
      await luu({ ...bo, noiDung: ra });
    } catch (e) { setLoi(e instanceof Error ? e.message : 'Lỗi không rõ'); } finally { setDang(false); }
  };
  const hien = chu || bo.noiDung || '';
  // Bài đã khớp từ khoá phụ AI lập, nhưng từ phụ có thể chung chung: xếp theo độ khớp với chủ đề chính, bỏ bài không dính từ nào.
  const xemBai = (b: Bai) => b.xem || b.thich * 20;
  const mau = bo.bai.filter((b) => VIDEO.includes(b.nen)).map((b) => [diemTu(b, bo.ten), b] as const).filter(([d]) => d !== 0)
    .sort((x, y) => y[0] - x[0] || xemBai(y[1]) - xemBai(x[1])).map(([, b]) => b).slice(0, 8);
  const nut = 'h-9 px-3.5 rounded-lg border border-gray-200 dark:border-gray-700 text-sm font-medium text-gray-700 dark:text-gray-200 hover:border-[#2f9e44] inline-flex items-center gap-1.5';
  return (
    <section className="mt-6 pt-5 border-t border-gray-100 dark:border-gray-800">
      <h3 className="text-base font-semibold text-gray-900 dark:text-gray-100">Làm gì tiếp</h3>
      <p className="text-sm text-gray-500 dark:text-gray-400 mt-0.5">Biến báo cáo thành việc làm được ngay.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={() => void viet()} disabled={dang || !model}
          className="h-9 px-3.5 rounded-lg bg-[#2f9e44] hover:bg-[#278a3a] disabled:opacity-50 text-white text-sm font-medium inline-flex items-center gap-1.5">
          {dang ? <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" /> : <i className="ri-quill-pen-line" />}
          {dang ? 'Đang viết…' : bo.noiDung ? 'Viết lại bài đăng' : 'Viết sẵn bài đăng'}
        </button>
        <a href={`${WEB}/dashboard/ung-dung/tim-khach`} target="_blank" rel="noreferrer" className={nut}><i className="ri-user-search-line" />Tìm khách theo tệp</a>
      </div>
      <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">“Viết sẵn bài đăng” dựa trên báo cáo và mục Video top đúng ngách, ra 3 kịch bản video, 2 bài Facebook và lịch đăng 7 ngày (chỉ tốn token AI). Báo cáo sau sẽ tự bỏ các bài đã có ở đây.</p>
      {mau.length > 0 && <VideoLamLai ds={mau} model={model} bo={bo} />}
      {loi && <p className="mt-3 text-sm text-red-600 dark:text-red-400">{loi}</p>}
      {dang && !chu && <p className="mt-3 text-sm text-gray-500">AI đang suy nghĩ…</p>}
      {hien && (
        <div className="mt-4 rounded-xl bg-gray-50 dark:bg-gray-800/60 p-4">
          <div className="flex justify-end mb-2"><button type="button" onClick={() => void navigator.clipboard?.writeText(hien)} className="text-xs text-gray-600 dark:text-gray-300 hover:text-[#2f9e44]"><i className="ri-file-copy-line mr-1" />Chép</button></div>
          <ChuMarkdown chu={hien} />
        </div>
      )}
    </section>
  );
}

const THU_MUC_NAO = 'Nghiên cứu thị trường';
/** Báo cáo xong thì nạp vào Bộ não: trợ lý, phòng chat và lần nghiên cứu sau đọc lại được. Cùng id nên lưu lại không nhân bản. */
async function luuVaoNao(bo: BoDuLieu) {
  const nguon = bo.bai.slice(0, 60).map((b, i) => `[${i + 1}] ${b.tieuDe.slice(0, 100)} — ${b.link}`).join('\n');
  await ghiNao('taiLieu', { id: 'nc-' + bo.id, thuMuc: THU_MUC_NAO, ten: `Báo cáo ${new Date(bo.luc).toLocaleDateString('vi-VN')}: ${bo.ten}`,
    noiDung: `${bo.phanTich || ''}\n\n## Nguồn\n${nguon}`, sua: Date.now() } satisfies TaiLieu).catch(() => undefined);
}

/** Tách báo cáo theo mục "## …" để có mục lục và từng phần tách khối, đọc lướt được. */
function tachMuc(chu: string) {
  const phan = chu.split(/^##\s+/m);
  const dau = phan.shift()!.trim();
  return { dau, muc: phan.map((p, i) => { const xuong = p.indexOf('\n'); return { id: `muc-${i}`, ten: (xuong < 0 ? p : p.slice(0, xuong)).trim(), chu: xuong < 0 ? '' : p.slice(xuong + 1).trim() }; }) };
}
const ICON_MUC: [RegExp, string][] = [[/tóm tắt/i, 'ri-flashlight-line'], [/xu hướng/i, 'ri-line-chart-line'], [/đối thủ/i, 'ri-sword-line'], [/than/i, 'ri-emotion-unhappy-line'],
  [/video/i, 'ri-video-line'], [/chân dung/i, 'ri-user-heart-line'], [/tệp/i, 'ri-group-line'], [/tiếp cận|từ khoá/i, 'ri-hashtag'], [/đề xuất/i, 'ri-checkbox-circle-line'], [/rủi ro/i, 'ri-alarm-warning-line']];

function BaoCaoTheoMuc({ chu }: { chu: string }) {
  const { dau, muc } = tachMuc(chu);
  if (muc.length < 2) return <ChuMarkdown chu={chu} />;
  return (
    <div>
      <nav aria-label="Mục lục báo cáo" className="flex flex-wrap gap-1.5 mb-5">
        {muc.map((m) => (
          <a key={m.id} href={`#${m.id}`} onClick={(e) => { e.preventDefault(); document.getElementById(m.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}
            className="px-2.5 py-1 rounded-full border border-gray-200 dark:border-gray-700 text-xs text-gray-600 dark:text-gray-300 hover:border-[#2f9e44] hover:text-[#2f9e44]">
            <i className={`${ICON_MUC.find(([r]) => r.test(m.ten))?.[1] || 'ri-file-list-line'} mr-1`} />{m.ten.replace(/\s*\(.*\)$/, '')}
          </a>
        ))}
      </nav>
      {dau && <ChuMarkdown chu={dau} />}
      <div className="grid gap-4">
        {muc.map((m, i) => (
          <section key={m.id} id={m.id} className={`scroll-mt-20 rounded-xl p-4 sm:p-5 ${i === 0 ? 'bg-[#2f9e44]/[0.06] border border-[#2f9e44]/30' : 'border border-gray-100 dark:border-gray-800'}`}>
            <h3 className="flex items-center gap-2 text-[15px] font-semibold text-gray-900 dark:text-gray-100 mb-2">
              <i className={`${ICON_MUC.find(([r]) => r.test(m.ten))?.[1] || 'ri-file-list-line'} text-[#2f9e44]`} />{m.ten}
            </h3>
            <div className="overflow-x-auto"><ChuMarkdown chu={m.chu || '_Chưa có nội dung._'} /></div>
          </section>
        ))}
      </div>
    </div>
  );
}

function BaoCao({ bo, xoaDi, model, luu }: { bo: BoDuLieu; xoaDi: () => void; model: string; luu: (b: BoDuLieu) => Promise<void> }) {
  const [moNguon, setMoNguon] = useState(false);
  const [xacNhan, setXacNhan] = useState(false);
  const [trongNao, setTrongNao] = useState(false);
  useEffect(() => { setXacNhan(false); setMoNguon(false); }, [bo.id]);
  // Báo cáo lập trước khi có Bộ não: mở ra là nạp bù.
  useEffect(() => { void docNao<TaiLieu>('taiLieu').then(async (ds) => { if (!ds.some((t) => t.id === 'nc-' + bo.id)) await luuVaoNao(bo); setTrongNao(true); }).catch(() => setTrongNao(false)); }, [bo]);
  const theoNen = NEN.map((n) => ({ ...n, sl: bo.bai.filter((b) => b.nen === n.id).length })).filter((n) => n.sl);
  const nutPhu = 'h-8 px-3 rounded-lg border border-gray-200 dark:border-gray-700 text-sm text-gray-700 dark:text-gray-200';
  return (
    <article className={`${the} p-5 sm:p-7`}>
      <header className="flex flex-wrap items-start gap-3 pb-4 mb-4 border-b border-gray-100 dark:border-gray-800">
        <div className="flex-1 min-w-[12rem]">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100 text-balance">Báo cáo thị trường: {bo.ten}</h2>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
            {new Date(bo.luc).toLocaleString('vi-VN')} · {bo.bai.length} nguồn ({theoNen.map((n) => `${n.ten} ${n.sl}`).join(', ')})
            {bo.binhLuan?.length ? ` · ${bo.binhLuan.length} bình luận` : ''} · {bo.credit} credit dữ liệu
          </p>
          {trongNao && <p className="text-xs text-violet-700 dark:text-violet-300 mt-1"><i className="ri-brain-line mr-1" />Đã lưu vào Bộ não (thư mục {THU_MUC_NAO}) — lần nghiên cứu sau đọc lại được báo cáo này.</p>}
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => void navigator.clipboard?.writeText(bo.phanTich || '')} className={nutPhu}><i className="ri-file-copy-line mr-1" />Chép</button>
          <button type="button" onClick={() => taiCsv(`nguon-${bo.ten}`, bo.bai.map(baiRaDong))} className={nutPhu}><i className="ri-download-2-line mr-1" />CSV</button>
          {xacNhan
            ? <button type="button" onClick={xoaDi} className="h-8 px-3 rounded-lg bg-red-600 text-white text-sm">Xoá thật</button>
            : <button type="button" onClick={() => setXacNhan(true)} aria-label="Xoá báo cáo" className={nutPhu}><i className="ri-delete-bin-line" /></button>}
        </div>
      </header>
      <BaoCaoTheoMuc chu={bo.phanTich || '_Không có nội dung._'} />
      <LamGiTiep bo={bo} model={model} luu={luu} />
      <div className="mt-6 pt-4 border-t border-gray-100 dark:border-gray-800">
        <button type="button" onClick={() => setMoNguon(!moNguon)} aria-expanded={moNguon} className="text-sm font-medium text-gray-700 dark:text-gray-200">
          <i className={`${moNguon ? 'ri-arrow-down-s-line' : 'ri-arrow-right-s-line'} mr-1`} />Nguồn [1]–[{Math.min(bo.bai.length, 60)}]
        </button>
        {moNguon && (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm tabular-nums">
              <thead className="text-xs text-gray-500 dark:text-gray-400 text-left">
                <tr><th className="py-1.5 pr-2">#</th><th className="pr-2">Nền tảng</th><th className="pr-2">Nội dung</th><th className="pr-2">Ngày</th><th className="pr-2 text-right">Xem</th><th className="text-right">Xem/giờ</th></tr>
              </thead>
              <tbody>
                {bo.bai.slice(0, 60).map((b: Bai, i) => (
                  <tr key={b.id} className="border-t border-gray-100 dark:border-gray-800 align-top">
                    <td className="py-1.5 pr-2 text-gray-400">{i + 1}</td>
                    <td className="pr-2 whitespace-nowrap text-gray-600 dark:text-gray-300">{tenNen(b.nen)}</td>
                    <td className="pr-2 min-w-[16rem]"><a href={b.link} target="_blank" rel="noreferrer" className="text-gray-800 dark:text-gray-100 hover:text-[#2f9e44]">{b.tieuDe.slice(0, 110) || b.link}</a>
                      {b.kenh && <span className="block text-xs text-gray-500">{b.kenh}</span>}</td>
                    <td className="pr-2 whitespace-nowrap text-xs text-gray-500">{b.ngay ? new Date(b.ngay).toLocaleDateString('vi-VN') : '—'}</td>
                    <td className="pr-2 text-right">{so(b.xem)}</td>
                    <td className="text-right">{so(b.xemGio)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </article>
  );
}

// Video đã dựng xong nằm sẵn trong thư mục ket-qua của máy: hiện lại để xem, không phải dựng lại tốn credit.
function VideoDaDung() {
  const [daCo, setDaCo] = useState<{ tep: string; luc: number }[]>([]);
  useEffect(() => {
    const doc = () => fetch(`${CAU}/ket-qua`).then((r) => r.json()).then((j) => setDaCo(j.ds || []), () => null);
    void doc(); const h = window.setInterval(doc, 30000); return () => window.clearInterval(h);
  }, []);
  return (
    <>
      {daCo.length > 0 && (
        <details className="mt-6 text-sm" open>
          <summary className="cursor-pointer font-medium text-gray-700 dark:text-gray-200">Video đã dựng trên máy ({daCo.length})</summary>
          <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {daCo.map((v) => (
              <div key={v.tep}>
                <video src={CAU + v.tep} controls preload="metadata" className="w-full max-h-80 rounded-md bg-black" />
                <p className="mt-1 text-xs text-gray-500">{new Date(v.luc).toLocaleString('vi-VN')} · <a href={CAU + v.tep} target="_blank" rel="noreferrer" className="text-[#2f9e44] hover:underline">Mở / tải</a></p>
              </div>
            ))}
          </div>
        </details>
      )}
    </>
  );
}
