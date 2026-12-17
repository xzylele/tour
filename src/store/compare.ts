// รายการทัวร์ที่เลือกไว้เปรียบเทียบ (สูงสุด 3) เก็บในหน่วยความจำ ใช้ร่วมกันทุกหน้า
import { useSyncExternalStore } from 'react';

export const MAX_COMPARE = 3;

let ids: string[] = [];
const listeners = new Set<() => void>();

function set(next: string[]) {
  ids = next;
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

const snapshot = () => ids;

export function useCompare() {
  const list = useSyncExternalStore(subscribe, snapshot, snapshot);
  return {
    ids: list,
    has: (id: string) => list.includes(id),
    full: list.length >= MAX_COMPARE,
    /** เพิ่ม/เอาออก ถ้าเต็มแล้วจะไม่เพิ่ม (คืน false) */
    toggle: (id: string): boolean => {
      if (ids.includes(id)) {
        set(ids.filter((x) => x !== id));
        return true;
      }
      if (ids.length >= MAX_COMPARE) return false;
      set([...ids, id]);
      return true;
    },
    remove: (id: string) => set(ids.filter((x) => x !== id)),
    clear: () => set([]),
  };
}
