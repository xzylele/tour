import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, Pressable, Share, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { AdminScreen, Banner } from '@/components/admin-ui';
import { Icon, type IconName } from '@/components/icon';
import { OfflineBanner } from '@/components/offline-banner';
import { PrimaryButton } from '@/components/primary-button';
import { QrCode } from '@/components/qr-code';
import { Font } from '@/constants/theme';
import { formatBaht, formatDuration, formatThaiDate, todayIso } from '@/lib/format';
import { daysUntil, policyLines, POLICY_LABEL, refundPct, type CancelPolicy } from '@/lib/refunds';
import { getPublicAgency } from '@/lib/reviews-api';
import { supabaseConfigured } from '@/lib/supabase';
import { calendarUrl, loadDepartureInfo, getWeather, type DepartureInfo, type Weather } from '@/lib/ticket-info';
import { useBookingAddons } from '@/hooks/use-booking-addons';
import { useTravellers } from '@/hooks/use-travellers';
import { addonLine } from '@/lib/addons';
import { useBookings } from '@/store/bookings';
import { useTours } from '@/store/tours';
import { makeStyles, useColors } from '@/theme/theme-provider';

const addDays = (iso: string, n: number) => new Date(Date.parse(iso) + n * 86_400_000).toISOString().slice(0, 10);
const timeOf = (ms: number) => new Date(ms).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' });

// ตั๋วเดินทาง: QR อยู่ในจอแรกเสมอ ให้ไกด์สแกนเช็กอินที่จุดนัดพบ (id = booking id)
// รายละเอียดการจอง (ผู้จอง ยอดเงิน นโยบายยกเลิก) พับเก็บไว้ด้านล่าง
export default function TicketScreen() {
  const styles = useStyles();
  const C = useColors();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { bookings, reload, getTicketTour, getSavedInfo, saveInfo } = useBookings();
  const { getTour } = useTours();
  const { width } = useWindowDimensions();
  const [open, setOpen] = useState(false);
  const [policy, setPolicy] = useState<CancelPolicy | null>(null);
  const [liveInfo, setLiveInfo] = useState<DepartureInfo | null>(null);
  const [weather, setWeather] = useState<Weather | null>(null);

  const booking = bookings.find((b) => b.id === id);
  const tour = getTicketTour(booking?.tourId);
  const info = liveInfo ?? getSavedInfo(booking?.id);
  const agencyId = tour?.agency?.id;
  const today = todayIso();
  const waiting = booking?.status === 'ชำระแล้ว' && !booking.checkedInAt && booking.departure === today;

  // วันเดินทาง: เช็กสถานะเช็กอินทุก 10 วินาที ลูกค้าจะเห็นทันทีเมื่อไกด์สแกนแล้ว
  useEffect(() => {
    reload();
    if (!waiting) return;
    const t = setInterval(reload, 10_000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waiting]);

  useEffect(() => {
    if (!agencyId) return;
    let cancelled = false;
    getPublicAgency(agencyId).then((a) => {
      if (!cancelled && a) setPolicy(a.cancel_policy);
    });
    return () => {
      cancelled = true;
    };
  }, [agencyId]);

  // จุดนัดพบ + ไกด์ของรอบนี้ (ไกด์เห็นเมื่อชำระแล้ว)
  const tourId = booking?.tourId;
  const departure = booking?.departure;
  const status = booking?.status;
  useEffect(() => {
    if (!tourId || !departure) return;
    let cancelled = false;
    loadDepartureInfo(tourId, departure).then((i) => {
      if (cancelled || !i) return;
      setLiveInfo(i);
      if (id) saveInfo(id, i);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tourId, departure, status]);

  // อากาศ: เฉพาะช่วง 7 วันก่อนเดินทางถึงวันเดินทาง (พยากรณ์ไกลกว่านี้ไม่แม่น)
  const lat = tour?.coords?.lat;
  const lng = tour?.coords?.lng;
  const daysLeft = departure ? daysUntil(departure, today) : -1;
  const wantWeather = lat !== undefined && lng !== undefined && !!departure && status !== 'ยกเลิก' && daysLeft >= 0 && daysLeft <= 7;
  useEffect(() => {
    if (!wantWeather || lat === undefined || lng === undefined || !departure) return;
    let cancelled = false;
    getWeather(lat, lng, departure).then((w) => {
      if (!cancelled) setWeather(w);
    });
    return () => {
      cancelled = true;
    };
  }, [wantWeather, lat, lng, departure]);

  // ข้อมูลผู้เดินทาง: โหลดใหม่ทุกครั้งที่กลับมาหน้านี้ (เช่น หลังแก้ไข)
  const travellerList = useTravellers(booking?.id);
  const bookingAddons = useBookingAddons(booking?.id);

  if (!booking || !tour) {
    return (
      <AdminScreen title="ตั๋วเดินทาง" backTo="/trips">
        <Banner kind="error">ไม่พบการจองนี้</Banner>
        <PrimaryButton title="กลับไปทริปของฉัน" variant="ink" onPress={() => router.navigate('/trips')} />
      </AdminScreen>
    );
  }

  const paid = booking.status === 'ชำระแล้ว';
  const cancelled = booking.status === 'ยกเลิก';
  const days = daysUntil(booking.departure, today);
  const people = [`ผู้ใหญ่ ${booking.adults}`, booking.children > 0 ? `เด็ก ${booking.children}` : null]
    .filter(Boolean)
    .join(' · ');
  const qrSize = Math.min(200, width - 140);
  const canCancel = !cancelled && !booking.checkedInAt && days >= 0;

  // ป้ายมุมขวาของหัวตั๋ว
  const chip: { big: string; small: string; bg: string; fg: string } = cancelled
    ? { big: 'ยกเลิก', small: 'ใช้ไม่ได้', bg: C.track, fg: C.text }
    : !paid
      ? { big: 'รอชำระ', small: 'ยังไม่มีตั๋ว', bg: C.warningBg, fg: C.warningFg }
      : booking.checkedInAt
        ? { big: 'เช็กอิน', small: `${timeOf(booking.checkedInAt)} น.`, bg: C.successBg, fg: C.successFg }
        : days === 0
          ? { big: 'วันนี้', small: 'เดินทาง', bg: C.warningBg, fg: C.warningFg }
          : days > 0
            ? { big: `${days} วัน`, small: 'ก่อนเดินทาง', bg: C.marigold, fg: C.onMarigold }
            : { big: 'จบทริป', small: 'แล้ว', bg: C.track, fg: C.text };

  const note = booking.checkedInAt
    ? `เช็กอินแล้ว เวลา ${timeOf(booking.checkedInAt)} น. ขอให้สนุกกับทริป`
    : days === 0
      ? 'เพิ่มความสว่างหน้าจอ แล้วยื่น QR ให้ไกด์สแกน'
      : 'แสดง QR นี้กับไกด์ที่จุดนัดพบ ถ้าสแกนไม่ได้ ให้แจ้งเลขที่จอง';

  const share = () =>
    Share.share({
      message: `ตั๋ว TourDee ${booking.code}\n${tour.title}\nเดินทาง ${formatThaiDate(booking.departure)} · ${people}`,
    }).catch(() => {});

  const meetTime = info?.meetTime ?? null;
  const meetPoint = info?.meetPoint ?? null;
  // นำทาง: ไปจุดนัดพบถ้าเอเจนซีกรอกไว้ ไม่งั้นไปพิกัดทัวร์
  const mapQuery = meetPoint
    ? encodeURIComponent(`${meetPoint} ${tour.location}`)
    : tour.coords
      ? `${tour.coords.lat},${tour.coords.lng}`
      : null;
  const addToCalendar = () =>
    Linking.openURL(
      calendarUrl({
        title: `${tour.title} (TourDee)`,
        departure: booking.departure,
        days: tour.days,
        meetTime,
        location: meetPoint ?? tour.location,
        details: `เลขที่จอง ${booking.code} · ${people}${tour.agency ? ` · ${tour.agency.name}` : ''}`,
      }),
    ).catch(() => {});

  const actions: { icon: IconName; label: string; onPress: () => void }[] = [
    ...(mapQuery
      ? [
          {
            icon: 'pin' as const,
            label: 'นำทาง',
            onPress: () => Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${mapQuery}`).catch(() => {}),
          },
        ]
      : []),
    ...(!cancelled && days >= 0 ? [{ icon: 'calendar' as const, label: 'ลงปฏิทิน', onPress: addToCalendar }] : []),
    // ทัวร์ที่มีแต่ในตั๋ว (ออฟไลน์ / เลิกเผยแพร่) เปิดหน้าทัวร์ไม่ได้
    ...(getTour(tour.id)
      ? [
          {
            icon: 'compass' as const,
            label: 'โปรแกรมทัวร์',
            onPress: () => router.push({ pathname: '/tour/[id]', params: { id: tour.id } }),
          },
        ]
      : []),
    ...(tour.agency && supabaseConfigured
      ? [
          {
            icon: 'chat' as const,
            label: 'ถามเอเจนซี',
            onPress: () =>
              router.push({ pathname: '/chat/[id]', params: { id: 'new', agency: tour.agency!.id, tour: tour.id } }),
          },
        ]
      : []),
    { icon: 'arrowUpRight', label: 'แชร์ตั๋ว', onPress: share },
  ];

  const returnFact =
    tour.days > 1
      ? { label: 'กลับวันที่', value: formatThaiDate(addDays(booking.departure, tour.days - 1)) }
      : { label: 'ระยะเวลา', value: 'ไปเช้า-เย็นกลับ' };
  const facts = [
    { label: 'วันเดินทาง', value: formatThaiDate(booking.departure) },
    meetTime ? { label: 'เวลานัดพบ', value: `${meetTime} น.` } : returnFact,
    { label: 'ผู้เดินทาง', value: people },
    meetTime ? returnFact : { label: 'ที่เที่ยว', value: tour.place || tour.location },
  ];

  const canEditTravellers = supabaseConfigured && !cancelled && !booking.checkedInAt && days >= 0;
  const missingTravellers =
    canEditTravellers && travellerList !== null && travellerList.length < booking.adults + booking.children;
  const editTravellers = () => router.push({ pathname: '/travellers/[id]', params: { id: booking.id } });
  const showTripCard = paid && !cancelled && !booking.checkedInAt && days >= 0 && (!!weather || !!info?.guideName);

  // ยอดก่อนส่วนลด: โค้ดส่วนลดหักจากยอดหลังดีลไฟไหม้
  const promo = booking.promoDiscount ?? 0;
  const beforePromo = booking.total + promo;
  const original = booking.originalTotal && booking.originalTotal > beforePromo ? booking.originalTotal : null;
  const refundNow = policy && canCancel ? refundPct(policy, days) : null;

  return (
    <AdminScreen title="ตั๋วเดินทาง" backTo="/trips">
      <OfflineBanner note="ยื่น QR นี้หรือบอกเลขที่จองกับไกด์ได้ตามปกติ" />
      {!paid && (
        <Banner kind="error">
          {cancelled
            ? `การจองนี้ถูกยกเลิกแล้ว ตั๋วใช้ไม่ได้${
                booking.refundAmount ? ` · คืนเงิน ${formatBaht(booking.refundAmount)} แล้ว` : ''
              }`
            : 'ชำระเงินก่อนจึงจะได้รับตั๋ว'}
        </Banner>
      )}

      {/* ตั๋ว: หัวสีเข้ม + QR + รอยฉีก + ข้อมูลหลัก */}
      <View style={styles.ticket}>
        <View style={styles.inkHead}>
          <View style={styles.inkTop}>
            <Text style={styles.inkSmall}>TOURDEE · ตั๋วทัวร์</Text>
            <View style={[styles.chip, { backgroundColor: chip.bg }]}>
              <Text style={[styles.chipBig, { color: chip.fg }]}>{chip.big}</Text>
              <Text style={[styles.chipSmall, { color: chip.fg }]}>{chip.small}</Text>
            </View>
          </View>
          <View style={styles.route} accessible accessibilityLabel={`จากกรุงเทพฯ ไป${tour.airport.city}`}>
            <View>
              <Text style={styles.routeCode}>BKK</Text>
              <Text style={styles.inkSmall}>กรุงเทพฯ</Text>
            </View>
            <View style={styles.routeLine}>
              <View style={styles.routeDash} />
              <Icon name="plane" size={18} color={C.mutedOnInk} />
              <View style={styles.routeDash} />
            </View>
            <View style={styles.alignEnd}>
              <Text style={styles.routeCode}>{tour.airport.code}</Text>
              <Text style={styles.inkSmall}>{tour.airport.city}</Text>
            </View>
          </View>
          <Text style={styles.inkTitle} numberOfLines={2}>
            {tour.title}
          </Text>
          <Text style={styles.inkSmall} numberOfLines={1}>
            {[tour.agency?.name, formatDuration(tour.days, tour.nights)].filter(Boolean).join(' · ')}
          </Text>
        </View>
        <View style={styles.qrArea}>
          {paid && booking.ticketToken ? (
            <View>
              <View style={[styles.qrFrame, booking.checkedInAt ? styles.used : undefined]}>
                <QrCode value={`TOURDEE:${booking.ticketToken}`} size={qrSize} />
              </View>
              {booking.checkedInAt ? (
                <View style={styles.stampWrap} pointerEvents="none">
                  <Text style={styles.stamp}>ใช้แล้ว</Text>
                </View>
              ) : null}
            </View>
          ) : (
            <View style={[styles.qrPlaceholder, { width: qrSize, height: qrSize }]}>
              <Text style={styles.muted}>{paid ? 'ตั๋ว QR ยังไม่พร้อม แจ้งเลขที่จองกับไกด์แทนได้' : 'ยังไม่มี QR'}</Text>
            </View>
          )}
          <Text style={styles.code} selectable>
            {booking.code}
          </Text>
          {paid && (
            <View style={[styles.note, booking.checkedInAt ? styles.noteOk : days === 0 && styles.noteToday]}>
              {booking.checkedInAt ? <Icon name="check" size={14} color={C.successFg} strokeWidth={2.6} /> : null}
              <Text
                style={[
                  styles.noteText,
                  booking.checkedInAt ? styles.noteTextOk : days === 0 && styles.noteTextToday,
                ]}>
                {note}
              </Text>
            </View>
          )}
        </View>

        <View style={styles.perf}>
          <View style={[styles.notch, styles.notchLeft]} />
          <View style={styles.dashed} />
          <View style={[styles.notch, styles.notchRight]} />
        </View>

        <View style={styles.facts}>
          {facts.map((f) => (
            <Fact key={f.label} label={f.label} value={f.value} />
          ))}
          {meetPoint ? <Fact label="จุดนัดพบ" value={meetPoint} wide /> : null}
        </View>
      </View>

      {paid && booking.checkedInAt ? (
        <PrimaryButton title="ได้แสตมป์แล้ว ดูพาสปอร์ต" variant="primary" arrow onPress={() => router.push('/passport')} />
      ) : null}

      {/* ปุ่มลัด */}
      <View style={styles.actions}>
        {actions.map((a) => (
          <Pressable
            key={a.label}
            accessibilityRole="button"
            onPress={a.onPress}
            style={({ pressed }) => [styles.action, pressed && styles.pressed]}>
            <Icon name={a.icon} size={20} color={C.text} />
            <Text style={styles.actionText}>{a.label}</Text>
          </Pressable>
        ))}
      </View>

      {/* ใกล้วันเดินทาง: อากาศ + ไกด์ */}
      {showTripCard && (
        <View style={styles.trip}>
          {weather && (
            <View style={styles.tripRow}>
              <Icon name="sun" size={20} color={C.text} />
              <Text style={styles.tripText}>
                อากาศวันเดินทาง {weather.min}-{weather.max}°C · {weather.label}
                {weather.rain !== null && weather.rain >= 30 ? ` · โอกาสฝน ${weather.rain}%` : ''}
              </Text>
            </View>
          )}
          {info?.guideName && (
            <View style={styles.tripRow}>
              <Icon name="user" size={20} color={C.text} />
              <Text style={styles.tripText}>ไกด์ประจำทริป: {info.guideName}</Text>
              {info.guidePhone && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`โทรหาไกด์ ${info.guideName}`}
                  onPress={() => Linking.openURL(`tel:${info.guidePhone}`).catch(() => {})}
                  style={({ pressed }) => [styles.callBtn, pressed && styles.pressed]}>
                  <Icon name="phone" size={16} color={C.onMarigold} />
                  <Text style={styles.callText}>โทร</Text>
                </Pressable>
              )}
            </View>
          )}
        </View>
      )}

      {/* ยังไม่ได้กรอกชื่อผู้เดินทาง */}
      {missingTravellers && (
        <View style={[styles.trip, styles.travPrompt]}>
          <View style={styles.tripRow}>
            <Icon name="user" size={20} color={C.warningFg} />
            <Text style={[styles.tripText, { color: C.warningFg }]}>
              กรอกชื่อผู้เดินทาง {booking.adults + booking.children} ท่าน ให้เอเจนซีใช้ทำประกันการเดินทาง
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="กรอกข้อมูลผู้เดินทาง"
              onPress={editTravellers}
              style={({ pressed }) => [styles.callBtn, pressed && styles.pressed]}>
              <Text style={styles.callText}>กรอก</Text>
            </Pressable>
          </View>
        </View>
      )}

      {/* รายละเอียดการจอง (พับเก็บ) */}
      <View style={styles.details}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          onPress={() => setOpen((v) => !v)}
          style={styles.detailsHead}>
          <Text style={styles.detailsTitle}>รายละเอียดการจอง</Text>
          <View style={styles.detailsRight}>
            <Text style={styles.sub}>{formatBaht(booking.total)}</Text>
            <View style={{ transform: [{ rotate: open ? '-90deg' : '90deg' }] }}>
              <Icon name="arrowRight" size={16} color={C.muted} />
            </View>
          </View>
        </Pressable>

        {open && (
          <View style={styles.detailsBody}>
            <View style={styles.rule} />
            <Text style={styles.section}>ผู้จอง</Text>
            <Row label="ชื่อ" value={booking.contactName} />
            <Row label="เบอร์โทร" value={booking.contactPhone} />

            {travellerList && travellerList.length > 0 ? (
              <>
                <View style={styles.rule} />
                <View style={styles.sectionRow}>
                  <Text style={styles.section}>ผู้เดินทาง</Text>
                  {canEditTravellers && (
                    <Pressable accessibilityRole="button" onPress={editTravellers} hitSlop={10}>
                      <Text style={styles.link}>แก้ไข</Text>
                    </Pressable>
                  )}
                </View>
                {travellerList.map((tr) => (
                  <Row
                    key={tr.seq}
                    label={`${tr.seq}. ${tr.full_name}`}
                    value={[tr.kind === 'child' ? `เด็ก ${tr.age ?? '-'} ปี` : tr.age !== null ? `${tr.age} ปี` : 'ผู้ใหญ่', tr.dietary]
                      .filter(Boolean)
                      .join(' · ')}
                  />
                ))}
              </>
            ) : null}

            <View style={styles.rule} />
            <Text style={styles.section}>การชำระเงิน · {booking.status}</Text>
            {booking.adultPrice !== undefined ? (
              <>
                <Row
                  label={`ผู้ใหญ่ ${booking.adults} × ${formatBaht(booking.adultPrice)}`}
                  value={formatBaht(booking.adults * booking.adultPrice)}
                />
                {booking.children > 0 && booking.childPrice !== undefined ? (
                  <Row
                    label={`เด็ก ${booking.children} × ${formatBaht(booking.childPrice)}`}
                    value={formatBaht(booking.children * booking.childPrice)}
                  />
                ) : null}
                {booking.discountPct && original ? (
                  <Row label={`รวมดีลไฟไหม้ -${booking.discountPct}% แล้ว`} value={`ประหยัด ${formatBaht(original - beforePromo)}`} accent />
                ) : null}
              </>
            ) : (
              <>
                <Row label="ผู้เดินทาง" value={people} />
                {original ? <Row label="ราคาปกติ" value={formatBaht(original)} /> : null}
                {booking.discountPct ? (
                  <Row
                    label={`ดีลไฟไหม้ -${booking.discountPct}%`}
                    value={`-${formatBaht((original ?? beforePromo) - beforePromo)}`}
                    accent
                  />
                ) : null}
              </>
            )}
            {bookingAddons.map((a) => (
              <Row key={a.title} label={addonLine(a)} value={formatBaht(a.amount)} />
            ))}
            {promo > 0 ? (
              <Row label={`โค้ด ${booking.promoCode ?? ''}`.trim()} value={`-${formatBaht(promo)}`} accent />
            ) : null}
            <View style={styles.totalRow}>
              <Text style={styles.label}>ยอดสุทธิ</Text>
              <Text style={styles.total}>{formatBaht(booking.total)}</Text>
            </View>
            {booking.creditUsed ? (
              <>
                <Row label="จ่ายด้วยเครดิต" value={`-${formatBaht(booking.creditUsed)}`} accent />
                <Row label="จ่ายเงินจริง" value={formatBaht(booking.total - booking.creditUsed)} />
              </>
            ) : null}
            {booking.refundAmount ? <Row label="คืนเงินแล้ว" value={formatBaht(booking.refundAmount)} /> : null}

            {policy && (
              <>
                <View style={styles.rule} />
                <Text style={styles.section}>นโยบายยกเลิก · {POLICY_LABEL[policy]}</Text>
                {policyLines(policy).map((l) => (
                  <Text key={l} style={styles.policy}>
                    {l}
                  </Text>
                ))}
                {refundNow !== null && (
                  <Text style={styles.refundNow}>
                    ถ้ายกเลิกวันนี้ ได้คืน {refundNow}%{refundNow > 0 ? ` (ประมาณ ${formatBaht(Math.round((booking.total * refundNow) / 100))})` : ''}
                  </Text>
                )}
              </>
            )}

            {canCancel && (
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push({ pathname: '/cancel/[id]', params: { id: booking.id } })}
                style={({ pressed }) => [styles.cancelBtn, pressed && styles.pressed]}>
                <Text style={styles.cancelText}>ยกเลิกการจอง</Text>
              </Pressable>
            )}
          </View>
        )}
      </View>

      <PrimaryButton title="ไปที่ทริปของฉัน" variant="muted" onPress={() => router.navigate('/trips')} />
    </AdminScreen>
  );
}

function Fact({ label, value, wide }: { label: string; value: string; wide?: boolean }) {
  const styles = useStyles();
  return (
    <View style={[styles.fact, wide && styles.factWide]}>
      <Text style={styles.factLabel}>{label}</Text>
      <Text style={styles.factValue}>{value}</Text>
    </View>
  );
}

function Row({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  const styles = useStyles();
  return (
    <View style={styles.row}>
      <Text style={styles.label}>{label}</Text>
      <Text style={[styles.value, accent && styles.valueAccent]}>{value}</Text>
    </View>
  );
}

const useStyles = makeStyles((C) =>
  StyleSheet.create({
    flex: { flex: 1, minWidth: 0 },
    inkHead: { backgroundColor: C.elevated, paddingHorizontal: 20, paddingTop: 16, paddingBottom: 18, gap: 10 },
    inkTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
    inkSmall: { fontFamily: Font.regular, fontSize: 12, lineHeight: 18, color: C.mutedOnInk },
    inkTitle: { fontFamily: Font.displaySemi, fontSize: 17, lineHeight: 25, color: C.onElevated },
    route: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    routeCode: { fontFamily: Font.display, fontSize: 28, lineHeight: 36, color: C.marigold },
    routeLine: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
    routeDash: { flex: 1, borderTopWidth: 2, borderStyle: 'dashed', borderColor: C.mutedOnInk, opacity: 0.5 },
    alignEnd: { alignItems: 'flex-end' },
    sub: { fontFamily: Font.regular, fontSize: 12, lineHeight: 18, color: C.muted },
    chip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 14, alignItems: 'center', minWidth: 64 },
    chipBig: { fontFamily: Font.bold, fontSize: 15, lineHeight: 19 },
    chipSmall: { fontFamily: Font.semi, fontSize: 10, lineHeight: 14 },

    ticket: { borderRadius: 28, backgroundColor: C.surface, overflow: 'hidden' },
    qrArea: { alignItems: 'center', gap: 10, paddingTop: 18, paddingBottom: 14, paddingHorizontal: 20 },
    qrFrame: { padding: 8, borderRadius: 18, backgroundColor: '#FFFFFF' },
    used: { opacity: 0.35 },
    stampWrap: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
    stamp: {
      transform: [{ rotate: '-12deg' }],
      paddingHorizontal: 16,
      paddingVertical: 4,
      borderWidth: 3,
      borderRadius: 12,
      borderColor: C.successFg,
      color: C.successFg,
      backgroundColor: C.successBg,
      fontFamily: Font.bold,
      fontSize: 20,
      overflow: 'hidden',
    },
    qrPlaceholder: {
      borderRadius: 16,
      borderWidth: 2,
      borderStyle: 'dashed',
      borderColor: C.track,
      alignItems: 'center',
      justifyContent: 'center',
      padding: 20,
    },
    code: { fontFamily: Font.display, fontSize: 22, letterSpacing: 3, color: C.text },
    note: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 14,
      paddingVertical: 7,
      borderRadius: 16,
      backgroundColor: C.bg,
    },
    noteToday: { backgroundColor: C.warningBg },
    noteOk: { backgroundColor: C.successBg },
    noteText: { flexShrink: 1, fontFamily: Font.medium, fontSize: 12, lineHeight: 18, color: C.body, textAlign: 'center' },
    noteTextToday: { color: C.warningFg },
    noteTextOk: { color: C.successFg },
    perf: { height: 24, flexDirection: 'row', alignItems: 'center' },
    notch: { width: 24, height: 24, borderRadius: 12, backgroundColor: C.bg },
    notchLeft: { marginLeft: -12 },
    notchRight: { marginRight: -12 },
    dashed: { flex: 1, borderTopWidth: 2, borderStyle: 'dashed', borderColor: C.dashed, marginHorizontal: 8 },
    facts: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 12, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 18 },
    fact: { width: '50%', paddingRight: 8, gap: 2 },
    travPrompt: { backgroundColor: C.warningBg },
    sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    link: { fontFamily: Font.semi, fontSize: 13, color: C.text, textDecorationLine: 'underline' },
    factWide: { width: '100%' },
    factLabel: { fontFamily: Font.regular, fontSize: 11, lineHeight: 16, color: C.muted },
    factValue: { fontFamily: Font.semi, fontSize: 14, lineHeight: 20, color: C.text },

    actions: { flexDirection: 'row', gap: 8 },
    action: {
      flex: 1,
      minHeight: 64,
      borderRadius: 18,
      backgroundColor: C.surface,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 4,
      paddingHorizontal: 4,
    },
    actionText: { fontFamily: Font.medium, fontSize: 11, color: C.text, textAlign: 'center' },
    pressed: { opacity: 0.7 },

    trip: { borderRadius: 20, backgroundColor: C.marigoldSoft, padding: 14, gap: 10 },
    tripRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    tripText: { flex: 1, fontFamily: Font.medium, fontSize: 13, lineHeight: 19, color: C.text },
    callBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      height: 44,
      paddingHorizontal: 14,
      borderRadius: 22,
      backgroundColor: C.marigold,
    },
    callText: { fontFamily: Font.semi, fontSize: 13, color: C.onMarigold },
    details: { borderRadius: 22, backgroundColor: C.surface, overflow: 'hidden' },
    detailsHead: { minHeight: 56, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    detailsTitle: { fontFamily: Font.semi, fontSize: 15, color: C.text },
    detailsRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    detailsBody: { paddingHorizontal: 20, paddingBottom: 20, gap: 10 },
    rule: { height: 1, backgroundColor: C.track },
    section: { fontFamily: Font.semi, fontSize: 12, color: C.muted },
    row: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
    label: { fontFamily: Font.regular, fontSize: 14, lineHeight: 20, color: C.muted },
    value: { fontFamily: Font.semi, fontSize: 14, lineHeight: 20, color: C.text, flexShrink: 1, textAlign: 'right' },
    valueAccent: { color: C.successFg },
    totalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
    total: { fontFamily: Font.bold, fontSize: 20, color: C.text },
    policy: { fontFamily: Font.regular, fontSize: 13, lineHeight: 20, color: C.body },
    refundNow: { fontFamily: Font.semi, fontSize: 13, lineHeight: 20, color: C.text },
    cancelBtn: {
      marginTop: 4,
      height: 44,
      borderRadius: 22,
      borderWidth: 1,
      borderColor: C.track,
      alignItems: 'center',
      justifyContent: 'center',
    },
    cancelText: { fontFamily: Font.medium, fontSize: 14, color: C.text },
    muted: { fontFamily: Font.regular, fontSize: 13, lineHeight: 20, color: C.muted, textAlign: 'center' },
  }),
);
