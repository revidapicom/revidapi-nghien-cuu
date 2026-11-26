/**
 * Ngữ cảnh "Bộ não" cho bản chạy riêng: chỉ có tài liệu lưu trong trình duyệt này
 * (các báo cáo nghiên cứu đã làm). Bản dashboard còn đọc thêm số liệu bán hàng.
 */
import { docHet, type TaiLieu } from '../lib/van-hanh-db';

const bo = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const BO_QUA = new Set('cua cho cac nhung mot duoc trong khong voi nay that cung neu khi thi sau truoc theo hoac nhu tren duoi ngay dung phai moi rang lai the nao gi'.split(' '));
const tuKhoa = (s: string) => bo(s).split(' ').filter((w) => w.length >= 3 && !BO_QUA.has(w) && !/^\d+$/.test(w));

/** Các đoạn tài liệu khớp câu hỏi nhất, chấm điểm theo số từ khoá trùng. */
function timDoan(ds: TaiLieu[], cau: string, so: number) {
  const tk = [...new Set(tuKhoa(cau))];
  if (!tk.length) return [];
  const ra: { tl: TaiLieu; chu: string; diem: number }[] = [];
  for (const tl of ds) {
    const ten = bo(tl.ten);
    for (const p of tl.noiDung.split(/\n\s*\n|(?<=\.)\s+(?=[A-ZÀ-Ỹ])/).map((x) => x.trim()).filter((x) => x.length > 20)) {
      const b = ' ' + bo(p) + ' ';
      let d = 0; for (const w of tk) { if (b.includes(' ' + w + ' ')) d += 2; else if (b.includes(w)) d += 1; if (ten.includes(w)) d += 0.5; }
      if (d > 0) ra.push({ tl, chu: p.slice(0, 1200), diem: d });
    }
  }
  return ra.sort((a, b) => b.diem - a.diem).slice(0, so);
}

export async function ngCanhCongTy(cau: string): Promise<{ chu: string; nguon: string[] }> {
  const tl = await docHet<TaiLieu>('taiLieu').catch(() => [] as TaiLieu[]);
  if (!tl.length) return { chu: 'Công ty chưa nạp tài liệu nào.', nguon: [] };
  const doan = timDoan(tl, cau, 6);
  const ds = 'Tài liệu công ty đang có: ' + tl.slice(0, 40).map((t) => t.ten).join('; ');
  return { chu: ds + (doan.length ? '\n\n[Trích tài liệu]\n' + doan.map((d) => `(${d.tl.ten}) ${d.chu}`).join('\n---\n') : ''), nguon: [...new Set(doan.map((d) => d.tl.ten))] };
}
