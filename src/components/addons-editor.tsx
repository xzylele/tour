import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Banner, Card, ChipGroup, FormField, SmallButton } from '@/components/admin-ui';
import { Font } from '@/constants/theme';
import {
  ADDON_UNIT_LABEL,
  MAX_ADDONS,
  deleteAddon,
  listTourAddonsAdmin,
  saveAddon,
  type AddonUnit,
  type TourAddon,
} from '@/lib/addons';
import { formatBaht } from '@/lib/format';
import { makeStyles } from '@/theme/theme-provider';

const UNITS = ['person', 'booking'] as const;
const EXAMPLES = 'เช่น รถรับส่งจากโรงแรม (ต่อคน), พักเดี่ยว (ต่อคน), ประกันเพิ่ม, เช่าอุปกรณ์ดำน้ำ';

type Draft = { id?: string; title: string; description: string; price: string; unit: AddonUnit; active: boolean };
const EMPTY: Draft = { title: '', description: '', price: '', unit: 'person', active: true };

/** หลังบ้าน: บริการเสริมของทัวร์ (ลูกค้าเลือกได้ตอนจอง) */
export function AddonsCard({ tourId }: { tourId: string }) {
  const styles = useStyles();
  const [items, setItems] = useState<TourAddon[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const res = await listTourAddonsAdmin(tourId);
    setError(res.error);
    setItems(res.data ?? []);
  }, [tourId]);

  useEffect(() => {
    let cancelled = false;
    listTourAddonsAdmin(tourId).then((res) => {
      if (cancelled) return;
      setError(res.error);
      setItems(res.data ?? []);
    });
    return () => {
      cancelled = true;
    };
  }, [tourId]);

  const save = async () => {
    if (!draft) return;
    setFormError(null);
    const price = Number(draft.price);
    if (draft.title.trim().length < 2) return setFormError('ใส่ชื่อบริการอย่างน้อย 2 ตัวอักษร');
    if (!/^\d{1,6}$/.test(draft.price) || price > 100000) return setFormError('ราคาต้องเป็นตัวเลข 0-100,000');
    setBusy(true);
    const res = await saveAddon({
      id: draft.id,
      tourId,
      title: draft.title.trim(),
      description: draft.description.trim(),
      price,
      unit: draft.unit,
      active: draft.active,
    });
    setBusy(false);
    if (res.error) return setFormError(res.error);
    setDraft(null);
    load();
  };

  const toggle = async (a: TourAddon) => {
    setBusy(true);
    const res = await saveAddon({
      id: a.id,
      tourId,
      title: a.title,
      description: a.description,
      price: a.price,
      unit: a.unit,
      active: !a.is_active,
    });
    setBusy(false);
    if (res.error) setError(res.error);
    load();
  };

  const remove = async (a: TourAddon) => {
    setBusy(true);
    const res = await deleteAddon(a.id);
    setBusy(false);
    if (res.error) setError(res.error);
    load();
  };

  const full = (items?.length ?? 0) >= MAX_ADDONS;

  return (
    <Card
      title="บริการเสริม"
      right={
        !draft && !full ? (
          <SmallButton title="+ เพิ่ม" variant="marigold" disabled={items === null} onPress={() => setDraft({ ...EMPTY })} />
        ) : undefined
      }>
      <Text style={styles.muted}>
        ลูกค้าติ๊กเพิ่มได้ตอนจอง {EXAMPLES} ราคาไม่ร่วมดีลไฟไหม้และโค้ดส่วนลด
      </Text>
      {error && <Banner kind="error">{error}</Banner>}
      {items === null && <Text style={styles.muted}>กำลังโหลด…</Text>}
      {items?.length === 0 && !draft && <Text style={styles.muted}>ยังไม่มีบริการเสริม</Text>}

      {items?.map((a) =>
        draft?.id === a.id ? null : (
          <View key={a.id} style={[styles.item, !a.is_active && styles.itemOff]}>
            <View style={styles.flex}>
              <Text style={styles.title}>
                {a.title} · {formatBaht(a.price)} {ADDON_UNIT_LABEL[a.unit]}
              </Text>
              {a.description ? <Text style={styles.muted}>{a.description}</Text> : null}
              {!a.is_active && <Text style={styles.off}>ปิดขายอยู่ ลูกค้าไม่เห็น</Text>}
            </View>
            <View style={styles.btns}>
              <SmallButton
                title="แก้ไข"
                disabled={busy || !!draft}
                onPress={() =>
                  setDraft({
                    id: a.id,
                    title: a.title,
                    description: a.description,
                    price: String(a.price),
                    unit: a.unit,
                    active: a.is_active,
                  })
                }
              />
              <SmallButton title={a.is_active ? 'ปิดขาย' : 'เปิดขาย'} disabled={busy} onPress={() => toggle(a)} />
              <SmallButton title="ลบ" variant="danger" confirm="แตะอีกครั้งเพื่อลบ" disabled={busy} onPress={() => remove(a)} />
            </View>
          </View>
        ),
      )}

      {draft && (
        <View style={styles.form}>
          {formError && <Banner kind="error">{formError}</Banner>}
          <FormField
            label="ชื่อบริการ"
            value={draft.title}
            onChangeText={(v) => setDraft({ ...draft, title: v })}
            placeholder="เช่น รถรับส่งจากโรงแรมในตัวเมือง"
            maxLength={60}
          />
          <FormField
            label="คำอธิบาย (ไม่บังคับ)"
            value={draft.description}
            onChangeText={(v) => setDraft({ ...draft, description: v })}
            placeholder="เช่น รับ 07:00 เฉพาะโรงแรมในตัวเมือง"
            maxLength={120}
          />
          <FormField
            label="ราคา (บาท)"
            value={draft.price}
            onChangeText={(v) => setDraft({ ...draft, price: v.replace(/\D/g, '').slice(0, 6) })}
            keyboardType="number-pad"
            placeholder="300"
          />
          <Text style={styles.label}>คิดราคา</Text>
          <ChipGroup
            options={UNITS}
            value={draft.unit}
            onChange={(u) => setDraft({ ...draft, unit: u })}
            label={(u) => (u === 'person' ? 'ต่อคน (ลูกค้าเลือกจำนวนคน)' : 'ครั้งเดียวต่อการจอง')}
          />
          <View style={styles.btns}>
            <SmallButton title={busy ? 'กำลังบันทึก…' : 'บันทึก'} variant="marigold" disabled={busy} onPress={save} />
            <SmallButton
              title="ยกเลิก"
              disabled={busy}
              onPress={() => {
                setDraft(null);
                setFormError(null);
              }}
            />
          </View>
        </View>
      )}
      {full && !draft && <Text style={styles.muted}>ครบ {MAX_ADDONS} รายการแล้ว ลบหรือแก้รายการเดิมแทน</Text>}
    </Card>
  );
}

const useStyles = makeStyles((C) =>
  StyleSheet.create({
    flex: { flex: 1, minWidth: 0 },
    muted: { fontFamily: Font.regular, fontSize: 13, lineHeight: 20, color: C.muted },
    off: { fontFamily: Font.medium, fontSize: 12, color: C.warningFg },
    label: { fontFamily: Font.semi, fontSize: 13, color: C.muted },
    item: { gap: 8, padding: 12, borderRadius: 18, backgroundColor: C.surfaceMuted },
    itemOff: { opacity: 0.7 },
    title: { fontFamily: Font.semi, fontSize: 15, color: C.text },
    btns: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    form: { gap: 10, padding: 12, borderRadius: 18, backgroundColor: C.surfaceMuted },
  }),
);
