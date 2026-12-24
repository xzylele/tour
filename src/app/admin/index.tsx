import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AdminScreen, Banner, Card, SmallButton, StatusPill } from '@/components/admin-ui';
import { Font } from '@/constants/theme';
import { useBackOffice } from '@/hooks/use-back-office';
import { useUnreadChats } from '@/hooks/use-unread-chats';
import {
  listAgencies,
  listBookings,
  listTours,
  type AdminAgency,
  type AdminBooking,
  type AdminTour,
} from '@/lib/admin-api';
import { formatBaht, formatShortThaiDate, todayIso } from '@/lib/format';
import { makeStyles } from '@/theme/theme-provider';

export default function AdminHome() {
  const styles = useStyles();
  const scope = useBackOffice();
  const platform = scope.mode === 'platform';
  const agencyId = scope.agencyId;
  const unreadChats = useUnreadChats('agency');
  const [tours, setTours] = useState<AdminTour[] | null>(null);
  const [bookings, setBookings] = useState<AdminBooking[]>([]);
  const [agencies, setAgencies] = useState<AdminAgency[]>([]);
  const [error, setError] = useState<string | null>(null);

  // โหลดใหม่ทุกครั้งที่กลับมาหน้านี้ (เช่น หลังแก้ทัวร์)
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      Promise.all([
        listTours(agencyId),
        listBookings({ agencyId }),
        platform ? listAgencies() : Promise.resolve({ data: [] as AdminAgency[], error: null }),
      ]).then(([t, b, a]) => {
        if (cancelled) return;
        setError(t.error ?? b.error ?? a.error);
        if (t.data) setTours(t.data);
        if (b.data) setBookings(b.data);
        if (a.data) setAgencies(a.data);
      });
      return () => {
        cancelled = true;
      };
    }, [agencyId, platform]),
  );

  const today = todayIso();
  const pending = bookings.filter((b) => b.status === 'pending');
  const paid = bookings.filter((b) => b.status === 'paid');
  const revenue = paid.reduce((sum, b) => sum + b.total, 0);
  const commission = paid.reduce((sum, b) => sum + b.commission, 0);
  const payout = paid.reduce((sum, b) => sum + b.agency_payout, 0);
  const waitingAgencies = agencies.filter((a) => a.status === 'pending').length;
  const upcomingSeats = (tours ?? [])
    .flatMap((t) => t.tour_departures)
    .filter((d) => d.departure > today)
    .reduce((acc, d) => ({ sold: acc.sold + d.seats_booked, total: acc.total + d.seats_total }), {
      sold: 0,
      total: 0,
    });

  return (
    <AdminScreen
      title={scope.agency ? scope.agency.name : 'หลังบ้าน TourDee'}
      subtitle={platform ? 'ผู้ดูแลแพลตฟอร์ม · ทุกเอเจนซี' : 'หลังบ้านเอเจนซี'}
      right={
        scope.canEdit ? (
          <SmallButton
            title="+ เพิ่มทัวร์"
            variant="marigold"
            onPress={() => router.push({ pathname: '/admin/tour/[id]', params: { id: 'new' } })}
          />
        ) : undefined
      }>
      {error && <Banner kind="error">{error}</Banner>}
      {scope.agency?.status === 'pending' && (
        <Banner kind="warn">เอเจนซีของคุณกำลังรอการอนุมัติจากทีม TourDee อนุมัติแล้วจึงเพิ่มทัวร์ได้</Banner>
      )}
      {(scope.agency?.status === 'rejected' || scope.agency?.status === 'suspended') && (
        <Banner kind="error">
          {scope.agency.status === 'rejected' ? 'เอเจนซีไม่ผ่านการอนุมัติ' : 'เอเจนซีถูกระงับชั่วคราว ทัวร์ถูกซ่อนจากแอป'}{' '}
          กรุณาติดต่อทีม TourDee
        </Banner>
      )}
      {platform && (
        <Card
          title="เอเจนซี"
          right={<SmallButton title="จัดการ" onPress={() => router.push('/admin/agencies')} />}>
          <Text style={waitingAgencies > 0 ? styles.warn : styles.muted}>
            {waitingAgencies > 0 ? `มี ${waitingAgencies} เอเจนซีรออนุมัติ` : 'ไม่มีเอเจนซีรออนุมัติ'} · ทั้งหมด{' '}
            {agencies.length} เอเจนซี
          </Text>
        </Card>
      )}

      {!platform && (
        <Card
          title="ข้อความลูกค้า"
          right={
            <SmallButton
              title={unreadChats > 0 ? `ใหม่ ${unreadChats}` : 'เปิด'}
              variant={unreadChats > 0 ? 'marigold' : 'muted'}
              onPress={() => router.push('/admin/inbox')}
            />
          }>
          <Text style={unreadChats > 0 ? styles.warn : styles.muted}>
            {unreadChats > 0
              ? `มีลูกค้ารอคำตอบ ${unreadChats} ห้อง`
              : 'ตอบคำถามลูกค้าที่ทักมาจากหน้าทัวร์และตั๋ว ทุกคนในทีมตอบได้'}
          </Text>
        </Card>
      )}

      <Card
        title="รายงานยอดขาย"
        right={<SmallButton title="เปิด" variant="marigold" onPress={() => router.push('/admin/sales')} />}>
        <Text style={styles.muted}>
          รายได้ คอมมิชชัน ทัวร์ขายดี อัตรายกเลิก และที่นั่งที่ขายได้{platform ? ' แยกดูรายเอเจนซีได้' : ''}
        </Text>
      </Card>

      <Card
        title="โค้ดส่วนลด"
        right={<SmallButton title="เปิด" onPress={() => router.push('/admin/promos')} />}>
        <Text style={styles.muted}>
          {platform ? 'โค้ดส่วนลดของทุกเอเจนซี และยอดที่ใช้' : 'สร้างโค้ดแจกลูกค้า เช่น SUMMER10 และดูว่ามีคนใช้กี่ครั้ง'}
        </Text>
      </Card>

      <Card
        title="รีวิวลูกค้า"
        right={<SmallButton title="เปิด" onPress={() => router.push('/admin/reviews')} />}>
        <Text style={styles.muted}>
          {platform ? 'รีวิวที่ถูกรายงาน และซ่อนรีวิวที่ผิดกฎ' : 'อ่านและตอบกลับรีวิวของทัวร์คุณ'}
        </Text>
      </Card>

      {!platform && (
        <Card
          title="ตั้งค่าเอเจนซี"
          right={<SmallButton title="เปิด" onPress={() => router.push('/admin/agency')} />}>
          <Text style={styles.muted}>
            {scope.agency?.role === 'owner'
              ? 'แก้ข้อมูลที่ลูกค้าเห็น นโยบายยกเลิก และเชิญพนักงาน'
              : 'ดูข้อมูลเอเจนซีและรายชื่อทีมงาน'}
          </Text>
        </Card>
      )}

      <Card
        title="เช็กอินหน้างาน"
        right={<SmallButton title="เปิด" variant="marigold" onPress={() => router.push('/admin/check-in')} />}>
        <Text style={styles.muted}>สแกน QR ตั๋วลูกค้าที่จุดนัดพบ และดูรายชื่อคนที่เดินทางวันนี้</Text>
      </Card>

      <Card
        title="รอบโอนเงิน"
        right={<SmallButton title="เปิด" onPress={() => router.push('/admin/payouts')} />}>
        <Text style={styles.muted}>
          {platform
            ? 'โอนยอดขายให้เอเจนซีหลังหักคอมมิชชัน และบันทึกเลขอ้างอิง'
            : 'ดูยอดที่รอรับ และประวัติการรับเงินจาก TourDee'}
        </Text>
      </Card>
      <View style={styles.stats}>
        <Stat label="รอชำระเงิน" value={`${pending.length}`} onPress={() => router.push('/admin/bookings')} />
        {platform ? (
          <>
            <Stat label="ยอดขายที่ชำระแล้ว" value={formatBaht(revenue)} />
            <Stat label="ค่าคอมมิชชันของแพลตฟอร์ม" value={formatBaht(commission)} />
          </>
        ) : (
          <Stat label="ยอดที่จะได้รับ (หลังหักคอมมิชชัน)" value={formatBaht(payout)} />
        )}
        <Stat label="ที่นั่งรอบที่จะถึง" value={`${upcomingSeats.sold}/${upcomingSeats.total}`} />
      </View>

      <Card
        title="การจองล่าสุด"
        right={<SmallButton title="ดูทั้งหมด" onPress={() => router.push('/admin/bookings')} />}>
        {bookings.length === 0 ? (
          <Text style={styles.muted}>ยังไม่มีการจอง</Text>
        ) : (
          bookings.slice(0, 5).map((b) => (
            <View key={b.id} style={styles.row}>
              <View style={styles.flex}>
                <Text style={styles.rowTitle} numberOfLines={1}>
                  {b.contact_name} · {b.adults + b.children} ท่าน
                </Text>
                <Text style={styles.muted} numberOfLines={1}>
                  {b.code} · {tours?.find((t) => t.id === b.tour_id)?.title ?? b.tour_id} ·{' '}
                  {formatShortThaiDate(b.departure)}
                </Text>
              </View>
              <StatusPill status={b.status} />
            </View>
          ))
        )}
      </Card>

      <Text style={styles.h2}>
        {platform ? 'ทัวร์ทั้งหมด' : 'ทัวร์ของเอเจนซี'} ({tours?.length ?? '…'})
      </Text>
      {tours?.length === 0 && (
        <Banner kind="warn">
          {platform
            ? 'ยังไม่มีทัวร์ในฐานข้อมูล กด "+ เพิ่มทัวร์" หรือรันไฟล์ supabase/seed/tours.sql'
            : scope.canEdit
              ? 'ยังไม่มีทัวร์ กด "+ เพิ่มทัวร์" เพื่อเริ่มขาย'
              : 'เพิ่มทัวร์ได้หลังเอเจนซีได้รับอนุมัติ'}
        </Banner>
      )}
      {(tours ?? []).map((t) => {
        const upcoming = t.tour_departures.filter((d) => d.departure > today);
        return (
          <Card
            key={t.id}
            title={t.title}
            right={<SmallButton title="แก้ไข" onPress={() => router.push({ pathname: '/admin/tour/[id]', params: { id: t.id } })} />}>
            <Text style={styles.muted}>
              {platform && t.agencies ? `${t.agencies.name} · ` : ''}
              {t.is_published ? 'เผยแพร่อยู่' : 'ซ่อนอยู่'} · {formatBaht(t.price)} / ผู้ใหญ่ · {t.days} วัน{' '}
              {t.nights} คืน
            </Text>
            {upcoming.length === 0 ? (
              <Text style={styles.warn}>ไม่มีรอบเดินทางที่จะถึง</Text>
            ) : (
              <View style={styles.deps}>
                {upcoming.map((d) => {
                  const left = d.seats_total - d.seats_booked;
                  return (
                    <Pressable
                      key={d.departure}
                      accessibilityRole="button"
                      accessibilityLabel={`ดูผู้จองรอบ ${formatShortThaiDate(d.departure)}`}
                      onPress={() =>
                        router.push({
                          pathname: '/admin/bookings',
                          params: { tour: t.id, departure: d.departure },
                        })
                      }
                      style={[styles.dep, left === 0 && styles.depFull]}>
                      <Text style={styles.depDate}>{formatShortThaiDate(d.departure)}</Text>
                      <Text style={styles.depSeats}>
                        จอง {d.seats_booked}/{d.seats_total}
                        {left === 0 ? ' · เต็ม' : ''}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            )}
          </Card>
        );
      })}
    </AdminScreen>
  );
}

function Stat({ label, value, onPress }: { label: string; value: string; onPress?: () => void }) {
  const styles = useStyles();
  return (
    <Pressable
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      onPress={onPress}
      style={styles.stat}>
      <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text style={styles.muted}>{label}</Text>
    </Pressable>
  );
}

const useStyles = makeStyles((C) =>
  StyleSheet.create({
    flex: { flex: 1, minWidth: 0 },
    h2: { fontFamily: Font.displaySemi, fontSize: 18, color: C.text, marginTop: 4 },
    muted: { fontFamily: Font.regular, fontSize: 13, lineHeight: 20, color: C.muted },
    warn: { fontFamily: Font.medium, fontSize: 13, color: C.warningFg },
    stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    stat: {
      flexGrow: 1,
      flexBasis: 150,
      borderRadius: 24,
      backgroundColor: C.surface,
      padding: 16,
    },
    statValue: { fontFamily: Font.display, fontSize: 24, lineHeight: 34, color: C.text },
    row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    rowTitle: { fontFamily: Font.semi, fontSize: 15, color: C.text },
    deps: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    dep: {
      minHeight: 44,
      borderRadius: 16,
      backgroundColor: C.surfaceMuted,
      paddingHorizontal: 12,
      paddingVertical: 8,
      justifyContent: 'center',
    },
    depFull: { backgroundColor: C.marigoldSoft },
    depDate: { fontFamily: Font.semi, fontSize: 14, color: C.text },
    depSeats: { fontFamily: Font.regular, fontSize: 12, color: C.muted },
  }),
);
