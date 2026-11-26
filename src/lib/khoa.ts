/**
 * API key RevidAPI của khách — bản chạy riêng không có đăng nhập web, key là thứ duy nhất
 * xác định tài khoản. Chỉ lưu trong trình duyệt này, gửi thẳng tới revidapi.com.
 */
export const KHOA_KEY = 'revidapi-key';

export function docKey(): string {
  try { return localStorage.getItem(KHOA_KEY) || ''; } catch { return ''; }
}

/** Key đã dán, hoặc ném lỗi nhắc khách dán key. */
export async function layKhoaTaiKhoan(): Promise<string> {
  const k = docKey().trim();
  if (!/^sk_[\x21-\x7e]+$/.test(k)) throw new Error('Chưa có API key — bấm nút "API key" ở góc trên, dán key RevidAPI rồi thử lại.');
  return k;
}
