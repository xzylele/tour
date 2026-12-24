import { router } from 'expo-router';
import { useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTabBarSpace } from '@/components/app-tabs';
import { Icon } from '@/components/icon';
import { OfflineBanner } from '@/components/offline-banner';
import { PrimaryButton } from '@/components/primary-button';
import { Scene } from '@/components/scene';
import { WaitlistList } from '@/components/waitlist-list';
import { HOME } from '@/constants/routes';
import { Font, MaxContentWidth, type Palette } from '@/constants/theme';
import { makeStyles, useColors } from '@/theme/theme-provider';
import { useTours } from '@/store/tours';
import { formatBaht, formatShortThaiDate, todayIso } from '@/lib/format';
import { useAuth } from '@/store/auth';
import { useBookings, type Booking, type BookingStatus } from '@/store/bookings';

type Tab = 'upcoming' | 'history';

export default function TripsScreen() {
  const styles = useStyles();
  const C = useColors();
  const insets = useSafeAreaInsets();
  const bottomSpace = useTabBarSpace();
  const { bookings } = useBookings();
  const [tab, setTab] = useState<Tab>('upcoming');

  const today = todayIso();
  const upcoming = bookings.filter((b) => b.status !== 'ยกเลิก' && b.departure >= today);
  const history = bookings.filter((b) => b.status === 'ยกเลิก' || b.departure < today);
  const data = tab === 'upcoming' ? upcoming : history;

  const tabs: { id: Tab; label: string }[] = [
    { id: 'upcoming', label: `กำลังจะไป (${upcoming.length})` },
    { id: 'history', label: `ผ่านมาแล้ว (${history.length})` },
  ];

  return (
    <View style={styles.screen}>
      <FlatList
        data={data}
        keyExtractor={(b) => b.id}
        renderItem={({ item }) => <BoardingPass booking={item} />}
        contentContainerStyle={[
          styles.list,
          { paddingTop: insets.top + 12, paddingBottom: bottomSpace },
        ]}
        ListHeaderComponent={
          <View style={styles.header}>
            <Text style={styles.h1} accessibilityRole="header">
              ทริปของฉัน
            </Text>
            <View style={styles.segment} accessibilityRole="tablist">
              {tabs.map((t) => {
                const active = t.id === tab;
                return (
                  <Pressable
                    key={t.id}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: active }}
                    onPress={() => setTab(t.id)}
                    style={[styles.segBtn, active && styles.segBtnActive]}>
                    <Text style={[styles.segText, active && styles.segTextActive]}>{t.label}</Text>
                  </Pressable>
                );
              })}
            </View>
            <OfflineBanner note="แสดงเฉพาะตั๋วที่ชำระแล้วซึ่งเก็บไว้ในเครื่อง" />
            {tab === 'upcoming' && <WaitlistList />}
          </View>
        }
        ListEmptyComponent={
          <View style={styles.empty}>
            <View style={styles.emptyIcon}>
              <Icon name="suitcase" size={30} color={C.onMarigold} />
            </View>
            <Text style={styles.emptyTitle}>
              {tab === 'upcoming' ? 'ยังไม่มีทริปที่กำลังจะถึง' : 'ยังไม่มีประวัติการเดินทาง'}
            </Text>
            <Text style={styles.muted}>เลือกทัวร์ที่ชอบแล้วกดจองได้เลย รายการจองจะแสดงที่นี่</Text>
            {tab === 'upcoming' && (
              <PrimaryButton title="ดูทัวร์ทั้งหมด" variant="ink" arrow onPress={() => router.navigate(HOME)} />
            )}
          </View>
        }
      />
    </View>
  );
}

const statusColors = (C: Palette): Record<BookingStatus, { bg: string; fg: string }> => ({
  รอชำระเงิน: { bg: C.warningBg, fg: C.warningFg },
  ชำระแล้ว: { bg: C.successBg, fg: C.successFg },
  ยกเลิก: { bg: C.cancelBg, fg: C.cancelFg },
});

function BoardingPass({ booking }: { booking: Booking }) {
  const styles = useStyles();
  const C = useColors();
  const { cancelBooking, reviewedIds, getTicketTour } = useBookings();
  const { user } = useAuth();
  const { refresh: refreshTours } = useTours();
  const tour = getTicketTour(booking.tourId);
  if (!tour) return null;

  const s = statusColors(C)[booking.status];
  // รีวิวได้เมื่อชำระแล้วและถึงวันเดินทางแล้ว (ต้องเชื่อม Supabase)
  const canReview = user !== null && booking.status === 'ชำระแล้ว' && booking.departure <= todayIso();
  const reviewed = reviewedIds.includes(booking.id);
  const people = booking.adults + booking.children;
  const today = todayIso();
  const daysLeft = Math.round((Date.parse(booking.departure) - Date.parse(today)) / 86400000);
  const showCountdown = booking.status !== 'ยกเลิก' && booking.departure >= today;

  return (
    <View style={styles.card}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`ดูทัวร์ ${tour.title}`}
        onPress={() => router.push({ pathname: '/tour/[id]', params: { id: tour.id } })}>
        <View style={styles.cover}>
          <Scene scene={tour.scene} image={tour.image} style={StyleSheet.absoluteFill} />
          {showCountdown && (
            <View style={styles.countdown}>
              <Text style={styles.countdownText}>
                {daysLeft === 0 ? 'เดินทางวันนี้' : daysLeft === 1 ? 'พรุ่งนี้' : `อีก ${daysLeft} วัน`}
              </Text>
            </View>
          )}
          <View style={[styles.status, { backgroundColor: s.bg }]}>
            <Text style={[styles.statusText, { color: s.fg }]}>{booking.status}</Text>
          </View>
        </View>

        <View style={styles.route}>
          <View>
            <Text style={styles.code}>BKK</Text>
            <Text style={styles.city}>กรุงเทพฯ</Text>
          </View>
          <View style={styles.flight} accessible={false}>
            <View style={styles.dotted} />
            <Icon name="plane" size={20} color={C.text} />
            <View style={styles.dotted} />
          </View>
          <View style={styles.alignEnd}>
            <Text style={styles.code}>{tour.airport.code}</Text>
            <Text style={styles.city}>{tour.airport.city}</Text>
          </View>
        </View>
        <Text style={styles.title}>{tour.title}</Text>
      </Pressable>

      <View style={styles.perforation} accessible={false}>
        <View style={[styles.notch, { left: -12 }]} />
        <View style={styles.dashed} />
        <View style={[styles.notch, { right: -12 }]} />
      </View>

      <View style={styles.info}>
        <InfoCell label="ออกเดินทาง" value={formatShortThaiDate(booking.departure)} />
        <InfoCell label="ผู้เดินทาง" value={`${people} ท่าน`} />
        <InfoCell label="ยอดรวม" value={formatBaht(booking.total)} end strong />
      </View>
      <Text style={[styles.muted, styles.bookingId]}>
        เลขที่จอง {booking.code}
        {booking.status === 'ยกเลิก' && booking.refundAmount !== undefined
          ? booking.refundAmount > 0
            ? ` · คืนเงินแล้ว ${formatBaht(booking.refundAmount)}`
            : ' · ไม่ได้รับเงินคืน'
          : ''}
      </Text>

      {booking.status === 'รอชำระเงิน' && (
        <View style={styles.actions}>
          <View style={styles.flex}>
            <PrimaryButton title="ยกเลิก" variant="muted" height={50} onPress={() => cancelBooking(booking.id).then(refreshTours)} />
          </View>
          <View style={styles.flexWide}>
            <PrimaryButton
              title="ชำระเงิน"
              arrow
              height={50}
              onPress={() => router.push({ pathname: '/pay/[id]', params: { id: booking.id } })}
            />
          </View>
        </View>
      )}
      {booking.status === 'ชำระแล้ว' && booking.departure >= todayIso() && (
        <View style={styles.actions}>
          <View style={styles.flex}>
            <PrimaryButton
              title={booking.checkedInAt ? 'เช็กอินแล้ว · ดูตั๋ว' : 'ดูตั๋ว QR'}
              variant={booking.checkedInAt ? 'muted' : 'ink'}
              height={50}
              onPress={() => router.push({ pathname: '/ticket/[id]', params: { id: booking.id } })}
            />
          </View>
          {!booking.checkedInAt && booking.departure > todayIso() && (
            <View style={styles.flex}>
              <PrimaryButton
                title="ยกเลิก / คืนเงิน"
                variant="muted"
                height={50}
                onPress={() => router.push({ pathname: '/cancel/[id]', params: { id: booking.id } })}
              />
            </View>
          )}
        </View>
      )}
      {canReview && (
        <View style={styles.actions}>
          <View style={styles.flex}>
            <PrimaryButton
              title={reviewed ? 'รีวิวแล้ว ขอบคุณครับ' : 'รีวิวทริปนี้'}
              variant={reviewed ? 'muted' : 'ink'}
              height={50}
              disabled={reviewed}
              onPress={() => router.push({ pathname: '/review/[id]', params: { id: booking.id } })}
            />
          </View>
        </View>
      )}
    </View>
  );
}

function InfoCell(props: { label: string; value: string; end?: boolean; strong?: boolean }) {
  const styles = useStyles();
  return (
    <View style={[styles.flex, props.end && styles.alignEnd]}>
      <Text style={styles.cellLabel}>{props.label}</Text>
      <Text style={props.strong ? styles.cellStrong : styles.cellValue}>{props.value}</Text>
    </View>
  );
}

const useStyles = makeStyles((C) => StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: C.bg,
  },
  list: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: 20,
    gap: 16,
    flexGrow: 1,
  },
  header: {
    gap: 18,
  },
  h1: {
    fontFamily: Font.display,
    fontSize: 30,
    lineHeight: 42,
    color: C.text,
  },
  segment: {
    flexDirection: 'row',
    gap: 4,
    padding: 4,
    borderRadius: 14,
    backgroundColor: C.track,
  },
  segBtn: {
    flex: 1,
    height: 44,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segBtnActive: {
    backgroundColor: C.surface,
  },
  segText: {
    fontFamily: Font.medium,
    fontSize: 15,
    color: C.segInactive,
  },
  segTextActive: {
    fontFamily: Font.semi,
    color: C.text,
  },
  countdown: {
    position: 'absolute',
    top: 12,
    left: 12,
    height: 28,
    paddingHorizontal: 12,
    borderRadius: 14,
    backgroundColor: C.marigold,
    justifyContent: 'center',
  },
  countdownText: {
    fontFamily: Font.bold,
    fontSize: 12,
    color: C.onMarigold,
  },
  muted: {
    fontFamily: Font.regular,
    fontSize: 13,
    lineHeight: 20,
    color: C.muted,
    textAlign: 'center',
  },
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingVertical: 48,
  },
  emptyIcon: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: C.marigold,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyTitle: {
    fontFamily: Font.displaySemi,
    fontSize: 17,
    color: C.text,
  },
  card: {
    borderRadius: 28,
    backgroundColor: C.surface,
    overflow: 'hidden',
  },
  cover: {
    height: 84,
  },
  status: {
    position: 'absolute',
    top: 12,
    right: 12,
    height: 28,
    paddingHorizontal: 12,
    borderRadius: 14,
    justifyContent: 'center',
  },
  statusText: {
    fontFamily: Font.bold,
    fontSize: 12,
  },
  route: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 14,
    paddingHorizontal: 18,
  },
  code: {
    fontFamily: Font.display,
    fontSize: 28,
    lineHeight: 36,
    color: C.text,
  },
  city: {
    fontFamily: Font.regular,
    fontSize: 12,
    color: C.muted,
  },
  flight: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginHorizontal: 12,
  },
  dotted: {
    flex: 1,
    borderTopWidth: 2,
    borderStyle: 'dotted',
    borderColor: C.dotted,
  },
  alignEnd: {
    alignItems: 'flex-end',
  },
  title: {
    fontFamily: Font.displaySemi,
    fontSize: 16,
    lineHeight: 24,
    color: C.text,
    paddingHorizontal: 18,
    paddingTop: 6,
  },
  perforation: {
    height: 24,
    marginVertical: 4,
    justifyContent: 'center',
  },
  notch: {
    position: 'absolute',
    top: 0,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: C.bg,
  },
  dashed: {
    marginHorizontal: 20,
    borderTopWidth: 2,
    borderStyle: 'dashed',
    borderColor: C.dashed,
  },
  info: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 18,
  },
  cellLabel: {
    fontFamily: Font.regular,
    fontSize: 12,
    color: C.muted,
  },
  cellValue: {
    fontFamily: Font.bold,
    fontSize: 14,
    lineHeight: 22,
    color: C.text,
  },
  cellStrong: {
    fontFamily: Font.display,
    fontSize: 16,
    lineHeight: 22,
    color: C.text,
  },
  bookingId: {
    textAlign: 'left',
    paddingHorizontal: 18,
    paddingTop: 8,
    paddingBottom: 14,
  },
  flex: {
    flex: 1,
    minWidth: 0,
  },
  flexWide: {
    flex: 1.4,
    minWidth: 0,
  },
  actions: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 10,
    paddingBottom: 10,
    marginTop: -4,
  },
}));
