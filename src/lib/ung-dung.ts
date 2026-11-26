/**
 * Hai lệnh gọi RevidAPI dùng chung cho trang nghiên cứu (cùng tên với dashboard để mã trang giữ nguyên).
 * Mọi lệnh tính tiền như chat thường: theo token thật, không phí riêng.
 */
import { streamChat, type Msg } from './chat-api';
import { layKhoaTaiKhoan } from './khoa';

/** Gọi một endpoint /v1 bằng API key khách đã dán. */
export async function goiV1<T = unknown>(duong: string, than: unknown): Promise<T> {
  const khoa = await layKhoaTaiKhoan();
  const r = await fetch('https://revidapi.com' + duong, {
    method: 'POST', headers: { 'x-api-key': khoa, 'Content-Type': 'application/json' }, body: JSON.stringify(than),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((j as { error?: { message?: string } })?.error?.message || `Lỗi ${r.status}`);
  return j as T;
}

/** Gọi AI một lượt, trả nguyên câu trả lời (bỏ phần <think>). */
export async function hoiAI(model: string, messages: Msg[], signal?: AbortSignal,
                            moiManh?: (chuDenGio: string) => void): Promise<string> {
  let ra = '';
  await streamChat(model, messages, (d) => { ra += d; moiManh?.(ra); }, signal);
  return ra.replace(/<think>[\s\S]*?<\/think>/g, '').trim();
}
