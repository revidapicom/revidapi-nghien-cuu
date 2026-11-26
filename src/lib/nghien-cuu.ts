/**
 * AI Research: lấy bài/video từ nhiều nền tảng qua /v1 của RevidAPI, chuẩn hoá về một
 * dạng `Bai`, chấm độ hot và lọc theo thời gian NGAY TRÊN TRÌNH DUYỆT.
 *
 * Đo 31/10/2026 (key admin, từ khoá "máy lọc nước"):
 * - TikTok trả create_time chính xác. Gửi publish_time/sort_type thì nguồn nhận nhưng
 *   phớt lờ (vẫn trả video 600 ngày tuổi) → lọc hôm nay/7/30 ngày phải làm ở đây.
 * - YouTube chỉ có "4 weeks ago" → ngày đăng là ƯỚC, đánh dấu `ngayUoc`.
 * - X (Twitter) có created_at, views. Reddit search chỉ trả gợi ý từ khoá, chưa dùng.
 * - Web (/v1/search/url) 10 kết quả, không có ngày. Instagram trả rỗng.
 * Đo lại 31/10: Instagram trả Reels có play_count/like_count. Douyin cùng dạng TikTok nhưng
 * play_count luôn 0 (xếp theo thích). Kuaishou có view_count. Quảng cáo TikTok VN chỉ có like.
 * Weibo/Zhihu trả tương tác 0 nên chưa dùng.
 * Mỗi lượt gọi 5 credit.
 */
import { goiV1 } from './ung-dung';

export type Nen = 'tiktok' | 'youtube' | 'x' | 'fb' | 'web' | 'instagram' | 'douyin' | 'kuaishou' | 'qc';
/** Nền tảng Trung Quốc: từ khoá phải viết bằng tiếng Trung. */
export const NEN_TQ: Nen[] = ['douyin', 'kuaishou'];
/** Nguồn tham khảo cách làm video: không lọc theo khung ngày (video ở đó thường cũ hơn 7 ngày). */
export const NEN_THAM_KHAO: Nen[] = [...NEN_TQ, 'instagram', 'qc'];
export const NEN: { id: Nen; ten: string; icon: string }[] = [
  { id: 'tiktok', ten: 'TikTok', icon: 'ri-tiktok-line' },
  { id: 'youtube', ten: 'YouTube', icon: 'ri-youtube-line' },
  { id: 'x', ten: 'X (Twitter)', icon: 'ri-twitter-x-line' },
  { id: 'fb', ten: 'Facebook (Fanpage)', icon: 'ri-facebook-circle-line' },
  { id: 'web', ten: 'Google (top web)', icon: 'ri-google-line' },
  { id: 'instagram', ten: 'Instagram Reels', icon: 'ri-instagram-line' },
  { id: 'qc', ten: 'Quảng cáo TikTok (VN)', icon: 'ri-advertisement-line' },
  { id: 'douyin', ten: 'Douyin (Trung Quốc)', icon: 'ri-music-2-line' },
  { id: 'kuaishou', ten: 'Kuaishou (Trung Quốc)', icon: 'ri-video-line' },
];
export const CREDIT_MOI_LUOT = 5;

export type Bai = {
  id: string; nen: Nen; tieuDe: string; kenh: string; theoDoi: number; link: string;
  ngay: number | null; ngayUoc: boolean;
  xem: number; thich: number; binhLuan: number; chiaSe: number; luu: number;
  idGoc: string;
  /** Độ dài video (giây); null = nguồn không báo. */
  giay?: number | null;
  /** Lượt xem mỗi giờ kể từ lúc đăng — thước đo "hot". */
  xemGio: number;
  /** (thích + bình luận + chia sẻ + lưu) / xem, 0–1. */
  tuongTac: number;
};

const so = (x: unknown) => Number(x) || 0;

function cham(b: Omit<Bai, 'xemGio' | 'tuongTac'>): Bai {
  const gio = b.ngay ? Math.max(1, (Date.now() - b.ngay) / 3.6e6) : 0;
  return {
    ...b,
    xemGio: gio && b.xem ? Math.round(b.xem / gio) : 0,
    tuongTac: b.xem ? (b.thich + b.binhLuan + b.chiaSe + b.luu) / b.xem : 0,
  };
}

/** "4 weeks ago", "2 days ago", "3 giờ trước" → mốc ms (ước). */
export function docTuoi(s: string): number | null {
  const m = /(\d+)\s*(second|minute|hour|day|week|month|year|giây|phút|giờ|ngày|tuần|tháng|năm)/i.exec(s || '');
  if (!m) return null;
  const n = Number(m[1]);
  const don: Record<string, number> = {
    second: 1e3, giây: 1e3, minute: 6e4, phút: 6e4, hour: 3.6e6, giờ: 3.6e6, day: 8.64e7, ngày: 8.64e7,
    week: 6.048e8, tuần: 6.048e8, month: 2.592e9, tháng: 2.592e9, year: 3.1536e10, năm: 3.1536e10,
  };
  return Date.now() - n * don[m[2].toLowerCase()];
}

/** aweme báo duration bằng ms (video.duration hoặc duration). */
function giayAweme(a: any): number | null {
  const ms = so(a.video?.duration) || so(a.duration);
  return ms ? Math.round(ms > 1000 ? ms / 1000 : ms) : null;
}
/** "1:02:03" / "4:15" → giây. */
function docDoDai(x: unknown): number | null {
  if (typeof x === 'number') return x || null;
  const m = /^(\d+):(\d{2})(?::(\d{2}))?$/.exec(String(x || '').trim());
  if (!m) return null;
  return m[3] != null ? +m[1] * 3600 + +m[2] * 60 + +m[3] : +m[1] * 60 + +m[2];
}

async function tikTok(tu: string): Promise<Bai[]> {
  const j = await goiV1<any>('/v1/tiktok/search', { keyword: tu });
  const ds: any[] = j?.data?.search_item_list || [];
  return ds.map((x) => x.aweme_info).filter(Boolean).map((a) => cham({
    id: 'tt-' + a.aweme_id, nen: 'tiktok', idGoc: String(a.aweme_id),
    tieuDe: String(a.desc || '').slice(0, 200), kenh: a.author?.nickname || '',
    theoDoi: so(a.author?.follower_count),
    link: a.share_url?.split('?')[0] || `https://www.tiktok.com/@${a.author?.unique_id}/video/${a.aweme_id}`,
    ngay: a.create_time ? a.create_time * 1000 : null, ngayUoc: false,
    xem: so(a.statistics?.play_count), thich: so(a.statistics?.digg_count), binhLuan: so(a.statistics?.comment_count),
    chiaSe: so(a.statistics?.share_count), luu: so(a.statistics?.collect_count),
    giay: giayAweme(a),
  }));
}

async function youTube(tu: string): Promise<Bai[]> {
  const j = await goiV1<any>('/v1/youtube/search', { keyword: tu });
  const ds: any[] = j?.data?.videos || [];
  return ds.map((v) => cham({
    id: 'yt-' + v.video_id, nen: 'youtube', idGoc: String(v.video_id),
    tieuDe: v.title || '', kenh: v.author || '', theoDoi: 0,
    link: `https://www.youtube.com/watch?v=${v.video_id}`,
    ngay: docTuoi(v.published_time), ngayUoc: true,
    xem: so(v.number_of_views), thich: 0, binhLuan: 0, chiaSe: 0, luu: 0,
    giay: so(v.length_seconds) || docDoDai(v.length_text || v.video_length || v.duration) || null,
  }));
}

async function xTwitter(tu: string): Promise<Bai[]> {
  const j = await goiV1<any>('/v1/twitter/search', { keyword: tu });
  const ds: any[] = (j?.data?.timeline || []).filter((t: any) => t.type === 'tweet');
  return ds.map((t) => cham({
    id: 'x-' + t.tweet_id, nen: 'x', idGoc: String(t.tweet_id),
    tieuDe: String(t.text || '').slice(0, 200), kenh: t.user_info?.name || t.screen_name || '',
    theoDoi: so(t.user_info?.followers_count),
    link: `https://x.com/${t.screen_name}/status/${t.tweet_id}`,
    ngay: t.created_at ? Date.parse(t.created_at) || null : null, ngayUoc: false,
    xem: so(t.views), thich: so(t.favorites), binhLuan: so(t.replies), chiaSe: so(t.retweets), luu: so(t.bookmarks),
  }));
}

export async function timWeb(tu: string): Promise<Bai[]> {
  const j = await goiV1<any>('/v1/search/url', { keyword: tu });
  const ds: any[] = j?.urls || [];
  return ds.map((u, i) => cham({
    id: 'web-' + u.url, nen: 'web', idGoc: String(i + 1),
    tieuDe: [u.title, u.snippet].filter(Boolean).join(' — ').slice(0, 300),
    kenh: (() => { try { return new URL(u.url).hostname.replace(/^www\./, ''); } catch { return ''; } })(),
    theoDoi: 0, link: u.url, ngay: null, ngayUoc: false,
    xem: 0, thich: 0, binhLuan: 0, chiaSe: 0, luu: 0,
  }));
}

/**
 * Google không trả ngày đăng: crawl top `n` trang (5 credit/trang) để đọc ngày từ meta/JSON-LD.
 * Trang không khai ngày giữ `ngay: null`; lỗi từng trang bỏ qua, không chặn cả lượt.
 */
export async function layNgayWeb(bai: Bai[], n = 5): Promise<Bai[]> {
  const chon = bai.filter(b => b.nen === 'web' && b.ngay == null).slice(0, n);
  const ra = await Promise.all(chon.map(b => goiV1<any>('/v1/website/crawl', { url: b.link, mode: 'web' })
    .then(j => Date.parse(j?.published || '') || null).catch(() => null)));
  const theoLink = new Map(chon.map((b, i) => [b.link, ra[i]]));
  return bai.map(b => theoLink.get(b.link) ? { ...b, ngay: theoLink.get(b.link)! } : b);
}

/**
 * Facebook: RevidAPI chưa có endpoint tìm bài FB (chỉ có tải video). Tìm Google giới hạn
 * site:facebook.com trả về Fanpage kèm số người theo dõi trong mô tả (đo 31/10) — dùng
 * để tìm đối thủ/khách doanh nghiệp, KHÔNG có ngày đăng hay lượt xem.
 */
async function facebook(tu: string): Promise<Bai[]> {
  // Bộ tìm (DDG Lite) hay trả rỗng với `site:` khi từ khoá dài; "<từ khoá> facebook" ổn định hơn, rồi lọc lấy link facebook.com.
  const j = await goiV1<any>('/v1/search/url', { keyword: tu + ' facebook' });
  const ds: any[] = (j?.urls || []).filter((u: any) => /(^|\.)facebook\.com\//.test(String(u.url || '').replace(/^https?:\/\//, '')));
  const soNguoi = (s: string) => {
    const m = /([\d.,]+)\s*(followers|likes|người theo dõi|lượt thích)/i.exec(s || '');
    return m ? Number(m[1].replace(/[.,]/g, '')) : 0;
  };
  return ds.map((u, i) => cham({
    id: 'fb-' + u.url, nen: 'fb', idGoc: String(i + 1),
    tieuDe: [u.title, u.snippet].filter(Boolean).join(' — ').slice(0, 300),
    kenh: String(u.title || '').split(/[|\-–]/)[0].trim(), theoDoi: soNguoi(u.snippet),
    link: u.url, ngay: null, ngayUoc: false, xem: 0, thich: 0, binhLuan: 0, chiaSe: 0, luu: 0,
  }));
}


function awemeRaBai(a: any, nen: 'tiktok' | 'douyin'): Bai {
  return cham({
    id: (nen === 'tiktok' ? 'tt-' : 'dy-') + a.aweme_id, nen, idGoc: String(a.aweme_id),
    tieuDe: String(a.desc || '').slice(0, 200), kenh: a.author?.nickname || '',
    theoDoi: so(a.author?.follower_count),
    link: nen === 'douyin' ? `https://www.douyin.com/video/${a.aweme_id}`
      : a.share_url?.split('?')[0] || `https://www.tiktok.com/@${a.author?.unique_id}/video/${a.aweme_id}`,
    ngay: a.create_time ? a.create_time * 1000 : null, ngayUoc: false,
    xem: so(a.statistics?.play_count), thich: so(a.statistics?.digg_count), binhLuan: so(a.statistics?.comment_count),
    chiaSe: so(a.statistics?.share_count), luu: so(a.statistics?.collect_count),
    giay: giayAweme(a),
  });
}

async function douYin(tu: string): Promise<Bai[]> {
  const j = await goiV1<any>('/v1/douyin/search', { keyword: tu });
  const ds: any[] = j?.data?.data || [];
  return ds.map((x) => x.aweme_info).filter(Boolean).map((a) => awemeRaBai(a, 'douyin'));
}

async function instagram(tu: string): Promise<Bai[]> {
  const j = await goiV1<any>('/v1/instagram/search', { keyword: tu });
  const ds: any[] = j?.data?.data?.items || [];
  return ds.filter((m) => m.code).map((m) => cham({
    id: 'ig-' + m.code, nen: 'instagram', idGoc: String(m.code),
    tieuDe: String(m.caption?.text || '').slice(0, 200), kenh: m.user?.username || m.caption?.user?.username || '',
    theoDoi: so(m.caption?.user?.follower_count), link: `https://www.instagram.com/reel/${m.code}/`,
    ngay: m.taken_at ? m.taken_at * 1000 : null, ngayUoc: false,
    xem: so(m.play_count), thich: so(m.like_count), binhLuan: so(m.comment_count), chiaSe: so(m.reshare_count), luu: 0,
  }));
}

async function kuaiShou(tu: string): Promise<Bai[]> {
  const j = await goiV1<any>('/v1/kuaishou/search', { keyword: tu });
  const ds: any[] = (j?.data?.mixFeeds || []).map((x: any) => x.feed).filter((f: any) => f?.photo_id);
  return ds.map((f) => {
    const ma = /photoId=([^&]+)/.exec(f.share_info || '')?.[1];
    return cham({
      id: 'ks-' + f.photo_id, nen: 'kuaishou', idGoc: String(f.photo_id),
      tieuDe: String(f.caption || '').slice(0, 200), kenh: f.user_name || '', theoDoi: 0,
      link: ma ? `https://www.kuaishou.com/short-video/${ma}` : 'https://www.kuaishou.com',
      ngay: so(f.timestamp) || null, ngayUoc: false,
      xem: so(f.view_count), thich: so(f.like_count), binhLuan: so(f.comment_count), chiaSe: so(f.share_count), luu: so(f.collect_count),
    });
  });
}

/** Video quảng cáo TikTok đang chạy ở VN: không có ngày, chỉ có like. */
async function quangCao(tu: string): Promise<Bai[]> {
  const j = await goiV1<any>('/v1/tiktok/ads/search', { keyword: tu });
  // Nguồn trả cả quảng cáo lạc ngách (nước hoa, app…): giữ quảng cáo có ít nhất nửa số chữ của từ khoá.
  const chu = tu.toLowerCase().split(/\s+/).filter((w) => w.length > 1);
  const ds: any[] = (j?.data?.data?.materials || []).filter((m: any) => {
    const t = new Set(String(m.ad_title || '').toLowerCase().split(/[\s#.,!?…()"'-]+/));
    return chu.filter((w) => t.has(w)).length * 2 >= chu.length;
  });
  return ds.map((m) => cham({
    id: 'qc-' + m.id, nen: 'qc', idGoc: String(m.id),
    tieuDe: m.ad_title || '', kenh: m.brand_name || 'Quảng cáo', theoDoi: 0,
    link: m.video_info?.video_url?.['720p'] || 'https://ads.tiktok.com/business/creativecenter',
    ngay: null, ngayUoc: false, xem: 0, thich: so(m.like), binhLuan: 0, chiaSe: 0, luu: 0,
  }));
}

const LAY: Record<Nen, (tu: string) => Promise<Bai[]>> = { tiktok: tikTok, youtube: youTube, x: xTwitter, fb: facebook, web: timWeb,
  instagram, douyin: douYin, kuaishou: kuaiShou, qc: quangCao };

/** Gọi song song từng nền tảng; nền nào lỗi thì ghi lỗi, nền còn lại vẫn chạy. */
export async function timDaKenh(tu: string, nen: Nen[]): Promise<{ bai: Bai[]; loi: string[] }> {
  const kq = await Promise.allSettled(nen.map((n) => LAY[n](tu)));
  const bai: Bai[] = []; const loi: string[] = [];
  kq.forEach((r, i) => {
    const ten = NEN.find((x) => x.id === nen[i])!.ten;
    if (r.status === 'fulfilled') { bai.push(...r.value); if (!r.value.length) loi.push(`${ten}: không có kết quả`); }
    else loi.push(`${ten}: ${r.reason instanceof Error ? r.reason.message : 'lỗi'}`);
  });
  const thay = new Set<string>();
  return { bai: bai.filter((b) => !thay.has(b.id) && thay.add(b.id)), loi };
}

export type Khung = 'ngay' | '3' | '7' | '30' | 'het';
export const KHUNG: { id: Khung; ten: string }[] = [
  { id: 'ngay', ten: 'Hôm nay' }, { id: '3', ten: '3 ngày' }, { id: '7', ten: '7 ngày' }, { id: '30', ten: '1 tháng' }, { id: 'het', ten: 'Mọi lúc' },
];
/** Bài không có ngày (web) luôn giữ lại — không biết thì không loại. */
export function locKhung(ds: Bai[], k: Khung): Bai[] {
  if (k === 'het') return ds;
  const tu = k === 'ngay' ? new Date().setHours(0, 0, 0, 0) : Date.now() - Number(k) * 8.64e7;
  return ds.filter((b) => b.ngay == null || b.ngay >= tu);
}

export type DoDai = 'all' | 'ngan' | 'vua' | 'dai';
export const DO_DAI: { id: DoDai; ten: string }[] = [
  { id: 'all', ten: 'Mọi độ dài' }, { id: 'ngan', ten: 'Dưới 1 phút' }, { id: 'vua', ten: '1–3 phút' }, { id: 'dai', ten: 'Trên 3 phút' },
];
/** Bài không rõ độ dài (bài viết, X…) giữ lại. */
export function locDoDai(ds: Bai[], d: DoDai): Bai[] {
  if (d === 'all') return ds;
  return ds.filter((b) => b.giay == null || (d === 'ngan' ? b.giay < 60 : d === 'vua' ? b.giay >= 60 && b.giay <= 180 : b.giay > 180));
}

const boDau = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'd').toLowerCase();
const TU_RONG = new Set(['va', 'cho', 'cua', 'la', 'cac', 'nhung', 'voi', 'the', 'and', 'for', 'of', 'to', 'in', 'a', 'an', 'nao', 'gi', 'co', 'khong', 'nen']);
/**
 * Nguồn tìm kiếm hay trả bài "đang hot" không dính từ khoá (vd. video ca nhạc khi tìm "AI agent").
 * Giữ bài có ít nhất một nửa số từ khoá (bỏ dấu) trong tiêu đề/mô tả. Từ khoá chữ Hán thì không lọc.
 */
/** Số từ khoá (bỏ dấu, bỏ từ rỗng) có trong tiêu đề/kênh; -1 khi không đo được. */
export function diemTu(b: Bai, tu: string): number {
  if (/[\u3400-\u9fff]/.test(tu)) return -1;
  const ds = boDau(tu).split(/[^a-z0-9]+/).filter((t) => t && !TU_RONG.has(t));
  if (!ds.length) return -1;
  const chu = ' ' + boDau(b.tieuDe + ' ' + b.kenh).replace(/[^a-z0-9]+/g, ' ') + ' ';
  return ds.filter((t) => chu.includes(' ' + t + ' ') || (t.length >= 4 && chu.includes(t))).length;
}
export function dungTuKhoa(b: Bai, tu: string): boolean {
  if (/[\u3400-\u9fff]/.test(tu)) return true;
  const ds = boDau(tu).split(/[^a-z0-9]+/).filter((t) => t && !TU_RONG.has(t));
  if (!ds.length) return true;
  const chu = ' ' + boDau(b.tieuDe + ' ' + b.kenh).replace(/[^a-z0-9]+/g, ' ') + ' ';
  const trung = ds.filter((t) => chu.includes(' ' + t + ' ') || (t.length >= 4 && chu.includes(t))).length;
  return trung >= Math.ceil(ds.length / 2);
}

/**
 * Top và trend khác nhau thật: top = tổng lượt xem trong 90 ngày (video đã chứng minh),
 * trend = đăng trong 7 ngày, xếp theo lượt xem mỗi giờ (đang lên). Bài không rõ ngày xếp cuối.
 */
export function xepHang(ds: Bai[], huong: string): Bai[] {
  const tuoi = (b: Bai) => (b.ngay ? Date.now() - b.ngay : Infinity);
  if (huong === 'trend') {
    const moi = ds.filter((b) => tuoi(b) <= 7 * 8.64e7);
    const con = ds.filter((b) => tuoi(b) > 7 * 8.64e7);
    return [...moi.sort((a, b) => b.xemGio - a.xemGio || b.thich - a.thich), ...con.sort((a, b) => b.xemGio - a.xemGio)];
  }
  if (huong === 'top') {
    const gan = ds.filter((b) => b.ngay == null || tuoi(b) <= 90 * 8.64e7);
    return gan.sort((a, b) => (b.xem || b.thich) - (a.xem || a.thich) || (b.ngay == null ? 0 : 1) - (a.ngay == null ? 0 : 1));
  }
  return ds.sort((a, b) => (b.xemGio || 0) - (a.xemGio || 0) || b.thich - a.thich);
}

/** Đếm bài thuộc nửa trên (theo lượt xem/giờ) theo thứ × giờ đăng. Giờ theo máy khách. */
export function banDoGio(ds: Bai[]): { o: number[][]; tong: number } {
  const co = ds.filter((b) => b.ngay && !b.ngayUoc && b.xemGio > 0).sort((a, b) => b.xemGio - a.xemGio);
  const top = co.slice(0, Math.max(1, Math.ceil(co.length / 2)));
  const o = Array.from({ length: 7 }, () => Array(24).fill(0) as number[]);
  for (const b of top) { const d = new Date(b.ngay!); o[(d.getDay() + 6) % 7][d.getHours()]++; }
  return { o, tong: top.length };
}

export type BinhLuan = { nguoi: string; maNguoi: string; chu: string; thich: number; bai: string; link: string };

/** Bình luận của một bài TikTok/YouTube, kèm tên người viết để làm danh sách khách. */
export async function layBinhLuanBai(b: Bai): Promise<BinhLuan[]> {
  if (b.nen !== 'tiktok' && b.nen !== 'youtube') return [];
  const j = b.nen === 'tiktok'
    ? await goiV1<any>('/v1/tiktok/comments', { aweme_id: b.idGoc, count: 50 })
    : await goiV1<any>('/v1/youtube/comments', { video_id: b.idGoc });
  const ds: any[] = j?.data?.comments || j?.data?.data?.comments || [];
  return ds.map((c) => ({
    nguoi: c.user?.nickname || c.author || c.author_name || '',
    maNguoi: c.user?.unique_id || c.author_channel_id || '',
    chu: String(c.text || c.content || c.comment || '').slice(0, 300),
    thich: so(c.digg_count ?? c.like_count ?? c.likes),
    bai: b.tieuDe.slice(0, 60), link: b.link,
  })).filter((c) => c.chu);
}

/**
 * Kiểm câu AI: dòng nêu nhận định mà không trích [số] nào có thật trong danh sách nguồn
 * thì gắn "chưa kiểm". Tiêu đề, dòng trống giữ nguyên.
 */
export function danhDauKiem(chu: string, soNguon: number): { chu: string; daKiem: number; chuaKiem: number } {
  let daKiem = 0, chuaKiem = 0;
  const ra = chu.split('\n').map((d) => {
    const t = d.trim();
    if (!t || /^#{1,6}\s/.test(t) || t.length < 25 || /^\|?\s*-{3}/.test(t)) return d;
    const so = [...t.matchAll(/\[(\d{1,3})\]/g)].map((m) => Number(m[1]));
    if (so.length && so.every((n) => n >= 1 && n <= soNguon)) { daKiem++; return d; }
    chuaKiem++;
    return d + ' _(chưa kiểm)_';
  });
  return { chu: ra.join('\n'), daKiem, chuaKiem };
}

/** Bảng nguồn đánh số [1]..[n] gửi AI — chỉ số liệu cần, không gửi JSON gốc. */
export function bangNguon(ds: Bai[], toiDa = 60): string {
  return ds.slice(0, toiDa).map((b, i) => [
    `[${i + 1}] ${NEN.find((n) => n.id === b.nen)!.ten}`, b.kenh, b.tieuDe.replace(/\s+/g, ' '),
    b.ngay ? `đăng ${new Date(b.ngay).toLocaleString('vi-VN')}${b.ngayUoc ? ' (ước)' : ''}` : 'không rõ ngày',
    b.xem ? `xem ${b.xem}` : '', b.xemGio ? `${b.xemGio} xem/giờ` : '',
    b.tuongTac ? `tương tác ${(b.tuongTac * 100).toFixed(1)}%` : '',
  ].filter(Boolean).join(' | ')).join('\n');
}

export function csv(dong: Record<string, unknown>[]): string {
  if (!dong.length) return '';
  const cot = Object.keys(dong[0]);
  const o = (v: unknown) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return '﻿' + [cot.join(','), ...dong.map((d) => cot.map((k) => o(d[k])).join(','))].join('\n');
}

export const baiRaDong = (b: Bai) => ({
  'Nền tảng': NEN.find((n) => n.id === b.nen)!.ten, 'Kênh': b.kenh, 'Nội dung': b.tieuDe,
  'Ngày đăng': b.ngay ? new Date(b.ngay).toLocaleString('vi-VN') + (b.ngayUoc ? ' (ước)' : '') : '',
  'Lượt xem': b.xem, 'Xem/giờ': b.xemGio, 'Tương tác %': +(b.tuongTac * 100).toFixed(2),
  'Thích': b.thich, 'Bình luận': b.binhLuan, 'Chia sẻ': b.chiaSe, 'Người theo dõi': b.theoDoi, 'Link': b.link,
});

// ── Lịch chạy ─────────────────────────────────────────────────────────────────
export type Lich = {
  id: string; tuKhoa: string; nen: Nen[]; gio: number[];
  tuNgay: string; denNgay: string; bat: boolean;
  /** Khung giờ đã chạy, dạng "2026-10-31@13". */
  daChay: string[];
};
export const GIO_MAC_DINH = [8, 13, 20];

const ngayStr = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/**
 * Khung giờ đến hạn mà chưa chạy, CHỈ trong hôm nay: mở trang lúc 15h thì chạy bù khung
 * 13h một lần, không chạy bù các ngày đã qua (tránh tiêu credit dồn khi khách quay lại).
 */
export function khungDenHan(l: Lich, bayGio = new Date()): string | null {
  if (!l.bat || !l.tuKhoa.trim() || !l.nen.length) return null;
  const ng = ngayStr(bayGio);
  if ((l.tuNgay && ng < l.tuNgay) || (l.denNgay && ng > l.denNgay)) return null;
  const qua = [...l.gio].sort((a, b) => b - a).find((g) => g <= bayGio.getHours());
  if (qua == null) return null;
  const k = `${ng}@${qua}`;
  return l.daChay.includes(k) ? null : k;
}

export function lanToi(l: Lich, bayGio = new Date()): string {
  if (!l.bat) return 'Đang tắt';
  for (let d = 0; d < 60; d++) {
    const ng = new Date(bayGio); ng.setDate(ng.getDate() + d);
    const s = ngayStr(ng);
    if (l.denNgay && s > l.denNgay) break;
    if (l.tuNgay && s < l.tuNgay) continue;
    const g = [...l.gio].sort((a, b) => a - b).find((h) => d > 0 || h > bayGio.getHours());
    if (g != null) return `${String(g).padStart(2, '0')}:00 ${d === 0 ? 'hôm nay' : d === 1 ? 'ngày mai' : ng.toLocaleDateString('vi-VN')}`;
  }
  return 'Hết lịch';
}
