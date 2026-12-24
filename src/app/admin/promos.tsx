import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { AdminScreen, Banner, Card, ChipGroup, FormField, SmallButton } from '@/components/admin-ui';
import { ADMIN } from '@/constants/routes';
import { Font } from '@/constants/theme';
import { useBackOffice } from '@/hooks/use-back-office';
import { useNow } from '@/hooks/use-now';
import { listAgencies, listTours } from '@/lib/admin-api';
import { formatBaht, formatShortThaiDate } from '@/lib/format';
import {
  createPromo,
  listPromos,
  PROMO_CODE_RE,
  promoLabel,
  promoUsage,
  updatePromo,
  type PromoCode,
  type PromoKind,
  type PromoUsage,
} from '@/lib/promo-api';
import { makeStyles } from '@/theme/theme-provider';

// โค้ดส่วนลด: เอเจนซีสร้าง/ปิดโค้ดของตัวเอง และดูว่ามีคนใช้กี่ครั้ง ผู้ดูแลแพลตฟอร์มดูได้ทุกเอเจนซี (อ่านอย่างเดียว)

const KINDS: readonly PromoKind[] = ['pct', 'amount'];
const DURATIONS = ['7', '30', '90', 'none'] as const;
type Duration = (typeof DURATIONS)[number];
const DURATION_LABEL: Record<Duration, string> = { '7': '7 วัน', '30': '30 วัน', '90': '90 วัน', none: 'ไม่หมดอายุ' };

type Form = {
  code: string;
  kind: PromoKind;
  value: string;
  minTotal: string;
  maxUses: string;
  perUser: string;
  duration: Duration;
  tours: string[];
};
const EMPTY: Form = { code: '', kind: 'pct', value: '10', minTotal: '', maxUses: '', perUser: '1', duration: '30', tours: [] };

const int = (s: string) => (s.trim() === '' ? NaN : Number(s.replace(/[,\s]/g, '')));

export default function PromosAdminScreen() {
  const styles = useStyles();
  const scope = useBackOffice();
  const platform = scope.mode === 'platform';
  const [promos, setPromos] = useState<PromoCode[] | null>(null);
  const [usage, setUsage] = useState<Record<string, PromoUsage>>({});
  const [tourNames, setTourNames] = useState<Record<string, string>>({});
  const [agencyNames, setAgencyNames] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const reload = () => setVersion((v) => v + 1);
  const now = useNow(60000);

  useEffect(() => {
    if (scope.mode === 'none') return;
    let cancelled = false;
    (async () => {
      const [p, t, a] = await Promise.all([
        listPromos(scope.agencyId),
        listTours(scope.agencyId),
        platform ? listAgencies() : Promise.resolve(null),
      ]);
      if (cancelled) return;
      if (p.data === null) {
        setError(p.error);
        setPromos([]);
        return;
      }
      const agencies = [...new Set(p.data.map((x) => x.agency_id))];
      const usages = await Promise.all(agencies.map((id) => promoUsage(id)));
      if (cancelled) return;
      setError(null);
      setPromos(p.data);
      setUsage(Object.assign({}, ...usages));
      setTourNames(Object.fromEntries((t.data ?? []).map((x) => [x.id, x.title])));
      if (a?.data) setAgencyNames(Object.fromEntries(a.data.map((x) => [x.id, x.name])));
    })();
    return () => {
      cancelled = true;
    };
  }, [scope.mode, scope.agencyId, platform, version]);

  const active = (promos ?? []).filter((p) => p.active && !(p.ends_at && Date.parse(p.ends_at) <= now));
  const inactive = (promos ?? []).filter((p) => !active.includes(p));

  return (
    <AdminScreen
      title="โค้ดส่วนลด"
      subtitle={
        platform
          ? 'โค้ดส่วนลดของทุกเอเจนซี (เอเจนซีเป็นผู้ออกส่วนลด)'
          : 'สร้างโค้ดไปแจกในเพจหรือกลุ่มลูกค้า ลูกค้ากรอกตอนจอง ส่วนลดหักจากยอดของคุณ'
      }
      backTo={ADMIN}>
      {error && <Banner kind="error">{error}</Banner>}

      {scope.mode === 'agency' && scope.canEdit && (
        <CreateCard agencyId={scope.agencyId} tourNames={tourNames} onCreated={reload} />
      )}
      {scope.mode === 'agency' && !scope.canEdit && (
        <Banner kind="warn">เอเจนซีต้องได้รับอนุมัติก่อน จึงจะสร้างโค้ดส่วนลดได้</Banner>
      )}

      {promos === null && <Text style={styles.muted}>กำลังโหลด…</Text>}
      {promos !== null && promos.length === 0 && !error && <Text style={styles.muted}>ยังไม่มีโค้ดส่วนลด</Text>}

      {active.length > 0 && <Text style={styles.section}>ใช้งานอยู่ ({active.length})</Text>}
      {active.map((p) => (
        <PromoCard
          key={p.id}
          promo={p}
          usage={usage[p.id]}
          tourNames={tourNames}
          agencyName={platform ? agencyNames[p.agency_id] : undefined}
          canEdit={!platform && scope.canEdit}
          onChanged={reload}
        />
      ))}
      {inactive.length > 0 && <Text style={styles.section}>ปิดแล้ว / หมดอายุ ({inactive.length})</Text>}
      {inactive.map((p) => (
        <PromoCard
          key={p.id}
          promo={p}
          usage={usage[p.id]}
          tourNames={tourNames}
          agencyName={platform ? agencyNames[p.agency_id] : undefined}
          canEdit={!platform && scope.canEdit}
          onChanged={reload}
        />
      ))}
    </AdminScreen>
  );
}

function CreateCard(props: { agencyId: string; tourNames: Record<string, string>; onCreated: () => void }) {
  const styles = useStyles();
  const [form, setForm] = useState<Form>(EMPTY);
  const [errors, setErrors] = useState<Partial<Record<keyof Form, string>>>({});
  const [banner, setBanner] = useState<{ kind: 'error' | 'ok'; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));
  const tourIds = Object.keys(props.tourNames);

  const save = async () => {
    setBanner(null);
    const code = form.code.trim().toUpperCase();
    const value = int(form.value);
    const minTotal = form.minTotal.trim() ? int(form.minTotal) : 0;
    const maxUses = form.maxUses.trim() ? int(form.maxUses) : null;
    const perUser = int(form.perUser);
    const e: Partial<Record<keyof Form, string>> = {};
    if (!PROMO_CODE_RE.test(code)) e.code = 'ใช้ A-Z และ 0-9 ยาว 3-20 ตัว เช่น SUMMER10';
    if (!(Number.isInteger(value) && value > 0)) e.value = 'ตัวเลขมากกว่า 0';
    else if (form.kind === 'pct' && value > 50) e.value = 'ลดได้ไม่เกิน 50%';
    if (!(Number.isInteger(minTotal) && minTotal >= 0)) e.minTotal = 'ตัวเลข (บาท)';
    if (maxUses !== null && !(Number.isInteger(maxUses) && maxUses > 0)) e.maxUses = 'ตัวเลขมากกว่า 0 หรือเว้นว่าง';
    if (!(Number.isInteger(perUser) && perUser >= 1 && perUser <= 20)) e.perUser = '1-20';
    setErrors(e);
    if (Object.keys(e).length > 0) return;

    setSaving(true);
    const res = await createPromo(props.agencyId, {
      code,
      kind: form.kind,
      value,
      min_total: minTotal,
      max_uses: maxUses,
      per_user: perUser,
      tour_ids: form.tours.length > 0 ? form.tours : null,
      ends_at:
        form.duration === 'none' ? null : new Date(Date.now() + Number(form.duration) * 86400000).toISOString(),
    });
    setSaving(false);
    if (res.data === null) return setBanner({ kind: 'error', text: res.error });
    setForm(EMPTY);
    setBanner({ kind: 'ok', text: `สร้างโค้ด ${res.data.code} แล้ว ลูกค้าใช้ได้ทันที` });
    props.onCreated();
  };

  return (
    <Card title="สร้างโค้ดใหม่">
      <FormField
        label="โค้ด"
        value={form.code}
        onChangeText={(v) => set('code', v.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
        placeholder="SUMMER10"
        autoCapitalize="characters"
        maxLength={20}
        error={errors.code}
      />
      <ChipGroup
        options={KINDS}
        value={form.kind}
        onChange={(k) => set('kind', k)}
        label={(k) => (k === 'pct' ? 'ลดเป็น %' : 'ลดเป็นบาท')}
      />
      <FormField
        label={form.kind === 'pct' ? 'ลดกี่ %' : 'ลดกี่บาท (ต่อการจอง)'}
        value={form.value}
        onChangeText={(v) => set('value', v)}
        keyboardType="number-pad"
        hint="ส่วนลดไม่เกินครึ่งของยอดจอง และใช้ร่วมกับดีลไฟไหม้ไม่ได้"
        error={errors.value}
      />
      <FormField
        label="ยอดจองขั้นต่ำ (บาท)"
        value={form.minTotal}
        onChangeText={(v) => set('minTotal', v)}
        keyboardType="number-pad"
        placeholder="ไม่มีขั้นต่ำ"
        error={errors.minTotal}
      />
      <FormField
        label="ใช้ได้ทั้งหมดกี่ครั้ง"
        value={form.maxUses}
        onChangeText={(v) => set('maxUses', v)}
        keyboardType="number-pad"
        placeholder="ไม่จำกัด"
        error={errors.maxUses}
      />
      <FormField
        label="ใช้ได้กี่ครั้งต่อคน"
        value={form.perUser}
        onChangeText={(v) => set('perUser', v)}
        keyboardType="number-pad"
        error={errors.perUser}
      />
      <Text style={styles.label}>อายุโค้ด</Text>
      <ChipGroup options={DURATIONS} value={form.duration} onChange={(d) => set('duration', d)} label={(d) => DURATION_LABEL[d]} />
      <Text style={styles.label}>ใช้กับทัวร์</Text>
      <Text style={styles.muted}>{form.tours.length === 0 ? 'ทุกทัวร์ของเอเจนซี' : `เฉพาะ ${form.tours.length} ทัวร์ที่เลือก`}</Text>
      <View style={styles.wrap}>
        {tourIds.map((id) => {
          const on = form.tours.includes(id);
          return (
            <SmallButton
              key={id}
              title={`${on ? '✓ ' : ''}${props.tourNames[id]}`}
              variant={on ? 'marigold' : 'muted'}
              onPress={() => set('tours', on ? form.tours.filter((x) => x !== id) : [...form.tours, id])}
            />
          );
        })}
      </View>
      {banner && <Banner kind={banner.kind}>{banner.text}</Banner>}
      <View style={styles.actions}>
        <SmallButton title={saving ? 'กำลังสร้าง…' : 'สร้างโค้ด'} variant="marigold" disabled={saving} onPress={save} />
      </View>
    </Card>
  );
}

function PromoCard(props: {
  promo: PromoCode;
  usage?: PromoUsage;
  tourNames: Record<string, string>;
  agencyName?: string;
  canEdit: boolean;
  onChanged: () => void;
}) {
  const styles = useStyles();
  const { promo: p, usage: u } = props;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const now = useNow(60000);
  const expired = !!p.ends_at && Date.parse(p.ends_at) <= now;

  const patch = async (change: Parameters<typeof updatePromo>[1]) => {
    setBusy(true);
    setError(null);
    const res = await updatePromo(p.id, change);
    setBusy(false);
    if (res.error) return setError(res.error);
    props.onChanged();
  };

  const conditions = [
    promoLabel(p),
    p.min_total > 0 ? `ขั้นต่ำ ${formatBaht(p.min_total)}` : null,
    p.per_user > 1 ? `คนละ ${p.per_user} ครั้ง` : 'คนละ 1 ครั้ง',
    p.ends_at ? `${expired ? 'หมดอายุ' : 'ถึง'} ${formatShortThaiDate(p.ends_at.slice(0, 10))}` : 'ไม่หมดอายุ',
  ].filter(Boolean);

  return (
    <Card
      title={p.code}
      right={<Text style={styles.status}>{!p.active ? 'ปิดแล้ว' : expired ? 'หมดอายุ' : 'ใช้งานอยู่'}</Text>}>
      {props.agencyName && <Text style={styles.muted}>{props.agencyName}</Text>}
      <Text style={styles.body}>{conditions.join(' · ')}</Text>
      <Text style={styles.muted}>
        {p.tour_ids?.length ? `เฉพาะ: ${p.tour_ids.map((id) => props.tourNames[id] ?? id).join(', ')}` : 'ใช้ได้ทุกทัวร์'}
      </Text>
      <View style={styles.stats}>
        <Stat label="ใช้แล้ว" value={`${u?.uses ?? 0}${p.max_uses ? `/${p.max_uses}` : ''}`} />
        <Stat label="ชำระแล้ว" value={`${u?.paid_uses ?? 0}`} />
        <Stat label="ส่วนลดที่ให้" value={formatBaht(u?.discount_total ?? 0)} />
        <Stat label="ยอดขายจากโค้ด" value={formatBaht(u?.revenue ?? 0)} />
      </View>
      {error && <Banner kind="error">{error}</Banner>}
      {props.canEdit && (
        <View style={styles.actions}>
          {p.active && !expired && (
            <SmallButton
              title="ปิดโค้ด"
              variant="danger"
              confirm="ยืนยันปิดโค้ด"
              disabled={busy}
              onPress={() => patch({ active: false })}
            />
          )}
          {(!p.active || expired) && (
            <SmallButton
              title={expired ? 'ต่ออายุ 30 วัน' : 'เปิดใช้อีกครั้ง'}
              variant="marigold"
              disabled={busy}
              onPress={() =>
                patch(
                  expired
                    ? { active: true, ends_at: new Date(Date.now() + 30 * 86400000).toISOString() }
                    : { active: true },
                )
              }
            />
          )}
        </View>
      )}
    </Card>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  const styles = useStyles();
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.muted}>{label}</Text>
    </View>
  );
}

const useStyles = makeStyles((C) =>
  StyleSheet.create({
    muted: { fontFamily: Font.regular, fontSize: 13, lineHeight: 20, color: C.muted },
    body: { fontFamily: Font.medium, fontSize: 14, lineHeight: 22, color: C.text },
    label: { fontFamily: Font.semi, fontSize: 14, color: C.text },
    section: { fontFamily: Font.semi, fontSize: 15, color: C.text, marginTop: 4 },
    status: { fontFamily: Font.semi, fontSize: 12, color: C.muted },
    wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'flex-end' },
    stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    stat: { flexGrow: 1, flexBasis: '45%', padding: 10, borderRadius: 14, backgroundColor: C.surface },
    statValue: { fontFamily: Font.bold, fontSize: 16, color: C.text },
  }),
);
