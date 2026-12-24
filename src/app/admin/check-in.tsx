import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { AdminScreen, Banner, Card, FormField, SmallButton, StatusPill } from '@/components/admin-ui';
import { Font } from '@/constants/theme';
import { useBackOffice } from '@/hooks/use-back-office';
import {
  checkIn,
  listBookings,
  undoCheckIn,
  type AdminBooking,
  type CheckInInfo,
  type CheckInResult,
} from '@/lib/admin-api';
import { formatThaiDate, todayIso } from '@/lib/format';
import { useTours } from '@/store/tours';
import { makeStyles } from '@/theme/theme-provider';

// เช็กอินหน้างาน: ไกด์สแกน QR จากตั๋วลูกค้า หรือพิมพ์เลขที่จอง แล้วกดยืนยัน

const RESULT_TEXT: Record<CheckInResult, { text: string; kind: 'ok' | 'error' | 'warn' }> = {
  ready: { text: 'ตั๋วถูกต้อง ตรวจชื่อและจำนวนคน แล้วกดยืนยันเช็กอิน', kind: 'warn' },
  checked_in: { text: 'เช็กอินเรียบร้อย', kind: 'ok' },
  already: { text: 'ตั๋วนี้เช็กอินไปแล้ว', kind: 'error' },
  wrong_date: { text: 'ไม่ใช่วันเดินทางของตั๋วนี้', kind: 'error' },
  not_paid: { text: 'การจองนี้ยังไม่ได้ชำระเงิน', kind: 'error' },
  cancelled: { text: 'การจองนี้ถูกยกเลิกแล้ว', kind: 'error' },
  not_found: { text: 'ไม่พบตั๋วนี้ในทัวร์ของคุณ', kind: 'error' },
};

const timeOf = (iso: string) =>
  new Date(iso).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }) + ' น.';

export default function CheckInScreen() {
  const styles = useStyles();
  const scope = useBackOffice();
  const { getTour } = useTours();
  const today = todayIso();

  const [scanning, setScanning] = useState(false);
  const [permission, requestPermission] = useCameraPermissions();
  const [code, setCode] = useState('');
  const [info, setInfo] = useState<CheckInInfo | null>(null);
  const [lastTicket, setLastTicket] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [list, setList] = useState<AdminBooking[] | null>(null);
  // กันกล้องอ่าน QR ใบเดิมซ้ำหลายครั้งติดกัน
  const handling = useRef(false);

  const loadToday = useCallback(async () => {
    if (scope.mode === 'none') return;
    const res = await listBookings({ departure: today, agencyId: scope.agencyId ?? undefined });
    if (res.data === null) setError(res.error);
    else setList(res.data.filter((b) => b.status === 'paid'));
  }, [scope.mode, scope.agencyId, today]);

  useFocusEffect(
    useCallback(() => {
      loadToday();
      // ออกจากหน้านี้ให้ปิดกล้อง
      return () => setScanning(false);
    }, [loadToday]),
  );

  const lookup = async (ticket: string, commit: boolean) => {
    setError(null);
    setBusy(true);
    const res = await checkIn(ticket, commit);
    setBusy(false);
    if (res.data === null) {
      setError(res.error);
      return null;
    }
    setInfo(res.data);
    setLastTicket(ticket);
    if (res.data.result === 'checked_in') loadToday();
    return res.data;
  };

  const onScanned = async ({ data }: BarcodeScanningResult) => {
    if (handling.current) return;
    handling.current = true;
    setScanning(false);
    await lookup(data, false);
    handling.current = false;
  };

  const openCamera = async () => {
    setInfo(null);
    if (!permission?.granted) {
      const p = await requestPermission();
      if (!p.granted) return setError('ไม่ได้รับอนุญาตให้ใช้กล้อง พิมพ์เลขที่จองแทนได้');
    }
    setScanning(true);
  };

  const undo = async (bookingId: string) => {
    setBusy(true);
    const res = await undoCheckIn(bookingId);
    setBusy(false);
    if (res.error) return setError(res.error);
    setInfo(null);
    loadToday();
  };

  const people = (b: { adults: number; children: number }) =>
    `ผู้ใหญ่ ${b.adults}${b.children > 0 ? ` · เด็ก ${b.children}` : ''}`;
  const totalPeople = list?.reduce((s, b) => s + b.adults + b.children, 0) ?? 0;
  const checkedPeople = list?.filter((b) => b.checked_in_at).reduce((s, b) => s + b.adults + b.children, 0) ?? 0;
  const b = info?.booking;

  return (
    <AdminScreen title="เช็กอินหน้างาน" subtitle={formatThaiDate(today)}>
      {error && <Banner kind="error">{error}</Banner>}

      <Card title="สแกนตั๋ว">
        {scanning ? (
          <View style={styles.cameraBox}>
            <CameraView
              style={StyleSheet.absoluteFill}
              facing="back"
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              onBarcodeScanned={onScanned}
            />
            <View style={styles.frame} pointerEvents="none" />
          </View>
        ) : null}
        <View style={styles.row}>
          {scanning ? (
            <SmallButton title="ปิดกล้อง" onPress={() => setScanning(false)} />
          ) : (
            <SmallButton title="เปิดกล้องสแกน QR" variant="marigold" disabled={busy} onPress={openCamera} />
          )}
        </View>

        <View style={styles.manual}>
          <View style={styles.flex}>
            <FormField
              label="หรือพิมพ์เลขที่จอง"
              value={code}
              onChangeText={setCode}
              placeholder="BK1A2B3C4D"
              autoCapitalize="characters"
              onSubmitEditing={() => code.trim() && lookup(code, false)}
            />
          </View>
          <View style={styles.btnPad}>
            <SmallButton title="ค้นหา" disabled={busy || !code.trim()} onPress={() => lookup(code, false)} />
          </View>
        </View>
      </Card>

      {info && (
        <Card title="ผลการสแกน">
          <Banner kind={RESULT_TEXT[info.result].kind}>{RESULT_TEXT[info.result].text}</Banner>
          {b && (
            <View style={styles.detail}>
              <Text style={styles.name}>{b.contact_name}</Text>
              <Text style={styles.text}>{people(b)}</Text>
              <Text style={styles.muted}>
                {b.tour_title ?? b.tour_id} · {formatThaiDate(b.departure)}
              </Text>
              <Text style={styles.muted}>
                เลขที่จอง {b.code} · โทร {b.contact_phone}
                {b.checked_in_at ? ` · เช็กอินเมื่อ ${timeOf(b.checked_in_at)}` : ''}
              </Text>
            </View>
          )}
          <View style={styles.row}>
            {info.result === 'ready' && (
              <SmallButton title="ยืนยันเช็กอิน" variant="marigold" disabled={busy} onPress={() => lookup(lastTicket, true)} />
            )}
            {(info.result === 'already' || info.result === 'checked_in') && b && (
              <SmallButton title="ยกเลิกเช็กอิน" variant="danger" confirm="ยืนยันยกเลิก" disabled={busy} onPress={() => undo(b.id)} />
            )}
            <SmallButton
              title="สแกนคนต่อไป"
              disabled={busy}
              onPress={() => {
                setInfo(null);
                setCode('');
                openCamera();
              }}
            />
          </View>
        </Card>
      )}

      <Card
        title={`เดินทางวันนี้ (${list?.length ?? 0} การจอง)`}
        right={<SmallButton title="รีเฟรช" onPress={loadToday} />}>
        {list === null ? (
          <Text style={styles.muted}>กำลังโหลด…</Text>
        ) : list.length === 0 ? (
          <Text style={styles.muted}>วันนี้ไม่มีลูกค้าที่ชำระแล้วเดินทาง</Text>
        ) : (
          <>
            <Text style={styles.summary}>
              เช็กอินแล้ว {checkedPeople} / {totalPeople} คน
            </Text>
            {list.map((x) => (
              <View key={x.id} style={styles.listRow}>
                <View style={styles.flex}>
                  <Text style={styles.text}>
                    {x.contact_name} · {people(x)}
                  </Text>
                  <Text style={styles.muted} numberOfLines={1}>
                    {getTour(x.tour_id)?.title ?? x.tour_id} · {x.code}
                  </Text>
                </View>
                {x.checked_in_at ? (
                  <StatusPill status="paid" label={`มาแล้ว ${timeOf(x.checked_in_at)}`} />
                ) : (
                  <SmallButton title="เช็กอิน" variant="marigold" disabled={busy} onPress={() => lookup(x.code, true)} />
                )}
              </View>
            ))}
          </>
        )}
      </Card>
    </AdminScreen>
  );
}

const useStyles = makeStyles((C) =>
  StyleSheet.create({
    flex: { flex: 1, minWidth: 0 },
    row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    manual: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
    btnPad: { paddingBottom: 4 },
    cameraBox: {
      height: 300,
      borderRadius: 20,
      overflow: 'hidden',
      backgroundColor: '#000',
      alignItems: 'center',
      justifyContent: 'center',
    },
    frame: { width: 200, height: 200, borderRadius: 24, borderWidth: 3, borderColor: C.marigold },
    detail: { gap: 2 },
    name: { fontFamily: Font.displaySemi, fontSize: 20, lineHeight: 28, color: C.text },
    text: { fontFamily: Font.semi, fontSize: 14, lineHeight: 21, color: C.text },
    muted: { fontFamily: Font.regular, fontSize: 13, lineHeight: 20, color: C.muted },
    summary: { fontFamily: Font.display, fontSize: 18, color: C.text },
    listRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingVertical: 10,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: C.track,
    },
  }),
);
