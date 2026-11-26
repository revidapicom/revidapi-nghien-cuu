/**
 * Kho của AI Research — IndexedDB trên trình duyệt khách, không lên máy chủ.
 * Mỗi lượt tìm (tay hoặc theo lịch) là một `BoDuLieu`; lịch hẹn giờ ở kho 'lich'.
 */
import type { Bai, BinhLuan, Lich, Nen } from './nghien-cuu';

export type BoDuLieu = {
  id: string; ten: string; loai: 'da-kenh' | 'thi-truong' | 'khach' | 'bao-cao';
  tuKhoa: string; nen: Nen[]; luc: number; nguon: 'tay' | 'lich';
  bai: Bai[]; binhLuan?: BinhLuan[]; phanTich?: string; noiDung?: string; credit: number;
};

const KHO = ['bo', 'lich'] as const;
type Kho = typeof KHO[number];

let _db: Promise<IDBDatabase> | null = null;
function mo() {
  _db ??= new Promise((ok, loi) => {
    const r = indexedDB.open('revidapi-nghiencuu', 1);
    r.onupgradeneeded = () => { for (const k of KHO) if (!r.result.objectStoreNames.contains(k)) r.result.createObjectStore(k, { keyPath: 'id' }); };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => { _db = null; loi(r.error); };
  });
  return _db;
}
const cho = <T,>(r: IDBRequest<T>) => new Promise<T>((ok, loi) => { r.onsuccess = () => ok(r.result); r.onerror = () => loi(r.error); });

export async function docHet<T>(kho: Kho): Promise<T[]> {
  const db = await mo();
  return cho(db.transaction(kho).objectStore(kho).getAll()) as Promise<T[]>;
}
export async function ghi<T>(kho: Kho, v: T) {
  const db = await mo();
  await cho(db.transaction(kho, 'readwrite').objectStore(kho).put(v));
}
export async function xoa(kho: Kho, id: string) {
  const db = await mo();
  await cho(db.transaction(kho, 'readwrite').objectStore(kho).delete(id));
}

export const docBo = async () => (await docHet<BoDuLieu>('bo')).sort((a, b) => b.luc - a.luc);
export const docLich = () => docHet<Lich>('lich');
