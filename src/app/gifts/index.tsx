import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { AdminScreen, Banner } from '@/components/admin-ui';
import { PrimaryButton } from '@/components/primary-button';
import { HOME } from '@/constants/routes';
import { Font } from '@/constants/theme';
import { formatBaht } from '@/lib/format';
import {
  GIFT_DESIGNS,
  GIFT_STATUS_LABEL,
  listMyGifts,
  normalizeGiftCode,
  redeemGift,
  type GiftCard,
} from '@/lib/gift';
import { useAuth } from '@/store/auth';
import { makeStyles, useAppTheme, useColors } from '@/theme/theme-provider';

// บัตรของขวัญ: รับบัตร (ใส่โค้ด), ส่งบัตรใหม่, บัตรที่ซื้อ/รับ
export default function GiftsScreen() {
  const styles = useStyles();
  const C = useColors();
  const { scheme } = useAppTheme();
  const { configured, user } = useAuth();
  const userId = user?.id;
  const [gifts, setGifts] = useState<GiftCard[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!configured || !userId) return;
      let cancelled = false;
      listMyGifts().then((res) => {
        if (cancelled) return;
        setLoadError(res.error);
        setGifts(res.data ?? []);
      });
      return () => {
        cancelled = true;
      };
    }, [configured, userId]),
  );

  if (!configured || !user) {
    return (
      <AdminScreen title="บัตรของขวัญ" backTo={HOME}>
        <Text style={styles.muted}>เข้าสู่ระบบเพื่อรับหรือส่งบัตรของขวัญ</Text>
        <PrimaryButton title="เข้าสู่ระบบ" onPress={() => router.push('/login')} />
      </AdminScreen>
    );
  }

  const redeem = async () => {
    setMsg(null);
    if (code.length !== 12) return setMsg({ ok: false, text: 'โค้ดบัตรมี 12 ตัว' });
    setBusy(true);
    const res = await redeemGift(code);
    setBusy(false);
    if (res.data === null) return setMsg({ ok: false, text: res.error });
    setMsg({ ok: true, text: `รับบัตรแล้ว ${formatBaht(res.data)} เข้ากระเป๋าเครดิต ใช้ตอนจองทัวร์ได้เต็มจำนวน` });
    setCode('');
    const list = await listMyGifts();
    if (list.data) setGifts(list.data);
  };

  const bought = (gifts ?? []).filter((g) => g.buyer_id === userId);
  const received = (gifts ?? []).filter((g) => g.redeemed_by === userId && g.buyer_id !== userId);

  return (
    <AdminScreen title="บัตรของขวัญ" subtitle="ให้ทริปเป็นของขวัญ" backTo={HOME}>
      <View style={styles.card}>
        <Text style={styles.h2}>รับบัตรของขวัญ</Text>
        <Text style={styles.muted}>ใส่โค้ด 12 ตัวที่ได้รับ มูลค่าจะเข้ากระเป๋าเครดิตของคุณ</Text>
        <View style={styles.row}>
          <TextInput
            value={code.replace(/(.{4})(?=.)/g, '$1-')}
            onChangeText={(v) => setCode(normalizeGiftCode(v))}
            placeholder="XXXX-XXXX-XXXX"
            placeholderTextColor={C.placeholder}
            keyboardAppearance={scheme}
            autoCapitalize="characters"
            autoCorrect={false}
            maxLength={14}
            accessibilityLabel="โค้ดบัตรของขวัญ"
            onSubmitEditing={redeem}
            style={styles.input}
          />
          <Pressable
            accessibilityRole="button"
            disabled={busy}
            onPress={redeem}
            style={[styles.applyBtn, busy && styles.disabled]}>
            <Text style={styles.applyText}>{busy ? 'กำลังตรวจ…' : 'รับบัตร'}</Text>
          </Pressable>
        </View>
        {msg && <Banner kind={msg.ok ? 'ok' : 'error'}>{msg.text}</Banner>}
      </View>

      <PrimaryButton title="ส่งบัตรของขวัญให้คนพิเศษ" variant="ink" arrow onPress={() => router.push('/gifts/new')} />

      {loadError && <Banner kind="error">{loadError}</Banner>}
      {gifts === null && !loadError && <Text style={styles.muted}>กำลังโหลด…</Text>}

      {bought.length > 0 && <GiftList title="บัตรที่ฉันซื้อ" items={bought} />}
      {received.length > 0 && <GiftList title="บัตรที่ฉันได้รับ" items={received} />}
    </AdminScreen>
  );
}

function GiftList({ title, items }: { title: string; items: GiftCard[] }) {
  const styles = useStyles();
  return (
    <View style={styles.card}>
      <Text style={styles.h2}>{title}</Text>
      {items.map((g) => {
        const d = GIFT_DESIGNS[g.design] ?? GIFT_DESIGNS.sea;
        return (
          <Pressable
            key={g.id}
            accessibilityRole="button"
            accessibilityLabel={`บัตร ${g.amount} บาท ${g.recipient_name ? `ถึง ${g.recipient_name}` : ''} ${GIFT_STATUS_LABEL[g.status]}`}
            onPress={() => router.push({ pathname: '/gifts/[id]', params: { id: g.id } })}
            style={({ pressed }) => [styles.item, pressed && styles.pressed]}>
            <View style={[styles.swatch, { backgroundColor: d.bg }]}>
              <Text style={styles.swatchText} importantForAccessibility="no">
                {d.emoji}
              </Text>
            </View>
            <View style={styles.flex}>
              <Text style={styles.itemTitle}>
                {formatBaht(g.amount)}
                {g.recipient_name ? ` · ${g.recipient_name}` : ''}
              </Text>
              <Text style={[styles.muted, g.status === 'pending' && styles.warn]}>{GIFT_STATUS_LABEL[g.status]}</Text>
            </View>
            <Text style={styles.chev}>›</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const useStyles = makeStyles((C) =>
  StyleSheet.create({
    flex: { flex: 1, minWidth: 0 },
    muted: { fontFamily: Font.regular, fontSize: 13, lineHeight: 20, color: C.muted },
    warn: { color: C.warningFg },
    h2: { fontFamily: Font.displaySemi, fontSize: 17, lineHeight: 25, color: C.text },
    card: { borderRadius: 24, backgroundColor: C.surface, padding: 16, gap: 10 },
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
      letterSpacing: 1,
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
    item: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 4 },
    pressed: { opacity: 0.7 },
    swatch: { width: 48, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
    swatchText: { fontSize: 18 },
    itemTitle: { fontFamily: Font.semi, fontSize: 15, lineHeight: 22, color: C.text },
    chev: { fontFamily: Font.regular, fontSize: 22, color: C.muted },
  }),
);
