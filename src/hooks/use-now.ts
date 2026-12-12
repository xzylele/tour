import { useEffect, useState } from 'react';

/** เวลาปัจจุบัน (ms) อัปเดตทุก intervalMs ใช้กับตัวนับถอยหลัง */
export function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}
