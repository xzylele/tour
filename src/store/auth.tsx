import { isAuthRetryableFetchError, type Session, type User } from '@supabase/supabase-js';
import { unregisterPush } from '@/lib/notifications';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

import { supabase, supabaseConfigured } from '@/lib/supabase';

type AuthResult = { error: string | null; needsConfirm?: boolean };

export type AgencyStatus = 'pending' | 'approved' | 'rejected' | 'suspended';
export type MyAgency = { id: string; name: string; status: AgencyStatus; role: 'owner' | 'staff' };

type Roles = { uid: string; admin: boolean; agency: MyAgency | null };

async function fetchRoles(uid: string): Promise<Roles> {
  const [adm, mem] = await Promise.all([
    supabase.from('admins').select('user_id').eq('user_id', uid).maybeSingle(),
    // ถ้ายังไม่ได้รัน migration เอเจนซี ตารางนี้จะไม่มี → ถือว่าไม่ใช่เอเจนซี
    supabase
      .from('agency_members')
      .select('role, agencies (id, name, status)')
      .eq('user_id', uid)
      .maybeSingle(),
  ]);
  const row = mem.data as unknown as {
    role: MyAgency['role'];
    agencies: { id: string; name: string; status: AgencyStatus } | null;
  } | null;
  return {
    uid,
    admin: !adm.error && adm.data !== null,
    agency: !mem.error && row?.agencies ? { ...row.agencies, role: row.role } : null,
  };
}

type AuthContextValue = {
  /** ใส่คีย์ Supabase แล้วหรือยัง */
  configured: boolean;
  /** กำลังโหลด session ที่บันทึกไว้ */
  loading: boolean;
  /** มี session เก็บอยู่ แต่ต่ออายุไม่ได้เพราะไม่มีเน็ต (user เป็น null ทั้งที่ยังไม่ได้ออกจากระบบ) */
  offline: boolean;
  session: Session | null;
  user: User | null;
  /** อยู่ในตาราง admins (เข้าหน้าหลังบ้านได้) */
  isAdmin: boolean;
  /** กำลังเช็กสิทธิ์ผู้ดูแล / เอเจนซี */
  adminLoading: boolean;
  /** เอเจนซีที่ผู้ใช้นี้เป็นสมาชิก (null = ลูกค้าทั่วไป) */
  agency: MyAgency | null;
  /** โหลดสิทธิ์ใหม่ เช่น หลังสมัครเป็นเอเจนซี */
  refreshRoles: () => void;
  signIn: (email: string, password: string) => Promise<AuthResult>;
  signUp: (email: string, password: string) => Promise<AuthResult>;
  signOut: () => Promise<void>;
  requestPasswordReset: (email: string) => Promise<AuthResult>;
  verifyResetCode: (email: string, code: string) => Promise<AuthResult>;
  updatePassword: (password: string) => Promise<AuthResult>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

// แปลข้อความผิดพลาดที่พบบ่อยของ Supabase Auth เป็นภาษาไทย
function thaiError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('invalid login credentials')) return 'อีเมลหรือรหัสผ่านไม่ถูกต้อง';
  if (m.includes('email not confirmed')) return 'กรุณายืนยันอีเมลก่อน (เช็กกล่องจดหมาย)';
  if (m.includes('already registered')) return 'อีเมลนี้สมัครไว้แล้ว ลองเข้าสู่ระบบแทน';
  if (m.includes('password should be')) return 'รหัสผ่านต้องยาวอย่างน้อย 6 ตัวอักษร';
  if (m.includes('rate limit')) return 'ลองบ่อยเกินไป กรุณารอสักครู่แล้วลองใหม่';
  const wait = m.match(/after (\d+) seconds/);
  if (wait) return `ส่งรหัสบ่อยเกินไป กรุณารอ ${wait[1]} วินาทีแล้วลองใหม่`;
  if (m.includes('should be different')) return 'รหัสผ่านใหม่ต้องไม่ซ้ำกับรหัสเดิม';
  if (m.includes('network') || m.includes('fetch')) return 'เชื่อมต่ออินเทอร์เน็ตไม่ได้';
  return message;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(supabaseConfigured);
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    if (!supabaseConfigured) return;
    supabase.auth.getSession().then(({ data, error }) => {
      setSession(data.session);
      setOffline(error !== null && isAuthRetryableFetchError(error));
      setLoading(false);
    });
    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      setSession(next);
      // INITIAL_SESSION ที่เป็น null อาจแปลว่าไม่มีเน็ต ให้ getSession ด้านบนเป็นคนตัดสิน
      if (next || event === 'SIGNED_OUT') setOffline(false);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  // เช็กว่าเป็นผู้ดูแลหรือไม่ ทุกครั้งที่เปลี่ยนผู้ใช้
  // (แค่ซ่อน/แสดงเมนู สิทธิ์จริงถูกบังคับด้วย RLS ในฐานข้อมูล)
  const userId = session?.user.id ?? null;
  const [roles, setRoles] = useState<Roles | null>(null);
  const [rolesVersion, setRolesVersion] = useState(0);
  useEffect(() => {
    if (!supabaseConfigured || !userId) return;
    let cancelled = false;
    fetchRoles(userId).then((r) => {
      if (!cancelled) setRoles(r);
    });
    return () => {
      cancelled = true;
    };
  }, [userId, rolesVersion]);
  const current = userId !== null && roles?.uid === userId ? roles : null;
  const isAdmin = current?.admin ?? false;
  const agency = current?.agency ?? null;
  const adminLoading = userId !== null && current === null;
  const refreshRoles = () => setRolesVersion((v) => v + 1);

  const signIn = async (email: string, password: string): Promise<AuthResult> => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return { error: error ? thaiError(error.message) : null };
  };

  const signUp = async (email: string, password: string): Promise<AuthResult> => {
    const { data, error } = await supabase.auth.signUp({ email, password });
    if (error) return { error: thaiError(error.message) };
    // ถ้าเปิด "Confirm email" ไว้ (ค่าเริ่มต้น) จะยังไม่มี session จนกว่าจะกดลิงก์ในอีเมล
    return { error: null, needsConfirm: !data.session };
  };

  const signOut = async () => {
    // เลิกส่ง push ของบัญชีนี้มาเครื่องนี้ก่อน (ต้องทำตอนยังมี session)
    await unregisterPush();
    await supabase.auth.signOut();
  };

  // ลืมรหัสผ่าน: ส่งรหัสตัวเลขทางอีเมล แล้วตั้งรหัสใหม่ในแอปได้เลย
  // (ไม่ต้องกดลิงก์ในอีเมล จึงใช้ได้ใน Expo Go โดยไม่ต้องตั้ง deep link)
  const requestPasswordReset = async (email: string): Promise<AuthResult> => {
    const { error } = await supabase.auth.resetPasswordForEmail(email);
    return { error: error ? thaiError(error.message) : null };
  };

  const verifyResetCode = async (email: string, code: string): Promise<AuthResult> => {
    // ยืนยันรหัสสำเร็จ = เข้าสู่ระบบด้วยบัญชีนั้นชั่วคราว เพื่อให้ตั้งรหัสผ่านใหม่ได้
    const { error } = await supabase.auth.verifyOtp({ email, token: code, type: 'recovery' });
    if (!error) return { error: null };
    const translated = thaiError(error.message);
    // ข้อความอื่นที่ไม่รู้จัก ส่วนใหญ่คือรหัสผิดหรือหมดอายุ
    return {
      error: translated === error.message ? 'รหัสไม่ถูกต้องหรือหมดอายุแล้ว ลองขอรหัสใหม่' : translated,
    };
  };

  const updatePassword = async (password: string): Promise<AuthResult> => {
    const { error } = await supabase.auth.updateUser({ password });
    return { error: error ? thaiError(error.message) : null };
  };

  return (
    <AuthContext.Provider
      value={{
        configured: supabaseConfigured,
        loading,
        offline,
        session,
        user: session?.user ?? null,
        isAdmin,
        adminLoading,
        agency,
        refreshRoles,
        signIn,
        signUp,
        signOut,
        requestPasswordReset,
        verifyResetCode,
        updatePassword,
      }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
