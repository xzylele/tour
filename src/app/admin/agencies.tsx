import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { AdminScreen, Banner, Card, ChipGroup, FormField, SmallButton } from '@/components/admin-ui';
import { Font } from '@/constants/theme';
import { useBackOffice } from '@/hooks/use-back-office';
import {
  listAgencies,
  OFFICIAL_AGENCY_ID,
  reviewAgency,
  type AdminAgency,
  type AgencyStatus,
} from '@/lib/admin-api';
import { formatShortThaiDate } from '@/lib/format';
import { useTours } from '@/store/tours';
import { makeStyles } from '@/theme/theme-provider';

const FILTERS = ['pending', 'approved', 'suspended', 'rejected', 'all'] as const;
type Filter = (typeof FILTERS)[number];
const LABEL: Record<Filter, string> = {
  pending: 'รออนุมัติ',
  approved: 'อนุมัติแล้ว',
  suspended: 'ระงับ',
  rejected: 'ไม่อนุมัติ',
  all: 'ทั้งหมด',
};

// ผู้ดูแลแพลตฟอร์มเท่านั้น: ตรวจและอนุมัติเอเจนซี ตั้งค่าคอมมิชชัน
export default function AdminAgencies() {
  const styles = useStyles();
  const scope = useBackOffice();
  const { refresh: refreshCustomerTours } = useTours();
  const [agencies, setAgencies] = useState<AdminAgency[] | null>(null);
  const [filter, setFilter] = useState<Filter>('pending');
  const [error, setError] = useState<string | null>(null);

  const platform = scope.mode === 'platform';

  useFocusEffect(
    useCallback(() => {
      if (!platform) return;
      let cancelled = false;
      listAgencies().then((res) => {
        if (cancelled) return;
        setError(res.error);
        if (res.data) setAgencies(res.data);
      });
      return () => {
        cancelled = true;
      };
    }, [platform]),
  );

  if (!platform) {
    return (
      <AdminScreen title="เอเจนซี">
        <Banner kind="error">หน้านี้สำหรับผู้ดูแลแพลตฟอร์มเท่านั้น</Banner>
      </AdminScreen>
    );
  }

  const reload = async () => {
    const res = await listAgencies();
    setError(res.error);
    if (res.data) setAgencies(res.data);
    refreshCustomerTours(); // อนุมัติ/ระงับ มีผลกับทัวร์ที่ลูกค้าเห็น
  };

  const all = (agencies ?? []).filter((a) => a.id !== OFFICIAL_AGENCY_ID);
  const list = all.filter((a) => filter === 'all' || a.status === filter);

  return (
    <AdminScreen title="เอเจนซี" subtitle="ตรวจสอบ อนุมัติ และตั้งค่าคอมมิชชัน">
      {error && <Banner kind="error">{error}</Banner>}
      <ChipGroup
        options={FILTERS}
        value={filter}
        onChange={setFilter}
        label={(f) => `${LABEL[f]} (${all.filter((a) => f === 'all' || a.status === f).length})`}
      />
      {agencies === null && <Text style={styles.muted}>กำลังโหลด…</Text>}
      {agencies !== null && list.length === 0 && <Text style={styles.muted}>ไม่มีรายการ</Text>}
      {list.map((a) => (
        <AgencyCard key={a.id} agency={a} onChanged={reload} />
      ))}
    </AdminScreen>
  );
}

function AgencyCard({ agency: a, onChanged }: { agency: AdminAgency; onChanged: () => Promise<void> }) {
  const styles = useStyles();
  const p = a.agency_private;
  const [rate, setRate] = useState(String(Math.round((p?.commission_rate ?? 0.1) * 1000) / 10));
  const [note, setNote] = useState(p?.review_note ?? '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const act = async (status: AgencyStatus) => {
    const pct = Number(rate);
    if (!(pct >= 0 && pct <= 50)) return setError('ค่าคอมมิชชันต้องอยู่ระหว่าง 0-50%');
    setBusy(true);
    setError(null);
    const res = await reviewAgency(a.id, status, Math.round(pct * 10) / 1000, note.trim() || null);
    if (res.error) setError(res.error);
    else await onChanged();
    setBusy(false);
  };

  return (
    <Card title={a.name} right={<Text style={styles.status}>{LABEL[a.status]}</Text>}>
      {a.description ? <Text style={styles.body}>{a.description}</Text> : null}
      <Text style={styles.muted}>
        ใบอนุญาต {p?.license_no ?? '-'} · สมัครเมื่อ {formatShortThaiDate(a.created_at.slice(0, 10))}
      </Text>
      {p && (
        <View style={styles.contact}>
          <Pressable accessibilityRole="link" onPress={() => Linking.openURL(`tel:${p.phone}`)} hitSlop={6}>
            <Text style={styles.link}>{p.phone}</Text>
          </Pressable>
          <Pressable accessibilityRole="link" onPress={() => Linking.openURL(`mailto:${p.email}`)} hitSlop={6}>
            <Text style={styles.link}>{p.email}</Text>
          </Pressable>
        </View>
      )}
      {error && <Banner kind="error">{error}</Banner>}
      <View style={styles.row}>
        <View style={styles.rateBox}>
          <FormField label="คอมมิชชัน (%)" value={rate} onChangeText={setRate} keyboardType="decimal-pad" />
        </View>
        <View style={styles.flex}>
          <FormField label="หมายเหตุ (ไม่บังคับ)" value={note} onChangeText={setNote} />
        </View>
      </View>
      <View style={styles.actions}>
        {a.status !== 'approved' && (
          <SmallButton title="อนุมัติ" variant="marigold" disabled={busy} onPress={() => act('approved')} />
        )}
        {a.status === 'approved' && (
          <SmallButton title="บันทึกค่าคอมมิชชัน" disabled={busy} onPress={() => act('approved')} />
        )}
        {a.status === 'pending' && (
          <SmallButton
            title="ไม่อนุมัติ"
            variant="danger"
            confirm="แตะอีกครั้งเพื่อยืนยัน"
            disabled={busy}
            onPress={() => act('rejected')}
          />
        )}
        {a.status === 'approved' && (
          <SmallButton
            title="ระงับ (ซ่อนทัวร์ทั้งหมด)"
            variant="danger"
            confirm="แตะอีกครั้งเพื่อระงับ"
            disabled={busy}
            onPress={() => act('suspended')}
          />
        )}
      </View>
      <Text style={styles.muted}>ค่าคอมมิชชันใหม่มีผลกับการจองหลังจากนี้เท่านั้น</Text>
    </Card>
  );
}

const useStyles = makeStyles((C) =>
  StyleSheet.create({
    flex: { flex: 1, minWidth: 160 },
    body: { fontFamily: Font.regular, fontSize: 14, lineHeight: 22, color: C.text },
    muted: { fontFamily: Font.regular, fontSize: 13, lineHeight: 20, color: C.muted },
    status: { fontFamily: Font.semi, fontSize: 13, color: C.muted },
    link: { fontFamily: Font.medium, fontSize: 14, color: C.text, textDecorationLine: 'underline' },
    contact: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
    row: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    rateBox: { width: 130 },
    actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  }),
);
