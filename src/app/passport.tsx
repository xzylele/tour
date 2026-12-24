import { router } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AdminScreen, Banner } from '@/components/admin-ui';
import { Icon } from '@/components/icon';
import { OfflineBanner } from '@/components/offline-banner';
import { PassportStamp } from '@/components/passport-stamp';
import { PrimaryButton } from '@/components/primary-button';
import { TourMap } from '@/components/tour-map';
import { HOME } from '@/constants/routes';
import { Font } from '@/constants/theme';
import { todayIso } from '@/lib/format';
import { regionAround, REGIONS } from '@/lib/map-cluster';
import { getMedals, getStamps, missedCheckIns, passportStats, type Medal, type Stamp } from '@/lib/passport';
import { shareView } from '@/lib/share-image';
import { useAuth } from '@/store/auth';
import { useBookings } from '@/store/bookings';
import { useTours } from '@/store/tours';
import { makeStyles, useColors } from '@/theme/theme-provider';

const CARD_STAMPS = 6;

// พาสปอร์ตนักเดินทาง: แสตมป์จากทริปที่เช็กอินแล้ว แผนที่ที่เคยไป เหรียญ และแชร์การ์ดเป็นรูป
export default function PassportScreen() {
  const styles = useStyles();
  const { configured, user } = useAuth();
  const { bookings, syncing, reload } = useBookings();
  const { getTour } = useTours();
  const card = useRef<ComponentRef<typeof View>>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // เพิ่งเช็กอินมา: ดึงสถานะล่าสุด
  useEffect(() => {
    reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  if (configured && !user) {
    return (
      <AdminScreen title="พาสปอร์ตนักเดินทาง" backTo={HOME}>
        <Text style={styles.muted}>เข้าสู่ระบบเพื่อสะสมแสตมป์จากทุกทริปที่เช็กอินกับ TourDee</Text>
        <PrimaryButton title="เข้าสู่ระบบ" variant="primary" onPress={() => router.push('/login')} />
      </AdminScreen>
    );
  }

  const stamps = getStamps(bookings, getTour);
  const stats = passportStats(stamps);
  const medals = getMedals(stamps);
  const earned = medals.filter((m) => m.earned).length;
  const missed = missedCheckIns(bookings, todayIso());
  const loading = syncing && stamps.length === 0;

  // 1 หมุดต่อทัวร์ แม้ไปหลายรอบ
  const pins = [...new Map(stamps.map((s) => [s.tourId, s])).values()].flatMap((s) =>
    s.tour?.coords ? [{ id: s.tourId, ...s.tour.coords, label: s.place }] : [],
  );
  const picked = stamps.find((s) => s.tourId === selected)?.tour;

  const share = async () => {
    setMsg(null);
    setSharing(true);
    const result = await shareView(
      card,
      `พาสปอร์ตนักเดินทางของฉันใน TourDee\nเที่ยวแล้ว ${stats.trips} ทริป ${stats.places} จุดหมาย ได้ ${earned} เหรียญ`,
    );
    setSharing(false);
    if (result === 'copied') setMsg({ ok: true, text: 'คัดลอกข้อความแล้ว นำไปวางเพื่อแชร์ได้เลย' });
    if (result === 'failed') setMsg({ ok: false, text: 'แชร์ไม่สำเร็จ กรุณาลองใหม่อีกครั้ง' });
  };

  return (
    <AdminScreen
      title="พาสปอร์ตนักเดินทาง"
      subtitle="เช็กอินทุกทริป เก็บแสตมป์ทุกที่"
      backTo={HOME}
      footer={
        loading ? undefined : stamps.length > 0 ? (
          <View style={styles.section}>
            {msg && <Banner kind={msg.ok ? 'ok' : 'error'}>{msg.text}</Banner>}
            <PrimaryButton
              title={sharing ? 'กำลังเตรียม…' : 'แชร์พาสปอร์ต'}
              variant="primary"
              disabled={sharing}
              onPress={share}
            />
          </View>
        ) : (
          <PrimaryButton title="หาทริปแรก" variant="primary" arrow onPress={() => router.navigate('/explore')} />
        )
      }>
      <OfflineBanner note="แสตมป์และเหรียญอาจแสดงไม่ครบจนกว่าจะเชื่อมต่อได้" />

      {/* การ์ดนี้ถูกจับภาพไปแชร์: ห้ามใส่ชื่อ อีเมล หรือเลขที่จอง */}
      <View ref={card} collapsable={false} style={styles.passport}>
        <Text style={styles.brand}>TOURDEE PASSPORT</Text>
        <View style={styles.stats}>
          <Stat value={stats.trips} label="ทริป" />
          <Stat value={stats.places} label="จุดหมาย" />
          <Stat value={stats.days} label="วันเดินทาง" />
          <Stat value={earned} label="เหรียญ" />
        </View>
        {stamps.length > 0 ? (
          <View style={styles.cardStamps}>
            {stamps.slice(0, CARD_STAMPS).map((s) => (
              <PassportStamp key={s.bookingId} stamp={s} size={88} onDark />
            ))}
          </View>
        ) : (
          <View style={styles.blank}>
            <View style={styles.blankRing} />
            <Text style={styles.blankText}>
              {loading ? 'กำลังโหลด…' : 'ยังไม่มีแสตมป์ ให้ไกด์สแกนตั๋ว QR ในวันเดินทางเพื่อรับแสตมป์แรก'}
            </Text>
          </View>
        )}
      </View>

      {missed > 0 && (
        <Text style={styles.muted}>
          มี {missed} ทริปที่ผ่านไปแล้วแต่ไม่ได้เช็กอิน จึงไม่มีแสตมป์ ครั้งหน้าอย่าลืมยื่นตั๋ว QR ให้ไกด์สแกน
        </Text>
      )}

      {pins.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.h2}>แผนที่ที่เคยไป</Text>
          <View style={styles.map}>
            <TourMap
              pins={pins}
              region={regionAround(pins, 6) ?? REGIONS.thailand}
              regionKey={pins.map((p) => p.id).join()}
              selectedId={selected}
              onSelect={setSelected}
              padding={{ top: 56, bottom: 24 }}
              height={280}
            />
          </View>
          {picked && (
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push({ pathname: '/tour/[id]', params: { id: picked.id } })}
              style={({ pressed }) => [styles.picked, pressed && styles.pressed]}>
              <Text style={styles.pickedText} numberOfLines={2}>
                {picked.title}
              </Text>
              <Text style={styles.link}>ดูทัวร์</Text>
            </Pressable>
          )}
        </View>
      )}

      <View style={styles.section}>
        <Text style={styles.h2}>
          เหรียญ {earned}/{medals.length}
        </Text>
        <View style={styles.medals}>
          {medals.map((m) => (
            <MedalTile key={m.id} medal={m} />
          ))}
        </View>
      </View>

      {stamps.length > CARD_STAMPS && <AllStamps stamps={stamps} />}
    </AdminScreen>
  );
}

function Stat({ value, label }: { value: number; label: string }) {
  const styles = useStyles();
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function MedalTile({ medal: m }: { medal: Medal }) {
  const styles = useStyles();
  const C = useColors();
  return (
    <View
      accessible
      accessibilityLabel={`เหรียญ${m.name} ${m.how} ${m.earned ? 'ได้แล้ว' : `ทำได้ ${m.have} จาก ${m.need}`}`}
      style={styles.medal}>
      <View style={[styles.medalIcon, m.earned && styles.medalIconOn]}>
        <Icon name={m.icon} size={22} color={m.earned ? C.onMarigold : C.muted} strokeWidth={2.2} />
      </View>
      <View style={styles.flex}>
        <Text style={styles.medalName}>{m.name}</Text>
        <Text style={styles.muted}>{m.how}</Text>
      </View>
      <Text style={[styles.medalState, m.earned && styles.medalStateOn]}>
        {m.earned ? 'ได้แล้ว' : `${m.have}/${m.need}`}
      </Text>
    </View>
  );
}

function AllStamps({ stamps }: { stamps: Stamp[] }) {
  const styles = useStyles();
  return (
    <View style={styles.section}>
      <Text style={styles.h2}>แสตมป์ทั้งหมด</Text>
      <View style={styles.allStamps}>
        {stamps.map((s) => (
          <PassportStamp key={s.bookingId} stamp={s} />
        ))}
      </View>
    </View>
  );
}

const useStyles = makeStyles((C) =>
  StyleSheet.create({
    flex: { flex: 1, minWidth: 0 },
    pressed: { opacity: 0.6 },
    muted: { fontFamily: Font.regular, fontSize: 13, lineHeight: 20, color: C.muted },
    h2: { fontFamily: Font.displaySemi, fontSize: 17, lineHeight: 26, color: C.text },
    section: { gap: 10 },
    passport: { borderRadius: 28, backgroundColor: C.elevated, padding: 20, gap: 20 },
    brand: { fontFamily: Font.displaySemi, fontSize: 15, lineHeight: 24, color: C.marigold },
    stats: { flexDirection: 'row', gap: 8 },
    stat: { flex: 1 },
    statValue: { fontFamily: Font.display, fontSize: 28, lineHeight: 40, color: C.onElevated },
    statLabel: { fontFamily: Font.regular, fontSize: 12, lineHeight: 18, color: C.mutedOnInk },
    cardStamps: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 12 },
    blank: { alignItems: 'center', gap: 12 },
    blankRing: {
      width: 88,
      height: 88,
      borderRadius: 44,
      borderWidth: 2,
      borderStyle: 'dashed',
      borderColor: C.mutedOnInk,
    },
    blankText: {
      fontFamily: Font.regular,
      fontSize: 14,
      lineHeight: 22,
      color: C.mutedOnInk,
      textAlign: 'center',
      maxWidth: 280,
    },
    map: { borderRadius: 24, overflow: 'hidden' },
    picked: {
      minHeight: 52,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      borderRadius: 16,
      backgroundColor: C.surface,
      paddingHorizontal: 16,
      paddingVertical: 10,
    },
    pickedText: { flex: 1, fontFamily: Font.medium, fontSize: 14, lineHeight: 22, color: C.text },
    link: { fontFamily: Font.semi, fontSize: 14, color: C.text, textDecorationLine: 'underline' },
    medals: { borderRadius: 24, backgroundColor: C.surface, padding: 16, gap: 14 },
    medal: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    medalIcon: {
      width: 44,
      height: 44,
      borderRadius: 22,
      backgroundColor: C.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
    },
    medalIconOn: { backgroundColor: C.marigold },
    medalName: { fontFamily: Font.semi, fontSize: 15, lineHeight: 23, color: C.text },
    medalState: { fontFamily: Font.semi, fontSize: 13, color: C.muted },
    medalStateOn: { color: C.successFg },
    allStamps: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 14 },
  }),
);
