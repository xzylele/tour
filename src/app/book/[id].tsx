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
import { StepBar } from '@/components/step-bar';
import { TravellerForm } from '@/components/traveller-form';
import { Font, MaxContentWidth } from '@/constants/theme';
import { makeStyles, useColors } from '@/theme/theme-provider';
import { useTours } from '@/store/tours';
import { useNow } from '@/hooks/use-now';
import { checkPromo, promoLabel, type PromoQuote } from '@/lib/promo-api';
import { dealPct, discounted, formatCountdown } from '@/lib/deals';
import {
  activeOffer,
  joinWaitlist,
  leaveWaitlist,
  OFFER_MINUTES,
  useMyWaitlist,
  type WaitlistEntry,
} from '@/lib/waitlist';
import { formatBaht, formatDuration, formatThaiDate, splitThaiDate } from '@/lib/format';
import {
  ADDON_UNIT_LABEL,
  addonAmount,
  addonsTotal,
  listTourAddons,
  pickToPayload,
  type AddonPick,
  type TourAddon,
} from '@/lib/addons';
import { getMyWallet, splitCredit } from '@/lib/gift';
import { cashbackFor, getMyMembership } from '@/lib/membership';
import { getMyReferral } from '@/lib/referral';
import { supabaseConfigured } from '@/lib/supabase';
import { useAuth } from '@/store/auth';
import {
  draftError,
  draftsToPayload,
  EMPTY_DRAFT,
  saveTravellers,
  travellerSlots,
  type TravellerDraft,
} from '@/lib/travellers';
import { useBookings } from '@/store/bookings';

export default function BookTourScreen() {
  const styles = useStyles();
  const C = useColors();
  // departure: มาจากแจ้งเตือน "มีที่ว่างแล้ว" ให้เลือกรอบนั้นไว้เลย
  const { id, departure: wanted } = useLocalSearchParams<{ id: string; departure?: string }>();
  const { getTour, refresh: refreshTours } = useTours();
  const tour = getTour(id);
  const insets = useSafeAreaInsets();
  const { addBooking, requiresLogin } = useBookings();
  const waitlist = useMyWaitlist();
  const hasOffer = waitlist.items.some((w) => w.status === 'offered');
  const now = useNow(hasOffer ? 1000 : 30000);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const [picked, setDeparture] = useState<string | null>(null);
  const [adults, setAdults] = useState(1);
  const [children, setChildren] = useState(0);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [submitted, setSubmitted] = useState(false);
  // ข้อมูลผู้เดินทางรายคน (key a1..aN, c1..cM) เก็บไว้แม้ลดจำนวนคน เพิ่มกลับมาข้อมูลเดิมยังอยู่
  const [drafts, setDrafts] = useState<Record<string, TravellerDraft>>({});
  // บริการเสริมของทัวร์นี้ และที่เลือก (id → จำนวนคน)
  const [addons, setAddons] = useState<{ tourId: string; list: TourAddon[] } | null>(null);
  const [pick, setPick] = useState<AddonPick>({});
  // เครดิตจากแนะนำเพื่อน (null = ไม่มี/ยังไม่โหลด)
  const { user } = useAuth();
  const userId = user?.id;
  const [wallet, setWallet] = useState<{
    user: string;
    /** เครดิตโปรโมชัน (ใช้ได้ไม่เกิน capPct%) */
    balance: number;
    /** เครดิตบัตรของขวัญ (ใช้ได้เต็มยอด) */
    gift: number;
    capPct: number;
    tier?: { name: string; pct: number };
  } | null>(null);
  const [useCredit, setUseCredit] = useState(true);
  // โค้ดส่วนลด: quote ผูกกับรอบ + จำนวนคนตอนกดใช้โค้ด ถ้าเปลี่ยนต้องตรวจใหม่
  const [promoText, setPromoText] = useState('');
  const [promo, setPromo] = useState<{ key: string; quote: PromoQuote } | null>(null);
  const [promoErr, setPromoErr] = useState<string | null>(null);
  const [promoOpen, setPromoOpen] = useState(false);
  const [checking, setChecking] = useState(false);

  // โหลดที่นั่งคงเหลือล่าสุดทุกครั้งที่เปิดหน้าจอง
  useEffect(() => {
    refreshTours();
  }, [refreshTours]);

  const tourIdForAddons = tour?.id;
  useEffect(() => {
    if (!supabaseConfigured || !tourIdForAddons) return;
    let cancelled = false;
    listTourAddons(tourIdForAddons).then((list) => {
      if (!cancelled) setAddons({ tourId: tourIdForAddons, list });
    });
    return () => {
      cancelled = true;
    };
  }, [tourIdForAddons]);

  useEffect(() => {
    if (!supabaseConfigured || !userId) return;
    let cancelled = false;
    // ระดับสมาชิก (ให้เครดิตคืนที่ค้างก่อน) ถ้ายังไม่ได้รัน migration ระดับ ใช้ข้อมูลแนะนำเพื่อนแทน
    // แล้วแยกยอดเครดิตโปรโมชัน/บัตรของขวัญ (ถ้ายังไม่ได้รัน migration บัตร ถือว่าเป็นโปรโมชันทั้งหมด)
    getMyMembership().then(async (res) => {
      if (cancelled) return;
      const split = await getMyWallet();
      if (cancelled) return;
      if (res.data) {
        const m = res.data;
        setWallet({
          user: userId,
          balance: split.data ? split.data.promo : m.balance,
          gift: split.data ? split.data.gift : 0,
          capPct: m.cap_pct,
          tier: { name: m.tier.name, pct: m.tier.cashback_pct },
        });
        return;
      }
      const ref = await getMyReferral();
      if (!cancelled && ref.data)
        setWallet({ user: userId, balance: ref.data.balance, gift: 0, capPct: ref.data.cap_pct });
    });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  if (!tour) {
    return (
      <View style={styles.center}>
        <Text style={styles.muted}>ไม่พบทัวร์นี้</Text>
        <PrimaryButton title="กลับ" variant="ink" onPress={() => router.back()} />
      </View>
    );
  }

  // ที่นั่งคงเหลือ (undefined = ไม่ทราบ เช่น ยังไม่ได้เชื่อม Supabase)
  // คิวรอ: ที่ที่กันไว้ให้เรา นับเป็นที่ว่างของเรา
  const entryFor = (d: string) => waitlist.items.find((w) => w.tour_id === tour.id && w.departure === d);
  const offerFor = (d: string) => {
    const e = entryFor(d);
    return activeOffer(e, now) ? e : undefined;
  };
  const seatsFor = (d: string) => {
    const base = tour.seatsLeft?.[d];
    return base === undefined ? undefined : base + (offerFor(d)?.people ?? 0);
  };
  const departure =
    picked ??
    (wanted && tour.departures.includes(wanted) ? wanted : undefined) ??
    tour.departures.find((d) => offerFor(d)) ??
    tour.departures.find((d) => seatsFor(d) !== 0) ??
    tour.departures[0] ??
    '';
  const seats = seatsFor(departure);
  const isFull = seats === 0;
  const offer = offerFor(departure);
  const cap = Math.min(tour.maxPerBooking, seats ?? Infinity);

  // ดีลไฟไหม้ของรอบที่เลือก (เซิร์ฟเวอร์คิดราคาเองอีกครั้งตอนจอง ด้วยสูตรเดียวกัน)
  const pct = departure ? dealPct(tour, departure) : 0;
  const adultPrice = discounted(tour.price, pct);
  const childPrice = discounted(tour.childPrice, pct);
  const subtotal = adults * adultPrice + children * childPrice;
  const promoKey = `${departure}:${adults}:${children}`;
  const promoQuote = promo && promo.key === promoKey && pct === 0 ? promo.quote : null;
  const travellers = adults + children;
  const addonList = addons?.tourId === tour.id ? addons.list : [];
  const addonsSum = addonsTotal(addonList, pick, travellers);
  // ค่าทัวร์ (หลังดีล/โค้ด) + บริการเสริม (ไม่ร่วมส่วนลด)
  const tourTotal = promoQuote ? promoQuote.total : subtotal;
  const total = tourTotal + addonsSum;
  const myWallet = wallet && wallet.user === userId ? wallet : null;
  const creditSplit = myWallet
    ? splitCredit({ promo: myWallet.balance, gift: myWallet.gift, capPct: myWallet.capPct }, total)
    : { promo: 0, gift: 0 };
  const creditAvail = creditSplit.promo + creditSplit.gift;
  const credit = useCredit ? creditAvail : 0;
  const payNow = total - credit;
  const cashback = myWallet?.tier ? cashbackFor(payNow, myWallet.tier.pct) : 0;
  const fullTotal = adults * tour.price + children * tour.childPrice;
  const seatsError =
    seats === 0
      ? 'รอบนี้เต็มแล้ว กรุณาเลือกวันอื่น'
      : travellers > cap
        ? `รอบนี้เหลือ ${cap} ที่ กรุณาลดจำนวนผู้เดินทาง`
        : null;
  const phoneDigits = phone.replace(/\D/g, '');
  const nameError = name.trim().length < 2 ? 'กรุณากรอกชื่อ-นามสกุล' : null;
  const phoneError = phoneDigits.length < 9 || phoneDigits.length > 10 ? 'เบอร์โทรไม่ถูกต้อง' : null;
  // ผู้ใหญ่คนที่ 1 ว่าง = ใช้ชื่อผู้ติดต่อ
  const slots = travellerSlots(adults, children);
  const effectiveDrafts: Record<string, TravellerDraft> = { ...drafts };
  if (slots[0] && !(drafts[slots[0].key]?.name ?? '').trim())
    effectiveDrafts[slots[0].key] = { ...(drafts[slots[0].key] ?? EMPTY_DRAFT), name: name.trim() };
  const travellersInvalid =
    supabaseConfigured && slots.some((s) => draftError(s.kind, effectiveDrafts[s.key] ?? EMPTY_DRAFT) !== null);
  const canSubmit =
    !nameError && !phoneError && !seatsError && !travellersInvalid && departure !== '' && travellers > 0;
  const barBottom = Math.max(insets.bottom, 16);

  const applyPromo = async (code = promoText) => {
    setPromoErr(null);
    if (requiresLogin) {
      router.push('/login');
      return;
    }
    if (!code.trim()) return setPromoErr('กรุณากรอกโค้ด');
    setChecking(true);
    const res = await checkPromo({ tourId: tour.id, departure, code, adults, children });
    setChecking(false);
    if (res.data === null) {
      setPromo(null);
      setPromoErr(res.error);
      return;
    }
    setPromo({ key: promoKey, quote: res.data });
  };
  // เปลี่ยนรอบ/จำนวนคนหลังใช้โค้ด: ส่วนลดเดิมใช้ไม่ได้ ต้องกดตรวจใหม่
  const promoStale = !!promo && promo.key !== promoKey && pct === 0;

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
      promoCode: promoQuote?.code,
      addons: pickToPayload(addonList, pick, travellers),
      useCredit: credit > 0,
    });
    setSaving(false);
    if (result.error && promoQuote && /โค้ด/.test(result.error)) {
      // โค้ดใช้ไม่ได้แล้วตอนจองจริง (เช่น ครบจำนวน) ให้เอาออกแล้วแจ้ง
      setPromo(null);
      setPromoErr(result.error);
    }
    if (result.error || !result.data) {
      setSaveError(result.error ?? 'จองไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
      return;
    }
    if (supabaseConfigured) {
      // บันทึกรายชื่อผู้เดินทาง (ถ้าไม่สำเร็จ ลูกค้ากรอกใหม่ได้ในตั๋ว)
      await saveTravellers(result.data.id, draftsToPayload(slots, effectiveDrafts));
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
        <StepBar current={0} />

        {offer && (
          <View style={styles.offerBox}>
            <Text style={styles.offerTitle}>🎉 กันที่ไว้ให้คุณ {offer.people} ที่</Text>
            <Text style={styles.offerText}>
              รอบ {formatThaiDate(departure)} · จองภายใน{' '}
              {formatCountdown(new Date(offer.offer_expires_at!).getTime() - now)} ไม่อย่างนั้นที่นั่งจะส่งต่อให้คนถัดไปในคิว
            </Text>
          </View>
        )}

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
              const queued = full && !!entryFor(d);
              const off = dealPct(tour, d);
              return (
                <Pressable
                  key={d}
                  accessibilityRole="button"
                  accessibilityLabel={
                    formatThaiDate(d) +
                    (left === undefined
                      ? ''
                      : full
                        ? queued
                          ? ' เต็มแล้ว คุณอยู่ในคิวรอ'
                          : ' เต็มแล้ว แตะเพื่อเข้าคิวรอ'
                        : ` เหลือ ${left} ที่`)
                  }
                  accessibilityState={{ selected: active }}
                  onPress={() => setDeparture(d)}
                  style={[styles.dateCard, active && styles.dateCardActive, full && !active && styles.dateFull]}>
                  <Text style={[styles.dateSmall, active && { color: C.selectedMuted }]}>
                    {left === undefined ? parts.month : `${parts.month} · ${parts.weekday}`}
                  </Text>
                  <Text style={[styles.dateDay, active && { color: C.selectedFg }]}>{parts.day}</Text>
                  <View style={[styles.datePill, active && styles.datePillActive]}>
                    <Text style={[styles.datePillText, active && { color: C.tagOnSelectedFg }]}>
                      {left === undefined ? parts.weekday : full ? (queued ? 'ในคิว' : 'เต็ม') : `เหลือ ${left}`}
                    </Text>
                  </View>
                  {off > 0 && !full && <Text style={styles.dateDeal}>🔥 -{off}%</Text>}
                </Pressable>
              );
            })}
          </View>
        </Section>

        {isFull ? (
          <WaitlistCard
            key={departure}
            tourId={tour.id}
            departure={departure}
            maxPeople={tour.maxPerBooking}
            entry={entryFor(departure)}
            requiresLogin={requiresLogin}
            onChanged={() => {
              waitlist.reload();
              refreshTours();
            }}
          />
        ) : (
        <>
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

        {supabaseConfigured && (
          <Section title="ข้อมูลผู้เดินทาง">
            <Text style={styles.muted}>
              เอเจนซีใช้ทำประกันการเดินทางและเตรียมอาหาร แก้ไขได้ภายหลังในตั๋ว
            </Text>
            <TravellerForm
              slots={slots}
              drafts={drafts}
              onChange={(key, d) => setDrafts((prev) => ({ ...prev, [key]: d }))}
              showErrors={submitted}
              firstNameFallback={name}
            />
          </Section>
        )}

        {addonList.length > 0 && (
          <Section title="บริการเสริม">
            {addonList.map((a) => {
              const qty = pick[a.id] ? Math.min(pick[a.id], travellers) : 0;
              const on = qty > 0;
              return (
                <View key={a.id} style={[styles.addon, on && styles.addonOn]}>
                  <Pressable
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: on }}
                    accessibilityLabel={`${a.title} ${formatBaht(a.price)} ${ADDON_UNIT_LABEL[a.unit]}`}
                    onPress={() =>
                      setPick((prev) => {
                        const next = { ...prev };
                        if (on) delete next[a.id];
                        else next[a.id] = a.unit === 'booking' ? 1 : travellers;
                        return next;
                      })
                    }
                    style={styles.addonHead}>
                    <View style={[styles.check, on && styles.checkOn]}>
                      {on && <Icon name="check" size={14} color={C.onMarigold} strokeWidth={3} />}
                    </View>
                    <View style={styles.flex}>
                      <Text style={styles.addonTitle}>{a.title}</Text>
                      {a.description ? <Text style={styles.muted}>{a.description}</Text> : null}
                    </View>
                    <View style={styles.addonPrice}>
                      <Text style={styles.addonTitle}>+{formatBaht(on ? addonAmount(a, qty) : a.price)}</Text>
                      <Text style={styles.muted}>
                        {on && a.unit === 'person' ? `${qty} ท่าน` : ADDON_UNIT_LABEL[a.unit]}
                      </Text>
                    </View>
                  </Pressable>
                  {on && a.unit === 'person' && travellers > 1 && (
                    <Counter
                      label="กี่ท่าน"
                      sub={`${formatBaht(a.price)} / ท่าน`}
                      value={qty}
                      min={1}
                      max={travellers}
                      onChange={(v) => setPick((prev) => ({ ...prev, [a.id]: v }))}
                    />
                  )}
                </View>
              );
            })}
          </Section>
        )}

        {myWallet && (myWallet.balance > 0 || myWallet.gift > 0) && (
          <Section title="เครดิต">
            <Pressable
              accessibilityRole="switch"
              accessibilityState={{ checked: useCredit }}
              accessibilityLabel={`ใช้เครดิต ${formatBaht(creditAvail)}`}
              onPress={() => setUseCredit((v) => !v)}
              style={[styles.addon, useCredit && styles.addonOn]}>
              <View style={styles.addonHead}>
                <View style={[styles.check, useCredit && styles.checkOn]}>
                  {useCredit && <Icon name="check" size={14} color={C.onMarigold} strokeWidth={3} />}
                </View>
                <View style={styles.flex}>
                  <Text style={styles.addonTitle}>ใช้เครดิต {formatBaht(creditAvail)}</Text>
                  {myWallet.balance > 0 && (
                    <Text style={styles.muted}>
                      เครดิตโปรโมชัน {formatBaht(myWallet.balance)} · ใช้ได้ไม่เกิน {myWallet.capPct}% ของยอดการจอง
                    </Text>
                  )}
                  {myWallet.gift > 0 && (
                    <Text style={styles.muted}>
                      บัตรของขวัญ {formatBaht(myWallet.gift)} · ใช้ได้เต็มยอด
                      {creditSplit.gift > 0 ? ` (ใช้ ${formatBaht(creditSplit.gift)})` : ''}
                    </Text>
                  )}
                </View>
              </View>
            </Pressable>
          </Section>
        )}

        <Section title="โค้ดส่วนลด">
          {pct === 0 && !promoQuote && !promoOpen && !promoErr ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => setPromoOpen(true)}
              style={({ pressed }) => [styles.collapsed, pressed && styles.disabled]}>
              <Text style={[styles.addonTitle, styles.flex]}>มีโค้ดจากเอเจนซี? แตะเพื่อใส่โค้ด</Text>
              <Icon name="plus" size={18} color={C.text} strokeWidth={2.2} />
            </Pressable>
          ) : pct > 0 ? (
            <Text style={styles.muted}>รอบนี้มีดีลไฟไหม้แล้ว ใช้โค้ดส่วนลดร่วมไม่ได้</Text>
          ) : promoQuote ? (
            <View style={styles.promoApplied}>
              <View style={styles.flex}>
                <Text style={styles.promoCode}>✓ {promoQuote.code}</Text>
                <Text style={styles.muted}>
                  {promoLabel(promoQuote)} · ลด {formatBaht(promoQuote.discount)}
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="เอาโค้ดส่วนลดออก"
                onPress={() => {
                  setPromo(null);
                  setPromoText('');
                }}
                style={styles.promoRemove}>
                <Text style={styles.promoRemoveText}>เอาออก</Text>
              </Pressable>
            </View>
          ) : (
            <>
              <View style={styles.promoRow}>
                <View style={[styles.field, styles.flex, promoErr && styles.fieldError]}>
                  <TextInput
                    value={promoText}
                    onChangeText={(v) => setPromoText(v.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                    placeholder="เช่น SUMMER10"
                    placeholderTextColor={C.placeholder}
                    accessibilityLabel="โค้ดส่วนลด"
                    autoCapitalize="characters"
                    autoCorrect={false}
                    maxLength={20}
                    returnKeyType="done"
                    onSubmitEditing={() => applyPromo()}
                    style={styles.fieldInput}
                  />
                </View>
                <Pressable
                  accessibilityRole="button"
                  disabled={checking}
                  onPress={() => applyPromo(promoStale ? promo!.quote.code : promoText)}
                  style={[styles.promoBtn, checking && styles.disabled]}>
                  <Text style={styles.promoBtnText}>{checking ? 'กำลังตรวจ…' : 'ใช้โค้ด'}</Text>
                </Pressable>
              </View>
              {promoStale && (
                <Text style={styles.muted}>
                  เปลี่ยนวันหรือจำนวนคนแล้ว กด “ใช้โค้ด” อีกครั้งเพื่อคำนวณส่วนลด {promo!.quote.code} ใหม่
                </Text>
              )}
              {promoErr && <Text style={styles.error}>{promoErr}</Text>}
            </>
          )}
        </Section>
        </>
        )}
      </ScrollView>

      {!isFull && (
      <View style={[styles.panel, { paddingBottom: barBottom }]}>
        <View style={styles.panelRow}>
          <Text style={styles.panelLabel}>
            {travellers} ท่าน · {formatThaiDate(departure)}
          </Text>
          <Text style={styles.panelTotal}>{formatBaht(payNow)}</Text>
        </View>
        {credit > 0 && <Text style={styles.panelDeal}>ใช้เครดิต -{formatBaht(credit)} (ยอดเต็ม {formatBaht(total)})</Text>}
        {cashback > 0 && myWallet?.tier && (
          <Text style={styles.panelDeal}>
            สมาชิก{myWallet.tier.name} ได้เครดิตคืน ~{formatBaht(cashback)} หลังเดินทาง
          </Text>
        )}
        {addonsSum > 0 && (
          <Text style={styles.panelDeal}>รวมบริการเสริม {formatBaht(addonsSum)}</Text>
        )}
        {promoQuote && (
          <Text style={styles.panelDeal}>
            โค้ด {promoQuote.code} · ประหยัด {formatBaht(promoQuote.discount)}
          </Text>
        )}
        {pct > 0 && (
          <Text style={styles.panelDeal}>
            ดีลไฟไหม้ -{pct}% · ประหยัด {formatBaht(fullTotal - tourTotal)}
          </Text>
        )}
        {saveError && <Text style={styles.panelError}>{saveError}</Text>}
        {!saveError && submitted && travellersInvalid && (
          <Text style={styles.panelError}>กรอกข้อมูลผู้เดินทางให้ครบ</Text>
        )}
        <PrimaryButton
          title={saving ? 'กำลังจอง…' : requiresLogin ? 'เข้าสู่ระบบเพื่อจอง' : 'ไปชำระเงิน'}
          variant="primary"
          arrow
          height={56}
          disabled={saving}
          onPress={handleConfirm}
        />
      </View>
      )}
    </KeyboardAvoidingView>
  );
}

function WaitlistCard(props: {
  tourId: string;
  departure: string;
  maxPeople: number;
  entry: WaitlistEntry | undefined;
  requiresLogin: boolean;
  onChanged: () => void;
}) {
  const styles = useStyles();
  const { entry } = props;
  const [people, setPeople] = useState(entry?.people ?? 2);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const count = Math.min(Math.max(people, 1), props.maxPeople);
  const waiting = entry?.status === 'waiting';
  const unchanged = waiting && entry.people === count;

  const join = async () => {
    if (props.requiresLogin) {
      router.push('/login');
      return;
    }
    setBusy(true);
    setMsg(null);
    const res = await joinWaitlist(props.tourId, props.departure, count);
    setBusy(false);
    if (res.error) return setMsg({ ok: false, text: res.error });
    setMsg({ ok: true, text: waiting ? 'แก้จำนวนคนแล้ว' : 'เข้าคิวแล้ว มีที่ว่างเมื่อไหร่เราแจ้งทันที' });
    props.onChanged();
  };

  const leave = async () => {
    if (!entry) return;
    setBusy(true);
    setMsg(null);
    const res = await leaveWaitlist(entry.id);
    setBusy(false);
    if (res.error) return setMsg({ ok: false, text: res.error });
    setMsg({ ok: true, text: 'ออกจากคิวแล้ว' });
    props.onChanged();
  };

  return (
    <Section title="รอบนี้เต็มแล้ว">
      <View style={styles.waitBox}>
        <Text style={styles.waitTitle}>🔔 เข้าคิวรอที่นั่ง</Text>
        <Text style={styles.muted}>
          ถ้ามีคนยกเลิก เราจะกันที่ไว้ให้คนแรกในคิว {OFFER_MINUTES} นาที แล้วแจ้งเตือนทันทีทางแอปและอีเมล
          ยังไม่ต้องจ่ายเงินตอนนี้
        </Text>
        {waiting && (
          <Text style={styles.waitPos}>
            คุณอยู่คิวที่ {entry.queue_position ?? '-'} · รอ {entry.people} ท่าน
          </Text>
        )}
        {entry?.status === 'offered' && (
          <Text style={styles.muted}>ที่ที่กันไว้ให้หมดเวลาแล้ว กดเข้าคิวใหม่ได้</Text>
        )}
        <View style={styles.counters}>
          <Counter
            label="จำนวนผู้เดินทาง"
            sub="ผู้ใหญ่และเด็กรวมกัน"
            value={count}
            min={1}
            max={props.maxPeople}
            onChange={setPeople}
          />
        </View>
        {msg && <Text style={msg.ok ? styles.waitOk : styles.error}>{msg.text}</Text>}
        <PrimaryButton
          variant="marigold"
          title={
            busy
              ? 'กำลังบันทึก…'
              : props.requiresLogin
                ? 'เข้าสู่ระบบเพื่อเข้าคิว'
                : waiting
                  ? unchanged
                    ? 'อยู่ในคิวแล้ว'
                    : `แก้เป็น ${count} ท่าน`
                  : 'แจ้งเมื่อมีที่ว่าง'
          }
          height={52}
          disabled={busy || unchanged}
          onPress={join}
        />
        {waiting && (
          <Pressable accessibilityRole="button" disabled={busy} onPress={leave} style={styles.leaveBtn}>
            <Text style={styles.leaveText}>ออกจากคิว</Text>
          </Pressable>
        )}
      </View>
    </Section>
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
  addon: {
    gap: 10,
    padding: 14,
    borderRadius: 22,
    backgroundColor: C.surface,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  addonOn: {
    borderColor: C.marigold,
  },
  addonHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  check: {
    width: 26,
    height: 26,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: C.track,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkOn: {
    backgroundColor: C.marigold,
    borderColor: C.marigold,
  },
  addonTitle: {
    fontFamily: Font.semi,
    fontSize: 15,
    color: C.text,
  },
  addonPrice: {
    alignItems: 'flex-end',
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
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: C.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: C.track,
    paddingTop: 12,
    paddingHorizontal: 20,
    gap: 10,
  },
  collapsed: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    borderRadius: 16,
    backgroundColor: C.surface,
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
    color: C.danger,
    paddingHorizontal: 12,
  },
  panelLabel: {
    fontFamily: Font.regular,
    fontSize: 13,
    color: C.muted,
  },
  dateDeal: {
    fontFamily: Font.bold,
    fontSize: 11,
    color: C.danger,
  },
  panelDeal: {
    fontFamily: Font.semi,
    fontSize: 13,
    color: C.successFg,
    marginTop: -4,
    paddingHorizontal: 12,
  },
  promoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  promoBtn: {
    height: 56,
    paddingHorizontal: 18,
    borderRadius: 20,
    backgroundColor: C.accentBtnBg,
    justifyContent: 'center',
  },
  promoBtnText: {
    fontFamily: Font.semi,
    fontSize: 14,
    color: C.accentBtnFg,
  },
  promoApplied: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 20,
    backgroundColor: C.surface,
    paddingVertical: 12,
    paddingHorizontal: 18,
  },
  promoCode: {
    fontFamily: Font.bold,
    fontSize: 15,
    color: C.text,
  },
  promoRemove: {
    height: 40,
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  promoRemoveText: {
    fontFamily: Font.semi,
    fontSize: 13,
    color: C.text,
    textDecorationLine: 'underline',
  },
  offerBox: {
    borderRadius: 24,
    backgroundColor: C.marigold,
    padding: 16,
    gap: 4,
  },
  offerTitle: {
    fontFamily: Font.bold,
    fontSize: 16,
    color: C.onMarigold,
  },
  offerText: {
    fontFamily: Font.regular,
    fontSize: 13,
    lineHeight: 20,
    color: C.onMarigold,
  },
  waitBox: {
    borderRadius: 24,
    backgroundColor: C.surface,
    padding: 16,
    gap: 12,
  },
  waitTitle: {
    fontFamily: Font.bold,
    fontSize: 16,
    color: C.text,
  },
  waitPos: {
    fontFamily: Font.semi,
    fontSize: 14,
    color: C.text,
  },
  waitOk: {
    fontFamily: Font.medium,
    fontSize: 13,
    color: C.text,
  },
  leaveBtn: {
    height: 40,
    alignSelf: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  leaveText: {
    fontFamily: Font.semi,
    fontSize: 14,
    color: C.text,
    textDecorationLine: 'underline',
  },
  panelTotal: {
    fontFamily: Font.display,
    fontSize: 24,
    lineHeight: 32,
    color: C.text,
  },
}));
