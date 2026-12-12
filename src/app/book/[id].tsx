import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { PrimaryButton } from '@/components/primary-button';
import { Font, MaxContentWidth } from '@/constants/theme';
import { makeStyles, useColors } from '@/theme/theme-provider';
import { useTours } from '@/store/tours';
import { dealPct, discounted } from '@/lib/deals';
import { formatBaht, formatDuration, formatThaiDate, splitThaiDate } from '@/lib/format';
import { useBookings } from '@/store/bookings';

export default function BookTourScreen() {
  const styles = useStyles();
  const C = useColors();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { getTour, refresh: refreshTours } = useTours();
  const tour = getTour(id);
  const insets = useSafeAreaInsets();
  const { addBooking, requiresLogin } = useBookings();
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const [picked, setDeparture] = useState<string | null>(null);
  const [adults, setAdults] = useState(1);
  const [children, setChildren] = useState(0);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [submitted, setSubmitted] = useState(false);

  // โหลดที่นั่งคงเหลือล่าสุดทุกครั้งที่เปิดหน้าจอง
  useEffect(() => {
    refreshTours();
  }, [refreshTours]);

  if (!tour) {
    return (
      <View style={styles.center}>
        <Text style={styles.muted}>ไม่พบทัวร์นี้</Text>
        <PrimaryButton title="กลับ" variant="ink" onPress={() => router.back()} />
      </View>
    );
  }

  // ที่นั่งคงเหลือ (undefined = ไม่ทราบ เช่น ยังไม่ได้เชื่อม Supabase)
  const seatsFor = (d: string) => tour.seatsLeft?.[d];
  const departure =
    picked ?? tour.departures.find((d) => seatsFor(d) !== 0) ?? tour.departures[0] ?? '';
  const seats = seatsFor(departure);
  const cap = Math.min(tour.maxPerBooking, seats ?? Infinity);

  // ดีลไฟไหม้ของรอบที่เลือก (เซิร์ฟเวอร์คิดราคาเองอีกครั้งตอนจอง ด้วยสูตรเดียวกัน)
  const pct = departure ? dealPct(tour, departure) : 0;
  const adultPrice = discounted(tour.price, pct);
  const childPrice = discounted(tour.childPrice, pct);
  const total = adults * adultPrice + children * childPrice;
  const fullTotal = adults * tour.price + children * tour.childPrice;
  const travellers = adults + children;
  const seatsError =
    seats === 0
      ? 'รอบนี้เต็มแล้ว กรุณาเลือกวันอื่น'
      : travellers > cap
        ? `รอบนี้เหลือ ${cap} ที่ กรุณาลดจำนวนผู้เดินทาง`
        : null;
  const phoneDigits = phone.replace(/\D/g, '');
  const nameError = name.trim().length < 2 ? 'กรุณากรอกชื่อ-นามสกุล' : null;
  const phoneError = phoneDigits.length < 9 || phoneDigits.length > 10 ? 'เบอร์โทรไม่ถูกต้อง' : null;
  const canSubmit = !nameError && !phoneError && !seatsError && departure !== '' && travellers > 0;
  const barBottom = Math.max(insets.bottom, 16);

  const handleConfirm = async () => {
    setSubmitted(true);
    setSaveError(null);
    if (!canSubmit || saving) return;
    if (requiresLogin) {
      router.push('/login');
      return;
    }
    setSaving(true);
    const result = await addBooking({
      tourId: tour.id,
      departure,
      adults,
      children,
      contactName: name.trim(),
      contactPhone: phoneDigits,
      total,
    });
    setSaving(false);
    if (result.error || !result.data) {
      setSaveError(result.error ?? 'จองไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
      return;
    }
    refreshTours();
    // ไปหน้าทริปของฉัน แล้วเปิดหน้าชำระเงินทับ (กดกลับจากหน้าชำระเงินจะเจอรายการจอง)
    if (router.canDismiss()) router.dismissAll();
    router.navigate('/trips');
    router.push({ pathname: '/pay/[id]', params: { id: result.data.id } });
  };

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + 8, paddingBottom: barBottom + 150 }]}
        keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="กลับ"
            onPress={() => router.back()}
            style={styles.circleBtn}>
            <Icon name="back" size={20} color={C.text} strokeWidth={2.2} />
          </Pressable>
          <View style={styles.flex}>
            <Text style={styles.h1} accessibilityRole="header">
              จองทัวร์
            </Text>
            <Text style={styles.muted} numberOfLines={1}>
              {tour.title} · {formatDuration(tour.days, tour.nights)}
            </Text>
          </View>
        </View>

        <Section title="เลือกวันเดินทาง">
          {tour.departures.length === 0 && (
            <Text style={styles.muted}>ยังไม่มีรอบเดินทางที่เปิดจอง</Text>
          )}
          <View style={styles.dates}>
            {tour.departures.map((d) => {
              const active = d === departure;
              const parts = splitThaiDate(d);
              const left = seatsFor(d);
              const full = left === 0;
              const off = dealPct(tour, d);
              return (
                <Pressable
                  key={d}
                  accessibilityRole="button"
                  accessibilityLabel={
                    formatThaiDate(d) +
                    (left === undefined ? '' : full ? ' เต็มแล้ว' : ` เหลือ ${left} ที่`)
                  }
                  accessibilityState={{ selected: active, disabled: full }}
                  disabled={full}
                  onPress={() => setDeparture(d)}
                  style={[styles.dateCard, active && styles.dateCardActive, full && styles.dateFull]}>
                  <Text style={[styles.dateSmall, active && { color: C.selectedMuted }]}>
                    {left === undefined ? parts.month : `${parts.month} · ${parts.weekday}`}
                  </Text>
                  <Text style={[styles.dateDay, active && { color: C.selectedFg }]}>{parts.day}</Text>
                  <View style={[styles.datePill, active && styles.datePillActive]}>
                    <Text style={[styles.datePillText, active && { color: C.tagOnSelectedFg }]}>
                      {left === undefined ? parts.weekday : full ? 'เต็ม' : `เหลือ ${left}`}
                    </Text>
                  </View>
                  {off > 0 && !full && <Text style={styles.dateDeal}>🔥 -{off}%</Text>}
                </Pressable>
              );
            })}
          </View>
        </Section>

        <Section title="ผู้เดินทาง">
          <View style={styles.counters}>
            <Counter
              label="ผู้ใหญ่"
              sub={pct > 0 ? `${formatBaht(adultPrice)} / ท่าน (ลด ${pct}%)` : `${formatBaht(tour.price)} / ท่าน`}
              value={adults}
              min={1}
              max={cap - children}
              onChange={setAdults}
            />
            <Counter
              label="เด็ก 2-11 ปี"
              sub={pct > 0 ? `${formatBaht(childPrice)} / ท่าน (ลด ${pct}%)` : `${formatBaht(tour.childPrice)} / ท่าน`}
              value={children}
              min={0}
              max={cap - adults}
              onChange={setChildren}
            />
          </View>
          {seatsError ? (
            <Text style={styles.error}>{seatsError}</Text>
          ) : (
            <Text style={styles.muted}>
              จองได้สูงสุด {cap} ท่านต่อครั้ง
              {seats !== undefined && seats < tour.maxPerBooking ? ` (รอบนี้เหลือ ${seats} ที่)` : ''}
            </Text>
          )}
        </Section>

        <Section title="ผู้ติดต่อ">
          <Field
            label="ชื่อ"
            value={name}
            onChangeText={setName}
            placeholder="ชื่อ-นามสกุลผู้จอง"
            error={submitted ? nameError : null}
            kind="name"
          />
          <Field
            label="เบอร์โทร"
            value={phone}
            onChangeText={setPhone}
            placeholder="08X-XXX-XXXX"
            error={submitted ? phoneError : null}
            kind="tel"
          />
        </Section>
      </ScrollView>

      <View style={[styles.panel, { bottom: barBottom }]}>
        <View style={styles.panelRow}>
          <Text style={styles.panelLabel}>
            {travellers} ท่าน · {formatThaiDate(departure)}
          </Text>
          <Text style={styles.panelTotal}>{formatBaht(total)}</Text>
        </View>
        {pct > 0 && (
          <Text style={styles.panelDeal}>
            ดีลไฟไหม้ -{pct}% · ประหยัด {formatBaht(fullTotal - total)}
          </Text>
        )}
        {saveError && <Text style={styles.panelError}>{saveError}</Text>}
        <PrimaryButton
          title={saving ? 'กำลังจอง…' : requiresLogin ? 'เข้าสู่ระบบเพื่อจอง' : 'ยืนยันการจอง'}
          arrow
          height={56}
          disabled={saving}
          onPress={handleConfirm}
        />
      </View>
    </KeyboardAvoidingView>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const styles = useStyles();
  return (
    <View style={styles.section}>
      <Text style={styles.h2}>{title}</Text>
      {children}
    </View>
  );
}

function Counter(props: {
  label: string;
  sub: string;
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
}) {
  const styles = useStyles();
  const C = useColors();
  const { label, sub, value, min, max, onChange } = props;
  const canDec = value > min;
  const canInc = value < max;
  return (
    <View style={styles.counter}>
      <View>
        <Text style={styles.counterLabel}>{label}</Text>
        <Text style={styles.counterSub}>{sub}</Text>
      </View>
      <View style={styles.counterRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`ลดจำนวน${label}`}
          disabled={!canDec}
          onPress={() => onChange(value - 1)}
          style={[styles.stepBtn, styles.stepMinus, !canDec && styles.disabled]}>
          <Icon name="minus" size={18} color={C.text} strokeWidth={2.4} />
        </Pressable>
        <Text style={styles.counterValue} accessibilityLabel={`${label} ${value} ท่าน`}>
          {value}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`เพิ่มจำนวน${label}`}
          disabled={!canInc}
          onPress={() => onChange(value + 1)}
          style={[styles.stepBtn, styles.stepPlus, !canInc && styles.disabled]}>
          <Icon name="plus" size={18} color={C.accentBtnFg} strokeWidth={2.4} />
        </Pressable>
      </View>
    </View>
  );
}

function Field(props: {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  placeholder: string;
  error: string | null;
  kind: 'name' | 'tel';
}) {
  const styles = useStyles();
  const C = useColors();
  const tel = props.kind === 'tel';
  return (
    <View style={styles.fieldWrap}>
      <View style={[styles.field, props.error && styles.fieldError]}>
        <Text style={styles.fieldLabel}>{props.label}</Text>
        <TextInput
          value={props.value}
          onChangeText={props.onChangeText}
          placeholder={props.placeholder}
          placeholderTextColor={C.placeholder}
          accessibilityLabel={props.label}
          keyboardType={tel ? 'phone-pad' : 'default'}
          autoComplete={tel ? 'tel' : 'name'}
          textContentType={tel ? 'telephoneNumber' : 'name'}
          maxLength={tel ? 12 : 80}
          style={styles.fieldInput}
        />
      </View>
      {props.error && <Text style={styles.error}>{props.error}</Text>}
    </View>
  );
}

const useStyles = makeStyles((C) => StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: C.bg,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    backgroundColor: C.bg,
  },
  flex: {
    flex: 1,
    minWidth: 0,
  },
  content: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: 20,
    gap: 22,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  circleBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: C.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  h1: {
    fontFamily: Font.display,
    fontSize: 22,
    lineHeight: 32,
    color: C.text,
  },
  h2: {
    fontFamily: Font.displaySemi,
    fontSize: 18,
    lineHeight: 26,
    color: C.text,
  },
  muted: {
    fontFamily: Font.regular,
    fontSize: 13,
    lineHeight: 20,
    color: C.muted,
  },
  section: {
    gap: 10,
  },
  dates: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  dateCard: {
    flexBasis: '22%',
    flexGrow: 1,
    maxWidth: '25%',
    height: 96,
    borderRadius: 22,
    backgroundColor: C.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateFull: {
    opacity: 0.45,
  },
  dateCardActive: {
    backgroundColor: C.selectedBg,
  },
  dateSmall: {
    fontFamily: Font.regular,
    fontSize: 12,
    color: C.muted,
  },
  dateDay: {
    fontFamily: Font.display,
    fontSize: 26,
    lineHeight: 36,
    color: C.text,
  },
  datePill: {
    height: 20,
    paddingHorizontal: 8,
    borderRadius: 10,
    justifyContent: 'center',
  },
  datePillActive: {
    backgroundColor: C.tagOnSelectedBg,
  },
  datePillText: {
    fontFamily: Font.semi,
    fontSize: 11,
    color: C.muted,
  },
  counters: {
    flexDirection: 'row',
    gap: 10,
  },
  counter: {
    flex: 1,
    borderRadius: 24,
    backgroundColor: C.surface,
    padding: 14,
    gap: 10,
  },
  counterLabel: {
    fontFamily: Font.bold,
    fontSize: 15,
    color: C.text,
  },
  counterSub: {
    fontFamily: Font.regular,
    fontSize: 12,
    color: C.muted,
  },
  counterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  counterValue: {
    fontFamily: Font.display,
    fontSize: 26,
    lineHeight: 34,
    color: C.text,
  },
  stepBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepMinus: {
    backgroundColor: C.surfaceMuted,
  },
  stepPlus: {
    backgroundColor: C.accentBtnBg,
  },
  disabled: {
    opacity: 0.35,
  },
  fieldWrap: {
    gap: 4,
  },
  field: {
    height: 56,
    borderRadius: 20,
    backgroundColor: C.surface,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  fieldError: {
    borderColor: C.danger,
  },
  fieldLabel: {
    width: 64,
    fontFamily: Font.semi,
    fontSize: 13,
    color: C.muted,
  },
  fieldInput: {
    flex: 1,
    minWidth: 0,
    height: '100%',
    fontFamily: Font.regular,
    fontSize: 16,
    color: C.text,
  },
  error: {
    fontFamily: Font.medium,
    fontSize: 13,
    color: C.danger,
    paddingLeft: 18,
  },
  panel: {
    position: 'absolute',
    left: 16,
    right: 16,
    maxWidth: MaxContentWidth - 32,
    alignSelf: 'center',
    borderRadius: 32,
    backgroundColor: C.elevated,
    paddingTop: 16,
    paddingHorizontal: 10,
    paddingBottom: 10,
    gap: 12,
  },
  panelRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
  },
  panelError: {
    fontFamily: Font.medium,
    fontSize: 13,
    color: '#FF9C85', // แผงนี้เป็นพื้นเข้มทั้งสองโหมด
    paddingHorizontal: 12,
  },
  panelLabel: {
    fontFamily: Font.regular,
    fontSize: 13,
    color: C.mutedOnInk,
  },
  dateDeal: {
    fontFamily: Font.bold,
    fontSize: 11,
    color: C.danger,
  },
  panelDeal: {
    fontFamily: Font.semi,
    fontSize: 13,
    color: C.lime,
    marginTop: -4,
  },
  panelTotal: {
    fontFamily: Font.display,
    fontSize: 24,
    lineHeight: 32,
    color: C.onElevated,
  },
}));
