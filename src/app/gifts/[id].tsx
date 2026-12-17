import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Share, StyleSheet, Text, View } from 'react-native';

import { AdminScreen, Banner, ChipGroup, SmallButton } from '@/components/admin-ui';
import { GiftCardView } from '@/components/gift-card';
import { PrimaryButton } from '@/components/primary-button';
import { Font } from '@/constants/theme';
import { formatBaht, formatThaiDate } from '@/lib/format';
import { cancelGift, getGift, giftShareMessage, GIFT_STATUS_LABEL, payGift, type GiftCard } from '@/lib/gift';
import { useAuth } from '@/store/auth';
import type { PaymentMethod } from '@/store/bookings';
import { makeStyles } from '@/theme/theme-provider';

const METHODS = ['promptpay', 'card'] as const satisfies readonly PaymentMethod[];
const METHOD_LABEL: Record<PaymentMethod, string> = { promptpay: 'พร้อมเพย์ (QR)', card: 'บัตรเครดิต/เดบิต' };

// บัตรของขวัญ 1 ใบ: ชำระเงิน (จำลอง) → แสดงโค้ดและแชร์
export default function GiftScreen() {
  const styles = useStyles();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const [gift, setGift] = useState<GiftCard | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const [method, setMethod] = useState<PaymentMethod>('promptpay');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const userId = user?.id;
  useEffect(() => {
    if (!id || !userId) return;
    let cancelled = false;
    getGift(id).then((res) => {
      if (cancelled) return;
      setError(res.error);
      setGift(res.data);
    });
    return () => {
      cancelled = true;
    };
  }, [id, userId, version]);

  if (!user) {
    return (
      <AdminScreen title="บัตรของขวัญ" backTo="/gifts">
        <Text style={styles.muted}>เข้าสู่ระบบเพื่อดูบัตรของขวัญ</Text>
        <PrimaryButton title="เข้าสู่ระบบ" onPress={() => router.push('/login')} />
      </AdminScreen>
    );
  }
  if (error || gift === null) {
    return (
      <AdminScreen title="บัตรของขวัญ" backTo="/gifts">
        <Banner kind="error">{error ?? 'ไม่พบบัตรนี้'}</Banner>
      </AdminScreen>
    );
  }
  if (!gift) {
    return (
      <AdminScreen title="บัตรของขวัญ" backTo="/gifts">
        <Text style={styles.muted}>กำลังโหลด…</Text>
      </AdminScreen>
    );
  }

  const mine = gift.buyer_id === user?.id;
  const pending = gift.status === 'pending' && mine;

  const pay = async (fail = false) => {
    setBusy(true);
    setMsg(null);
    const res = await payGift(gift.id, method, fail);
    setBusy(false);
    if (res.data === null) return setMsg({ ok: false, text: res.error });
    if (res.data === 'failed') return setMsg({ ok: false, text: 'ชำระเงินไม่ผ่าน (จำลอง) ลองอีกครั้ง' });
    setMsg({ ok: true, text: 'ชำระเงินเรียบร้อย ส่งโค้ดให้ผู้รับได้เลย' });
    setVersion((v) => v + 1);
  };

  const cancel = async () => {
    const res = await cancelGift(gift.id);
    if (res.error) return setMsg({ ok: false, text: res.error });
    router.replace('/gifts');
  };

  const share = () => {
    Share.share({ message: giftShareMessage(gift) }).catch(() => {});
  };

  return (
    <AdminScreen
      title="บัตรของขวัญ"
      subtitle={GIFT_STATUS_LABEL[gift.status]}
      backTo="/gifts"
      footer={
        pending ? (
          <PrimaryButton
            title={busy ? 'กำลังชำระเงิน…' : `ชำระ ${formatBaht(gift.amount)}`}
            arrow
            height={52}
            disabled={busy}
            onPress={() => pay(false)}
          />
        ) : mine && gift.status === 'active' ? (
          <PrimaryButton title="แชร์บัตรให้ผู้รับ" variant="ink" arrow height={52} onPress={share} />
        ) : undefined
      }>
      <GiftCardView
        amount={gift.amount}
        design={gift.design}
        recipient={gift.recipient_name}
        message={gift.message}
        code={gift.code}
        hideCode={!mine || gift.status === 'pending'}
      />
      {msg && <Banner kind={msg.ok ? 'ok' : 'error'}>{msg.text}</Banner>}

      {pending && (
        <>
          <Banner kind="warn">โหมดจำลอง: ไม่มีการตัดเงินจริง</Banner>
          <ChipGroup options={METHODS} value={method} onChange={setMethod} label={(m) => METHOD_LABEL[m]} />
          <View style={styles.row}>
            <SmallButton title="จำลองจ่ายไม่ผ่าน" disabled={busy} onPress={() => pay(true)} />
            <SmallButton title="ยกเลิกบัตรนี้" variant="danger" confirm="แตะอีกครั้งเพื่อยกเลิก" onPress={cancel} />
          </View>
        </>
      )}

      {mine && gift.status === 'active' && (
        <View style={styles.card}>
          <Text style={styles.h2}>ส่งให้ผู้รับ</Text>
          <Text style={styles.line}>1. กด “แชร์บัตรให้ผู้รับ” ส่งทาง LINE หรือข้อความ</Text>
          <Text style={styles.line}>2. ผู้รับเปิดแอป → บัญชี → บัตรของขวัญ → ใส่โค้ด</Text>
          <Text style={styles.line}>3. มูลค่าบัตรเข้ากระเป๋าเครดิตของผู้รับ ใช้ตอนจองทัวร์ได้เต็มจำนวน</Text>
          <Text style={styles.muted}>
            โค้ดนี้ใช้ได้ครั้งเดียว เก็บไว้อย่าแชร์ในที่สาธารณะ
            {gift.expires_at ? ` · ใช้ได้ถึง ${formatThaiDate(gift.expires_at.slice(0, 10))}` : ''}
          </Text>
        </View>
      )}

      {gift.status === 'redeemed' && (
        <Banner kind="ok">
          {gift.redeemed_by === user?.id
            ? `คุณรับบัตรนี้แล้ว ${formatBaht(gift.amount)} อยู่ในกระเป๋าเครดิต ใช้ตอนจองทัวร์ได้เลย`
            : `ผู้รับใช้บัตรนี้แล้ว${gift.redeemed_at ? ` เมื่อ ${formatThaiDate(gift.redeemed_at.slice(0, 10))}` : ''}`}
        </Banner>
      )}
      {gift.status === 'redeemed' && gift.redeemed_by === user?.id && (
        <PrimaryButton title="ไปเลือกทัวร์" variant="ink" arrow onPress={() => router.navigate('/explore')} />
      )}
    </AdminScreen>
  );
}

const useStyles = makeStyles((C) =>
  StyleSheet.create({
    muted: { fontFamily: Font.regular, fontSize: 13, lineHeight: 20, color: C.muted },
    h2: { fontFamily: Font.displaySemi, fontSize: 16, lineHeight: 24, color: C.text },
    line: { fontFamily: Font.regular, fontSize: 14, lineHeight: 22, color: C.body },
    card: { borderRadius: 24, backgroundColor: C.surface, padding: 16, gap: 6 },
    row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  }),
);
