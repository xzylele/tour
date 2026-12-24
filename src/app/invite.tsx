import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Share, StyleSheet, Text, TextInput, View } from 'react-native';

import { AdminScreen, Banner } from '@/components/admin-ui';
import { PrimaryButton } from '@/components/primary-button';
import { HOME } from '@/constants/routes';
import { Font } from '@/constants/theme';
import { formatBaht } from '@/lib/format';
import {
  applyReferralCode,
  getMyReferral,
  listWallet,
  shareMessage,
  WALLET_REASON,
  type MyReferral,
  type WalletEntry,
} from '@/lib/referral';
import { useAuth } from '@/store/auth';
import { makeStyles, useAppTheme, useColors } from '@/theme/theme-provider';

// แนะนำเพื่อน: โค้ดของฉัน, ใส่โค้ดเพื่อน, เครดิตคงเหลือ
export default function InviteScreen() {
  const styles = useStyles();
  const C = useColors();
  const { scheme } = useAppTheme();
  const { configured, user } = useAuth();
  const userId = user?.id;
  const [info, setInfo] = useState<MyReferral | null>(null);
  const [wallet, setWallet] = useState<WalletEntry[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (!configured || !userId) return;
    let cancelled = false;
    Promise.all([getMyReferral(), listWallet()]).then(([r, w]) => {
      if (cancelled) return;
      setError(r.error);
      if (r.data) setInfo(r.data);
      setWallet(w);
    });
    return () => {
      cancelled = true;
    };
  }, [configured, userId, version]);

  if (!configured || !user) {
    return (
      <AdminScreen title="แนะนำเพื่อน" backTo={HOME}>
        <Text style={styles.muted}>เข้าสู่ระบบเพื่อรับโค้ดแนะนำของคุณ หรือใส่โค้ดที่เพื่อนส่งมา</Text>
        <PrimaryButton title="เข้าสู่ระบบ" onPress={() => router.push('/login')} />
      </AdminScreen>
    );
  }

  const apply = async () => {
    setMsg(null);
    if (!/^[A-Za-z0-9]{6,12}$/.test(code.trim())) return setMsg({ ok: false, text: 'โค้ดต้องเป็นตัวอักษรหรือตัวเลข 6-12 ตัว' });
    setBusy(true);
    const res = await applyReferralCode(code);
    setBusy(false);
    if (res.data === null) return setMsg({ ok: false, text: res.error });
    setMsg({ ok: true, text: `ได้รับเครดิต ${formatBaht(res.data)} แล้ว ใช้ลดค่าทัวร์ได้ตอนจอง` });
    setCode('');
    setVersion((v) => v + 1);
  };

  const share = () => {
    if (!info) return;
    Share.share({ message: shareMessage(info.code, info.welcome) }).catch(() => {});
  };

  return (
    <AdminScreen title="แนะนำเพื่อน" subtitle="ชวนเพื่อนมาเที่ยว ได้เครดิตทั้งคู่" backTo={HOME}>
      {error && <Banner kind="error">{error}</Banner>}
      {info === null && !error && <Text style={styles.muted}>กำลังโหลด…</Text>}

      {info && (
        <>
          {/* เครดิตคงเหลือ */}
          <View style={styles.hero}>
            <Text style={styles.heroLabel}>เครดิตของคุณ</Text>
            <Text style={styles.heroValue}>{formatBaht(info.balance)}</Text>
            <Text style={styles.heroSub}>ใช้ลดค่าทัวร์ได้ไม่เกิน {info.cap_pct}% ของยอดแต่ละการจอง</Text>
          </View>

          {/* โค้ดของฉัน */}
          <View style={styles.card}>
            <Text style={styles.h2}>โค้ดของคุณ</Text>
            <View style={styles.codeBox}>
              <Text style={styles.code} selectable accessibilityLabel={`โค้ดแนะนำ ${info.code.split('').join(' ')}`}>
                {info.code}
              </Text>
            </View>
            <PrimaryButton title="แชร์ให้เพื่อน" variant="ink" arrow onPress={share} />
            <View style={styles.steps}>
              <Step n={1} text={`เพื่อนใส่โค้ดนี้ในแอป ได้เครดิต ${formatBaht(info.welcome)} ทันที`} />
              <Step n={2} text="เพื่อนจองและออกเดินทางทริปแรก (ไกด์สแกนเช็กอิน)" />
              <Step n={3} text={`คุณได้เครดิต ${formatBaht(info.reward)} ต่อเพื่อน 1 คน`} />
            </View>
            <View style={styles.stats}>
              <Stat label="เพื่อนที่ใส่โค้ด" value={`${info.invited}`} />
              <Stat label="เดินทางแล้ว" value={`${info.rewarded}`} />
              <Stat label="ได้เครดิตรวม" value={formatBaht(info.earned)} />
            </View>
          </View>

          {/* ใส่โค้ดเพื่อน */}
          {info.can_apply && (
            <View style={styles.card}>
              <Text style={styles.h2}>มีโค้ดจากเพื่อนไหม</Text>
              <Text style={styles.muted}>ใส่ได้ครั้งเดียว เฉพาะคนที่ยังไม่เคยจองทัวร์ ได้เครดิต {formatBaht(info.welcome)}</Text>
              <View style={styles.row}>
                <TextInput
                  value={code}
                  onChangeText={(v) => setCode(v.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                  placeholder="เช่น TDAB12CD"
                  placeholderTextColor={C.placeholder}
                  keyboardAppearance={scheme}
                  autoCapitalize="characters"
                  autoCorrect={false}
                  maxLength={12}
                  accessibilityLabel="โค้ดจากเพื่อน"
                  onSubmitEditing={apply}
                  style={styles.input}
                />
                <Pressable
                  accessibilityRole="button"
                  disabled={busy}
                  onPress={apply}
                  style={[styles.applyBtn, busy && styles.disabled]}>
                  <Text style={styles.applyText}>{busy ? 'กำลังตรวจ…' : 'รับเครดิต'}</Text>
                </Pressable>
              </View>
            </View>
          )}
          {msg && <Banner kind={msg.ok ? 'ok' : 'error'}>{msg.text}</Banner>}

          {/* ประวัติเครดิต */}
          {wallet.length > 0 && (
            <View style={styles.card}>
              <Text style={styles.h2}>ประวัติเครดิต</Text>
              {wallet.map((w) => (
                <View key={w.id} style={styles.walletRow}>
                  <View style={styles.flex}>
                    <Text style={styles.walletLabel}>{WALLET_REASON[w.reason]}</Text>
                    <Text style={styles.muted}>
                      {new Date(w.created_at).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: '2-digit' })}
                    </Text>
                  </View>
                  <Text style={[styles.walletAmount, w.amount > 0 && styles.plus]}>
                    {w.amount > 0 ? '+' : '-'}
                    {formatBaht(Math.abs(w.amount))}
                  </Text>
                </View>
              ))}
            </View>
          )}
        </>
      )}
    </AdminScreen>
  );
}

function Step({ n, text }: { n: number; text: string }) {
  const styles = useStyles();
  return (
    <View style={styles.step}>
      <View style={styles.stepNum}>
        <Text style={styles.stepNumText}>{n}</Text>
      </View>
      <Text style={styles.stepText}>{text}</Text>
    </View>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  const styles = useStyles();
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text style={styles.muted}>{label}</Text>
    </View>
  );
}

const useStyles = makeStyles((C) =>
  StyleSheet.create({
    flex: { flex: 1, minWidth: 0 },
    muted: { fontFamily: Font.regular, fontSize: 13, lineHeight: 20, color: C.muted },
    h2: { fontFamily: Font.displaySemi, fontSize: 17, lineHeight: 25, color: C.text },
    hero: { borderRadius: 28, backgroundColor: C.elevated, padding: 20, gap: 2 },
    heroLabel: { fontFamily: Font.medium, fontSize: 13, color: C.mutedOnInk },
    heroValue: { fontFamily: Font.display, fontSize: 36, lineHeight: 48, color: C.marigold },
    heroSub: { fontFamily: Font.regular, fontSize: 12, color: C.mutedOnInk },
    card: { borderRadius: 24, backgroundColor: C.surface, padding: 16, gap: 12 },
    codeBox: {
      borderRadius: 20,
      borderWidth: 2,
      borderStyle: 'dashed',
      borderColor: C.dashed,
      paddingVertical: 14,
      alignItems: 'center',
    },
    code: { fontFamily: Font.display, fontSize: 30, lineHeight: 40, letterSpacing: 4, color: C.text },
    steps: { gap: 8 },
    step: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    stepNum: {
      width: 26,
      height: 26,
      borderRadius: 13,
      backgroundColor: C.marigold,
      alignItems: 'center',
      justifyContent: 'center',
    },
    stepNumText: { fontFamily: Font.bold, fontSize: 13, color: C.onMarigold },
    stepText: { flex: 1, fontFamily: Font.regular, fontSize: 14, lineHeight: 21, color: C.body },
    stats: { flexDirection: 'row', gap: 8 },
    stat: { flex: 1, borderRadius: 18, backgroundColor: C.surfaceMuted, padding: 12 },
    statValue: { fontFamily: Font.display, fontSize: 20, lineHeight: 28, color: C.text },
    row: { flexDirection: 'row', gap: 8 },
    input: {
      flex: 1,
      minWidth: 0,
      height: 50,
      borderRadius: 18,
      backgroundColor: C.surfaceMuted,
      paddingHorizontal: 16,
      fontFamily: Font.semi,
      fontSize: 16,
      letterSpacing: 2,
      color: C.text,
    },
    applyBtn: {
      height: 50,
      paddingHorizontal: 18,
      borderRadius: 18,
      backgroundColor: C.marigold,
      alignItems: 'center',
      justifyContent: 'center',
    },
    applyText: { fontFamily: Font.semi, fontSize: 15, color: C.onMarigold },
    disabled: { opacity: 0.5 },
    walletRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    walletLabel: { fontFamily: Font.medium, fontSize: 14, color: C.text },
    walletAmount: { fontFamily: Font.semi, fontSize: 15, color: C.text },
    plus: { color: C.successFg },
  }),
);
