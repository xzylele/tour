import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, StyleSheet, Text } from 'react-native';

import { AdminScreen, Banner } from '@/components/admin-ui';
import { PrimaryButton } from '@/components/primary-button';
import { TravellerForm } from '@/components/traveller-form';
import { HOME } from '@/constants/routes';
import { Font } from '@/constants/theme';
import { formatThaiDate, todayIso } from '@/lib/format';
import {
  draftError,
  draftsToPayload,
  EMPTY_DRAFT,
  listTravellers,
  saveTravellers,
  travellerSlots,
  travellersToDrafts,
  type TravellerDraft,
} from '@/lib/travellers';
import { useBookings } from '@/store/bookings';
import { useTours } from '@/store/tours';
import { makeStyles } from '@/theme/theme-provider';

// แก้ข้อมูลผู้เดินทางของการจอง (id = booking id) แก้ได้ถึงวันเดินทางก่อนเช็กอิน
export default function EditTravellersScreen() {
  const styles = useStyles();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { bookings } = useBookings();
  const { getTour } = useTours();
  const booking = bookings.find((b) => b.id === id);
  const tour = getTour(booking?.tourId);
  const [drafts, setDrafts] = useState<Record<string, TravellerDraft> | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const bookingId = booking?.id;
  useEffect(() => {
    if (!bookingId) return;
    let cancelled = false;
    listTravellers([bookingId]).then((res) => {
      if (cancelled) return;
      if (res.data === null) {
        setLoadError(res.error);
        setDrafts({});
      } else setDrafts(travellersToDrafts(res.data));
    });
    return () => {
      cancelled = true;
    };
  }, [bookingId]);

  if (!booking) {
    return (
      <AdminScreen title="ข้อมูลผู้เดินทาง" backTo={HOME}>
        <Text style={styles.muted}>ไม่พบการจองนี้</Text>
      </AdminScreen>
    );
  }

  const locked = booking.status === 'ยกเลิก' || booking.departure < todayIso() || !!booking.checkedInAt;
  const slots = travellerSlots(booking.adults, booking.children);
  const current = drafts ?? {};
  const effective: Record<string, TravellerDraft> = { ...current };
  if (slots[0] && !(current[slots[0].key]?.name ?? '').trim())
    effective[slots[0].key] = { ...(current[slots[0].key] ?? EMPTY_DRAFT), name: booking.contactName };
  const invalid = slots.some((s) => draftError(s.kind, effective[s.key] ?? EMPTY_DRAFT) !== null);

  const save = async () => {
    setSubmitted(true);
    setMsg(null);
    if (invalid || saving) return;
    setSaving(true);
    const res = await saveTravellers(booking.id, draftsToPayload(slots, effective));
    setSaving(false);
    if (res.data === null) return setMsg({ ok: false, text: res.error });
    setMsg({ ok: true, text: 'บันทึกแล้ว เอเจนซีเห็นรายชื่อนี้ทันที' });
    if (router.canGoBack()) router.back();
  };

  return (
    <KeyboardAvoidingView behavior="padding" style={styles.flex}>
      <AdminScreen
        title="ข้อมูลผู้เดินทาง"
        subtitle={`${tour?.title ?? booking.code} · ${formatThaiDate(booking.departure)}`}
        backTo={{ pathname: '/ticket/[id]', params: { id: booking.id } }}
        footer={
          locked ? undefined : (
            <PrimaryButton
              title={saving ? 'กำลังบันทึก…' : 'บันทึก'}
              height={56}
              disabled={saving || drafts === null}
              onPress={save}
            />
          )
        }>
        {loadError && <Banner kind="error">{loadError}</Banner>}
        {locked ? (
          <Banner kind="warn">แก้ข้อมูลผู้เดินทางได้ถึงวันเดินทางก่อนเช็กอินเท่านั้น</Banner>
        ) : (
          <Text style={styles.muted}>
            ชื่อตามบัตรประชาชนหรือพาสปอร์ต เอเจนซีใช้ทำประกันการเดินทาง ช่องอาหารใส่ได้ เช่น มังสวิรัติ ฮาลาล แพ้อาหารทะเล
          </Text>
        )}
        {drafts === null ? (
          <Text style={styles.muted}>กำลังโหลด…</Text>
        ) : (
          <TravellerForm
            slots={slots}
            drafts={drafts}
            onChange={(key, d) => setDrafts((prev) => ({ ...(prev ?? {}), [key]: d }))}
            showErrors={submitted}
            firstNameFallback={booking.contactName}
          />
        )}
        {msg && <Banner kind={msg.ok ? 'ok' : 'error'}>{msg.text}</Banner>}
        {submitted && invalid && <Banner kind="error">กรอกข้อมูลผู้เดินทางให้ครบ</Banner>}
      </AdminScreen>
    </KeyboardAvoidingView>
  );
}

const useStyles = makeStyles((C) =>
  StyleSheet.create({
    flex: { flex: 1, backgroundColor: C.bg },
    muted: { fontFamily: Font.regular, fontSize: 14, lineHeight: 22, color: C.muted },
  }),
);
