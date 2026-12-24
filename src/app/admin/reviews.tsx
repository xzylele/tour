import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { AdminScreen, Banner, Card, ChipGroup, FormField, SmallButton } from '@/components/admin-ui';
import { PhotoStrip } from '@/components/review-photos';
import { ReviewReply, Stars } from '@/components/reviews';
import { ADMIN } from '@/constants/routes';
import { Font } from '@/constants/theme';
import { useBackOffice } from '@/hooks/use-back-office';
import { formatShortThaiDate } from '@/lib/format';
import {
  listManagedReviews,
  listOpenReports,
  moderateReview,
  REPORT_REASON_LABEL,
  replyReview,
  type ManagedReview,
  type OpenReport,
} from '@/lib/reviews-api';
import { useTours } from '@/store/tours';
import { makeStyles } from '@/theme/theme-provider';

const FILTERS = ['reported', 'unreplied', 'all', 'hidden'] as const;
type Filter = (typeof FILTERS)[number];
const FILTER_LABEL: Record<Filter, string> = {
  reported: 'ถูกรายงาน',
  unreplied: 'ยังไม่ตอบ',
  all: 'ทั้งหมด',
  hidden: 'ซ่อนแล้ว',
};

// รีวิวลูกค้า: เอเจนซีอ่านและตอบรีวิวของตัวเอง, ผู้ดูแลจัดการรีวิวที่ถูกรายงาน (ซ่อน / ไม่ผิด / แสดงอีกครั้ง)
export default function ReviewsAdminScreen() {
  const styles = useStyles();
  const scope = useBackOffice();
  const platform = scope.mode === 'platform';
  const { getTour } = useTours();
  const [filter, setFilter] = useState<Filter>(platform ? 'reported' : 'unreplied');
  const [reviews, setReviews] = useState<ManagedReview[] | null>(null);
  const [reports, setReports] = useState<OpenReport[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const reload = () => setVersion((v) => v + 1);

  useEffect(() => {
    if (scope.mode === 'none') return;
    let cancelled = false;
    Promise.all([listManagedReviews(scope.agencyId), platform ? listOpenReports() : Promise.resolve(null)]).then(
      ([rv, rp]) => {
        if (cancelled) return;
        if (rv.data === null) {
          setError(rv.error);
          setReviews([]);
          return;
        }
        setError(rp && rp.data === null ? rp.error : null);
        setReviews(rv.data);
        setReports(rp?.data ?? []);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [scope.mode, scope.agencyId, platform, version]);

  const reportsOf = (id: string) => reports.filter((r) => r.review_id === id);
  const options = platform ? FILTERS : FILTERS.filter((f) => f !== 'reported');
  const list = (reviews ?? []).filter((r) => {
    if (filter === 'reported') return reportsOf(r.id).length > 0;
    if (filter === 'unreplied') return !r.reply && !r.hidden;
    if (filter === 'hidden') return !!r.hidden;
    return true;
  });
  const count = (f: Filter) =>
    (reviews ?? []).filter((r) =>
      f === 'reported' ? reportsOf(r.id).length > 0 : f === 'unreplied' ? !r.reply && !r.hidden : f === 'hidden' ? !!r.hidden : true,
    ).length;

  return (
    <AdminScreen
      title="รีวิวลูกค้า"
      subtitle={platform ? 'รีวิวที่ถูกรายงานและการซ่อนรีวิว' : 'ตอบกลับรีวิวเพื่อสร้างความเชื่อมั่น คำตอบแสดงใต้รีวิวทุกคนเห็น'}
      backTo={ADMIN}>
      <ChipGroup options={options} value={filter} onChange={setFilter} label={(f) => `${FILTER_LABEL[f]} (${count(f)})`} />
      {error && <Banner kind="error">{error}</Banner>}
      {reviews === null && <Text style={styles.muted}>กำลังโหลด…</Text>}
      {reviews !== null && !error && list.length === 0 && (
        <Text style={styles.muted}>
          {filter === 'reported' ? 'ไม่มีรีวิวที่รอตรวจสอบ' : filter === 'unreplied' ? 'ตอบครบทุกรีวิวแล้ว' : 'ยังไม่มีรีวิว'}
        </Text>
      )}
      {list.map((r) => (
        <ReviewCard
          key={r.id}
          review={r}
          tourTitle={getTour(r.tour_id)?.title ?? r.tour_id}
          reports={reportsOf(r.id)}
          platform={platform}
          canReply={platform || scope.canEdit}
          onChanged={reload}
        />
      ))}
    </AdminScreen>
  );
}

function ReviewCard(props: {
  review: ManagedReview;
  tourTitle: string;
  reports: OpenReport[];
  platform: boolean;
  canReply: boolean;
  onChanged: () => void;
}) {
  const styles = useStyles();
  const r = props.review;
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(r.reply ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (fn: () => Promise<{ error: string | null }>) => {
    setBusy(true);
    setError(null);
    const res = await fn();
    setBusy(false);
    if (res.error) setError(res.error);
    else {
      setEditing(false);
      props.onChanged();
    }
  };

  return (
    <Card title={props.tourTitle} right={r.hidden ? <Text style={styles.hiddenTag}>ซ่อนอยู่</Text> : undefined}>
      <View style={styles.head}>
        <Text style={styles.name}>{r.reviewer_name}</Text>
        <Text style={styles.muted}>{formatShortThaiDate(r.created_at.slice(0, 10))}</Text>
      </View>
      <Stars value={r.rating} size={14} />
      {r.comment ? <Text style={styles.comment}>{r.comment}</Text> : <Text style={styles.muted}>(ให้คะแนนอย่างเดียว)</Text>}
      {r.photos && r.photos.length > 0 ? <PhotoStrip photos={r.photos.map((path) => ({ path }))} /> : null}

      {props.reports.length > 0 && (
        <View style={styles.reports}>
          <Text style={styles.reportsTitle}>ถูกรายงาน {props.reports.length} ครั้ง</Text>
          {props.reports.map((p) => (
            <Text key={p.id} style={styles.reportLine}>
              • {REPORT_REASON_LABEL[p.reason] ?? p.reason}
              {p.note ? `: ${p.note}` : ''}
            </Text>
          ))}
        </View>
      )}

      {r.reply && !editing ? <ReviewReply reply={r.reply} at={r.replied_at} /> : null}

      {editing && (
        <FormField
          label="คำตอบของคุณ"
          value={text}
          onChangeText={setText}
          multiline
          maxLength={1000}
          hint="ลูกค้าที่เขียนรีวิวจะได้รับแจ้งเตือนเมื่อคุณตอบครั้งแรก"
        />
      )}
      {error && <Banner kind="error">{error}</Banner>}

      <View style={styles.actions}>
        {props.canReply && !r.hidden && !editing && (
          <SmallButton title={r.reply ? 'แก้คำตอบ' : 'ตอบกลับ'} variant={r.reply ? 'muted' : 'marigold'} onPress={() => setEditing(true)} />
        )}
        {editing && (
          <>
            <SmallButton title="ยกเลิก" onPress={() => setEditing(false)} disabled={busy} />
            {r.reply && (
              <SmallButton
                title="ลบคำตอบ"
                variant="danger"
                confirm="แตะอีกครั้งเพื่อลบ"
                disabled={busy}
                onPress={() => run(() => replyReview(r.id, ''))}
              />
            )}
            <SmallButton
              title={busy ? 'กำลังบันทึก…' : 'บันทึกคำตอบ'}
              variant="marigold"
              disabled={busy || text.trim() === ''}
              onPress={() => run(() => replyReview(r.id, text))}
            />
          </>
        )}
        {props.platform && !editing && props.reports.length > 0 && !r.hidden && (
          <>
            <SmallButton title="ไม่ผิดกฎ" disabled={busy} onPress={() => run(() => moderateReview(r.id, 'dismiss'))} />
            <SmallButton
              title="ซ่อนรีวิว"
              variant="danger"
              confirm="แตะอีกครั้งเพื่อซ่อน"
              disabled={busy}
              onPress={() => run(() => moderateReview(r.id, 'remove'))}
            />
          </>
        )}
        {props.platform && !editing && !r.hidden && (r.photos?.length ?? 0) > 0 && (
          <SmallButton
            title="เอารูปออก"
            variant="danger"
            confirm="แตะอีกครั้งเพื่อเอารูปออก"
            disabled={busy}
            onPress={() => run(() => moderateReview(r.id, 'remove_photos'))}
          />
        )}
        {props.platform && !editing && r.hidden && (
          <SmallButton title="แสดงอีกครั้ง" disabled={busy} onPress={() => run(() => moderateReview(r.id, 'restore'))} />
        )}
        {props.platform && !editing && !r.hidden && props.reports.length === 0 && (
          <SmallButton
            title="ซ่อนรีวิว"
            variant="danger"
            confirm="แตะอีกครั้งเพื่อซ่อน"
            disabled={busy}
            onPress={() => run(() => moderateReview(r.id, 'remove'))}
          />
        )}
      </View>
      {r.hidden && (
        <Text style={styles.muted}>
          รีวิวที่ซ่อนไม่แสดงต่อสาธารณะและไม่นับในคะแนนทัวร์ (ผู้เขียน เอเจนซี และผู้ดูแลยังเห็น)
        </Text>
      )}
    </Card>
  );
}

const useStyles = makeStyles((C) =>
  StyleSheet.create({
    muted: { fontFamily: Font.regular, fontSize: 13, lineHeight: 20, color: C.muted },
    head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 },
    name: { fontFamily: Font.semi, fontSize: 14, color: C.text },
    comment: { fontFamily: Font.regular, fontSize: 14, lineHeight: 22, color: C.body },
    reports: { gap: 2, padding: 12, borderRadius: 14, backgroundColor: C.warningBg },
    reportsTitle: { fontFamily: Font.semi, fontSize: 13, color: C.warningFg },
    reportLine: { fontFamily: Font.regular, fontSize: 13, lineHeight: 20, color: C.warningFg },
    actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'flex-end' },
    hiddenTag: {
      fontFamily: Font.semi,
      fontSize: 12,
      color: C.cancelFg,
      backgroundColor: C.cancelBg,
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 999,
      overflow: 'hidden',
    },
  }),
);
