import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import { AdminScreen, Banner, Card, FormField } from '@/components/admin-ui';
import { PrimaryButton } from '@/components/primary-button';
import { ADMIN, HOME } from '@/constants/routes';
import { Font } from '@/constants/theme';
import { acceptAgencyInvite, applyAgency } from '@/lib/admin-api';
import { useAuth, type AgencyStatus } from '@/store/auth';
import { makeStyles } from '@/theme/theme-provider';

const STATUS_TEXT: Record<AgencyStatus, { title: string; body: string }> = {
  pending: {
    title: 'รอการอนุมัติ',
    body: 'ทีม TourDee กำลังตรวจสอบข้อมูลและใบอนุญาตของคุณ ระหว่างนี้เข้าหลังบ้านได้ แต่ยังเพิ่มทัวร์ไม่ได้',
  },
  approved: { title: 'อนุมัติแล้ว', body: 'เพิ่มทัวร์และรอบเดินทางในหลังบ้านได้เลย' },
  rejected: { title: 'ไม่ผ่านการอนุมัติ', body: 'กรุณาติดต่อทีม TourDee เพื่อสอบถามรายละเอียด' },
  suspended: {
    title: 'ถูกระงับชั่วคราว',
    body: 'ทัวร์ของคุณถูกซ่อนจากแอปชั่วคราว กรุณาติดต่อทีม TourDee',
  },
};

type Form = { name: string; description: string; phone: string; email: string; licenseNo: string };

export default function AgencyApply() {
  const styles = useStyles();
  const { configured, user, agency, adminLoading, refreshRoles } = useAuth();
  const [form, setForm] = useState<Form>({
    name: '',
    description: '',
    phone: '',
    email: user?.email ?? '',
    licenseNo: '',
  });
  const [errors, setErrors] = useState<Partial<Record<keyof Form, string>>>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [mode, setMode] = useState<'apply' | 'invite'>('apply');
  const [code, setCode] = useState('');

  const onJoin = async () => {
    if (!/^[A-Z0-9]{8}$/.test(code.trim().toUpperCase())) return setError('รหัสเชิญมี 8 ตัว (ตัวอักษรและตัวเลข)');
    setSaving(true);
    setError(null);
    const res = await acceptAgencyInvite(code);
    setSaving(false);
    if (res.data === null) return setError(res.error);
    refreshRoles();
  };

  const set = (key: keyof Form, value: string) => setForm((f) => ({ ...f, [key]: value }));

  const onSubmit = async () => {
    const e: Partial<Record<keyof Form, string>> = {};
    if (form.name.trim().length < 2) e.name = 'กรุณากรอกชื่อบริษัท / เอเจนซี';
    if (!/^0\d{8,9}$/.test(form.phone.trim())) e.phone = 'เบอร์โทร 9-10 หลัก ขึ้นต้นด้วย 0';
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) e.email = 'กรุณากรอกอีเมลให้ถูกต้อง';
    if (form.licenseNo.trim().length < 3) e.licenseNo = 'กรุณากรอกเลขที่ใบอนุญาต เช่น 11/12345';
    setErrors(e);
    if (Object.keys(e).length > 0) return;

    setSaving(true);
    setError(null);
    const res = await applyAgency({
      name: form.name.trim(),
      description: form.description.trim(),
      phone: form.phone.trim(),
      email: form.email.trim(),
      licenseNo: form.licenseNo.trim(),
    });
    setSaving(false);
    if (res.error) return setError(res.error);
    refreshRoles();
  };

  if (!configured || !user) {
    return (
      <AdminScreen title="ขายทัวร์กับ TourDee" backTo={HOME}>
        <Card>
          <Text style={styles.body}>เข้าสู่ระบบหรือสมัครสมาชิกก่อน แล้วกลับมาสมัครเป็นเอเจนซีที่หน้านี้</Text>
          <PrimaryButton
            title="เข้าสู่ระบบ / สมัครสมาชิก"
            variant="ink"
            arrow
            disabled={!configured}
            onPress={() => router.push('/login')}
          />
        </Card>
      </AdminScreen>
    );
  }

  if (adminLoading) {
    return (
      <AdminScreen title="ขายทัวร์กับ TourDee" backTo={HOME}>
        <Text style={styles.muted}>กำลังโหลด…</Text>
      </AdminScreen>
    );
  }

  if (agency) {
    const s = STATUS_TEXT[agency.status];
    return (
      <AdminScreen title={agency.name} subtitle="บัญชีเอเจนซี" backTo={HOME}>
        <Banner kind={agency.status === 'approved' ? 'ok' : agency.status === 'pending' ? 'warn' : 'error'}>
          {s.title}
        </Banner>
        <Card>
          <Text style={styles.body}>{s.body}</Text>
          <PrimaryButton title="ไปหลังบ้านเอเจนซี" variant="ink" arrow onPress={() => router.push(ADMIN)} />
        </Card>
      </AdminScreen>
    );
  }

  const switcher = (
    <Card>
      <Text style={styles.body}>
        {mode === 'apply' ? 'เป็นพนักงานของเอเจนซีที่อยู่บน TourDee แล้ว?' : 'ต้องการเปิดเอเจนซีใหม่?'}
      </Text>
      <PrimaryButton
        title={mode === 'apply' ? 'มีรหัสเชิญ · เข้าร่วมทีม' : 'สมัครเป็นเอเจนซีใหม่'}
        variant="muted"
        height={48}
        onPress={() => {
          setError(null);
          setMode(mode === 'apply' ? 'invite' : 'apply');
        }}
      />
    </Card>
  );

  if (mode === 'invite') {
    return (
      <AdminScreen
        title="เข้าร่วมทีมเอเจนซี"
        subtitle="ใช้รหัสเชิญจากเจ้าของเอเจนซี"
        backTo={HOME}
        footer={
          <PrimaryButton
            title={saving ? 'กำลังตรวจสอบ…' : 'เข้าร่วมทีม'}
            arrow
            height={52}
            disabled={saving}
            onPress={onJoin}
          />
        }>
        {error && <Banner kind="error">{error}</Banner>}
        <Card title="รหัสเชิญ">
          <FormField
            label="รหัส 8 ตัว"
            value={code}
            onChangeText={(v) => setCode(v.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
            placeholder="เช่น 7F3A9C2B"
            autoCapitalize="characters"
            autoCorrect={false}
            maxLength={8}
            onSubmitEditing={onJoin}
          />
          <Text style={styles.muted}>
            เข้าร่วมแล้วจะเป็นพนักงาน จัดการทัวร์ การจอง และเช็กอินของเอเจนซีนั้นได้ (1 บัญชีอยู่ได้ 1 เอเจนซี)
          </Text>
        </Card>
        {switcher}
      </AdminScreen>
    );
  }

  return (
    <AdminScreen
      title="ขายทัวร์กับ TourDee"
      subtitle="สมัครเป็นเอเจนซีพาร์ตเนอร์"
      backTo={HOME}
      footer={
        <PrimaryButton
          title={saving ? 'กำลังส่ง…' : 'ส่งใบสมัคร'}
          arrow
          height={52}
          disabled={saving}
          onPress={onSubmit}
        />
      }>
      <Card title="ทำงานอย่างไร">
        <Text style={styles.body}>1. ส่งข้อมูลบริษัทและเลขที่ใบอนุญาตประกอบธุรกิจนำเที่ยว</Text>
        <Text style={styles.body}>2. ทีม TourDee ตรวจสอบและอนุมัติ</Text>
        <Text style={styles.body}>3. เพิ่มทัวร์และรอบเดินทางในหลังบ้าน ลูกค้าจองและจ่ายเงินผ่าน TourDee</Text>
        <Text style={styles.body}>4. TourDee หักค่าคอมมิชชันแล้วโอนยอดที่เหลือให้คุณ</Text>
      </Card>

      {error && <Banner kind="error">{error}</Banner>}

      <Card title="ข้อมูลเอเจนซี">
        <FormField
          label="ชื่อบริษัท / เอเจนซี (ลูกค้าเห็น)"
          value={form.name}
          onChangeText={(v) => set('name', v)}
          error={errors.name}
        />
        <FormField
          label="แนะนำเอเจนซีสั้น ๆ (ไม่บังคับ)"
          value={form.description}
          onChangeText={(v) => set('description', v)}
          multiline
        />
        <FormField
          label="เลขที่ใบอนุญาตประกอบธุรกิจนำเที่ยว (ททท.)"
          value={form.licenseNo}
          onChangeText={(v) => set('licenseNo', v)}
          placeholder="11/12345"
          autoCapitalize="characters"
          error={errors.licenseNo}
        />
      </Card>

      <Card title="ช่องทางติดต่อ (เห็นเฉพาะทีม TourDee)">
        <FormField
          label="เบอร์โทร"
          value={form.phone}
          onChangeText={(v) => set('phone', v.replace(/\D/g, ''))}
          keyboardType="phone-pad"
          maxLength={10}
          error={errors.phone}
        />
        <FormField
          label="อีเมล"
          value={form.email}
          onChangeText={(v) => set('email', v)}
          keyboardType="email-address"
          autoCapitalize="none"
          error={errors.email}
        />
      </Card>
      {switcher}
    </AdminScreen>
  );
}

const useStyles = makeStyles((C) =>
  StyleSheet.create({
    body: { fontFamily: Font.regular, fontSize: 14, lineHeight: 22, color: C.text },
    muted: { fontFamily: Font.regular, fontSize: 13, lineHeight: 20, color: C.muted },
  }),
);
