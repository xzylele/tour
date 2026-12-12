import { useEffect, useState } from 'react';
import { Share, StyleSheet, Text, View } from 'react-native';

import { AdminScreen, Banner, Card, ChipGroup, FormField, SmallButton } from '@/components/admin-ui';
import { PrimaryButton } from '@/components/primary-button';
import { ADMIN } from '@/constants/routes';
import { Font } from '@/constants/theme';
import { useBackOffice } from '@/hooks/use-back-office';
import {
  createAgencyInvite,
  getAgencySettings,
  listAgencyInvites,
  listAgencyMembers,
  removeAgencyMember,
  revokeAgencyInvite,
  saveAgencySettings,
  type AgencyInvite,
  type AgencyMember,
  type AgencySettings,
} from '@/lib/admin-api';
import { formatShortThaiDate } from '@/lib/format';
import { CANCEL_POLICIES, policyLines, POLICY_LABEL } from '@/lib/refunds';
import { useAuth } from '@/store/auth';
import { useTours } from '@/store/tours';
import { makeStyles } from '@/theme/theme-provider';

type Errors = Partial<Record<'name' | 'description' | 'phone' | 'email' | 'license_no', string>>;

// ตั้งค่าเอเจนซี: ข้อมูลที่ลูกค้าเห็น, ข้อมูลติดต่อ (เฉพาะทีม TourDee เห็น), นโยบายยกเลิก, พนักงาน
// เจ้าของแก้ได้ทุกอย่าง พนักงานดูได้อย่างเดียว (บังคับด้วย RLS ในฐานข้อมูล)
export default function AgencySettingsScreen() {
  const styles = useStyles();
  const scope = useBackOffice();
  const { refreshRoles } = useAuth();
  const { refresh: refreshTours } = useTours();
  const agencyId = scope.agencyId;
  const owner = scope.mode === 'agency' && scope.agency.role === 'owner';
  const [form, setForm] = useState<AgencySettings | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [banner, setBanner] = useState<{ kind: 'error' | 'ok'; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!agencyId) return;
    let cancelled = false;
    getAgencySettings(agencyId).then((res) => {
      if (cancelled) return;
      if (res.data === null) setBanner({ kind: 'error', text: res.error });
      else setForm(res.data);
    });
    return () => {
      cancelled = true;
    };
  }, [agencyId]);

  if (scope.mode !== 'agency' || !agencyId) {
    return (
      <AdminScreen title="ตั้งค่าเอเจนซี">
        <Banner kind="warn">หน้านี้สำหรับสมาชิกเอเจนซี ผู้ดูแลแพลตฟอร์มแก้ข้อมูลเอเจนซีได้ที่เมนู “เอเจนซี”</Banner>
      </AdminScreen>
    );
  }

  const set = <K extends keyof AgencySettings>(k: K, v: AgencySettings[K]) =>
    setForm((f) => (f ? { ...f, [k]: v } : f));

  const onSave = async () => {
    if (!form) return;
    setBanner(null);
    const e: Errors = {};
    if (form.name.trim().length < 2 || form.name.trim().length > 80) e.name = 'ยาว 2-80 ตัวอักษร';
    if (form.description.trim().length < 10) e.description = 'เขียนแนะนำเอเจนซีอย่างน้อย 1 ประโยค';
    if (!/^0\d{8,9}$/.test(form.phone.replace(/[\s-]/g, ''))) e.phone = 'เบอร์โทร 9-10 หลัก ขึ้นต้นด้วย 0';
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) e.email = 'อีเมลไม่ถูกต้อง';
    if (form.license_no.trim().length < 3) e.license_no = 'กรอกเลขใบอนุญาตนำเที่ยว';
    setErrors(e);
    if (Object.keys(e).length > 0) return setBanner({ kind: 'error', text: 'กรุณาแก้ช่องที่มีข้อความสีแดง' });
    setSaving(true);
    const res = await saveAgencySettings(agencyId, {
      name: form.name.trim(),
      description: form.description.trim(),
      cancel_policy: form.cancel_policy,
      phone: form.phone.replace(/[\s-]/g, ''),
      email: form.email.trim(),
      license_no: form.license_no.trim(),
    });
    setSaving(false);
    if (res.data === null) return setBanner({ kind: 'error', text: res.error });
    setBanner({ kind: 'ok', text: 'บันทึกแล้ว ลูกค้าเห็นข้อมูลใหม่ทันที' });
    refreshRoles(); // ชื่อเอเจนซีในหลังบ้าน
    refreshTours(); // ชื่อเอเจนซีบนการ์ดทัวร์
  };

  return (
    <AdminScreen
      title="ตั้งค่าเอเจนซี"
      subtitle={owner ? 'เจ้าของเอเจนซี' : 'พนักงาน · ดูได้อย่างเดียว'}
      backTo={ADMIN}
      footer={
        owner && form ? (
          <PrimaryButton title={saving ? 'กำลังบันทึก…' : 'บันทึกข้อมูลเอเจนซี'} arrow height={52} disabled={saving} onPress={onSave} />
        ) : undefined
      }>
      {banner && <Banner kind={banner.kind}>{banner.text}</Banner>}
      {!form && !banner && <Text style={styles.muted}>กำลังโหลด…</Text>}

      {form && (
        <>
          <Card title="ข้อมูลที่ลูกค้าเห็น">
            <FormField
              label="ชื่อเอเจนซี"
              value={form.name}
              onChangeText={(v) => set('name', v)}
              editable={owner}
              maxLength={80}
              error={errors.name}
            />
            <FormField
              label="แนะนำเอเจนซี"
              value={form.description}
              onChangeText={(v) => set('description', v)}
              editable={owner}
              multiline
              error={errors.description}
            />
            <FormField
              label="เลขใบอนุญาตนำเที่ยว (ททท.)"
              value={form.license_no}
              onChangeText={(v) => set('license_no', v)}
              editable={owner}
              hint="แสดงบนหน้าเอเจนซีเพื่อให้ลูกค้ามั่นใจ"
              error={errors.license_no}
            />
          </Card>

          <Card title="นโยบายยกเลิกและคืนเงิน">
            {owner ? (
              <ChipGroup
                options={CANCEL_POLICIES}
                value={form.cancel_policy}
                onChange={(v) => set('cancel_policy', v)}
                label={(v) => POLICY_LABEL[v]}
              />
            ) : (
              <Text style={styles.strong}>{POLICY_LABEL[form.cancel_policy]}</Text>
            )}
            {policyLines(form.cancel_policy).map((l) => (
              <Text key={l} style={styles.line}>
                • {l}
              </Text>
            ))}
            <Text style={styles.muted}>
              ใช้กับการยกเลิกที่เกิดขึ้นหลังจากบันทึก ส่วนที่ไม่คืนลูกค้า เอเจนซีได้รับตามรอบโอนปกติ (หักคอมมิชชัน)
            </Text>
          </Card>

          <Card title="ข้อมูลติดต่อ (เฉพาะทีม TourDee เห็น)">
            <FormField
              label="เบอร์โทร"
              value={form.phone}
              onChangeText={(v) => set('phone', v)}
              editable={owner}
              keyboardType="phone-pad"
              error={errors.phone}
            />
            <FormField
              label="อีเมล"
              value={form.email}
              onChangeText={(v) => set('email', v)}
              editable={owner}
              keyboardType="email-address"
              autoCapitalize="none"
              error={errors.email}
            />
            {form.commission_rate !== null && (
              <Text style={styles.muted}>
                ค่าคอมมิชชัน {Math.round(form.commission_rate * 1000) / 10}% ต่อการจอง (ตั้งโดย TourDee)
              </Text>
            )}
          </Card>

          <StaffCard agencyId={agencyId} owner={owner} approved={scope.agency.status === 'approved'} />
        </>
      )}
    </AdminScreen>
  );
}

function StaffCard(props: { agencyId: string; owner: boolean; approved: boolean }) {
  const styles = useStyles();
  const [members, setMembers] = useState<AgencyMember[] | null>(null);
  const [invites, setInvites] = useState<AgencyInvite[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);
  const { agencyId, owner } = props;

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      listAgencyMembers(),
      owner ? listAgencyInvites(agencyId) : Promise.resolve({ data: [] as AgencyInvite[], error: null }),
    ]).then(([m, i]) => {
      if (cancelled) return;
      if (m.data === null) setError(m.error);
      else setMembers(m.data);
      if (i.data !== null) setInvites(i.data);
    });
    return () => {
      cancelled = true;
    };
  }, [agencyId, owner, version]);

  const act = async (fn: () => Promise<{ error: string | null }>) => {
    setBusy(true);
    setError(null);
    const res = await fn();
    setBusy(false);
    if (res.error) setError(res.error);
    setVersion((v) => v + 1);
  };

  const share = (code: string) =>
    Share.share({
      message:
        `เชิญร่วมทีมเอเจนซีบน TourDee\n` +
        `1) สมัคร/เข้าสู่ระบบแอป TourDee\n` +
        `2) ไปที่ บัญชี → ขายทัวร์กับ TourDee → “มีรหัสเชิญ”\n` +
        `3) กรอกรหัส ${code} (ใช้ได้ 7 วัน ครั้งเดียว)`,
    }).catch(() => {});

  return (
    <Card
      title={`ทีมงาน (${members?.length ?? '…'})`}
      right={
        owner && props.approved ? (
          <SmallButton title="+ เชิญพนักงาน" variant="lime" disabled={busy} onPress={() => act(createAgencyInvite)} />
        ) : undefined
      }>
      {error && <Banner kind="error">{error}</Banner>}
      <Text style={styles.muted}>
        พนักงานจัดการทัวร์ รอบเดินทาง การจอง และเช็กอินได้ แต่แก้ข้อมูลเอเจนซีและจัดการทีมไม่ได้
      </Text>
      {members?.map((m) => (
        <View key={m.user_id} style={styles.member}>
          <View style={styles.flex}>
            <Text style={styles.strong} numberOfLines={1}>
              {m.email}
              {m.is_me ? ' (คุณ)' : ''}
            </Text>
            <Text style={styles.muted}>
              {m.role === 'owner' ? 'เจ้าของ' : 'พนักงาน'} · เข้าร่วม {formatShortThaiDate(m.joined_at.slice(0, 10))}
            </Text>
          </View>
          {owner && m.role === 'staff' && (
            <SmallButton
              title="นำออก"
              variant="danger"
              confirm="แตะอีกครั้งเพื่อนำออก"
              disabled={busy}
              onPress={() => act(() => removeAgencyMember(m.user_id))}
            />
          )}
        </View>
      ))}

      {owner && invites.length > 0 && (
        <>
          <Text style={styles.label}>รหัสเชิญที่ยังไม่ถูกใช้</Text>
          {invites.map((i) => (
            <View key={i.code} style={styles.member}>
              <View style={styles.flex}>
                <Text style={styles.code} selectable>
                  {i.code}
                </Text>
                <Text style={styles.muted}>หมดอายุ {formatShortThaiDate(i.expires_at.slice(0, 10))} · ใช้ได้ 1 คน</Text>
              </View>
              <SmallButton title="แชร์" onPress={() => share(i.code)} />
              <SmallButton
                title="ยกเลิก"
                variant="danger"
                confirm="ยืนยัน"
                disabled={busy}
                onPress={() => act(() => revokeAgencyInvite(i.code))}
              />
            </View>
          ))}
          <Text style={styles.muted}>
            ส่งรหัสให้พนักงาน ให้เขาเข้าสู่ระบบแล้วไปที่ บัญชี → ขายทัวร์กับ TourDee → “มีรหัสเชิญ”
          </Text>
        </>
      )}
    </Card>
  );
}

const useStyles = makeStyles((C) =>
  StyleSheet.create({
    flex: { flex: 1, minWidth: 0 },
    muted: { fontFamily: Font.regular, fontSize: 13, lineHeight: 20, color: C.muted },
    label: { fontFamily: Font.semi, fontSize: 13, color: C.muted, marginTop: 4 },
    strong: { fontFamily: Font.semi, fontSize: 14, lineHeight: 22, color: C.text },
    line: { fontFamily: Font.regular, fontSize: 14, lineHeight: 22, color: C.body },
    code: { fontFamily: Font.display, fontSize: 20, letterSpacing: 2, color: C.text },
    member: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingVertical: 10,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: C.track,
    },
  }),
);
