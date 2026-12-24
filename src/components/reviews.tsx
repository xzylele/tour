import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Icon } from '@/components/icon';
import { PhotoStrip } from '@/components/review-photos';
import { Font } from '@/constants/theme';
import { formatShortThaiDate } from '@/lib/format';
import {
  REPORT_REASON_LABEL,
  REPORT_REASONS,
  reportReview,
  type ReportReason,
  type Review,
} from '@/lib/reviews-api';
import { useAuth } from '@/store/auth';
import { makeStyles, useColors } from '@/theme/theme-provider';

/** ดาว 5 ดวง (แสดงผลอย่างเดียว หรือกดเลือกได้เมื่อมี onChange) */
export function Stars({
  value,
  size = 16,
  onChange,
}: {
  value: number;
  size?: number;
  onChange?: (v: number) => void;
}) {
  const styles = useStyles();
  const C = useColors();
  return (
    <View
      style={styles.stars}
      accessibilityRole={onChange ? 'radiogroup' : 'image'}
      accessibilityLabel={onChange ? 'ให้คะแนน' : `${value} จาก 5 ดาว`}>
      {[1, 2, 3, 4, 5].map((n) => {
        const on = n <= Math.round(value);
        const star = (
          <Icon name="star" size={size} color={on ? C.marigoldDot : C.track} filled={on} strokeWidth={1.6} />
        );
        return onChange ? (
          <Pressable
            key={n}
            accessibilityRole="radio"
            accessibilityState={{ selected: n === value }}
            accessibilityLabel={`${n} ดาว`}
            onPress={() => onChange(n)}
            hitSlop={4}
            style={styles.starBtn}>
            {star}
          </Pressable>
        ) : (
          <View key={n}>{star}</View>
        );
      })}
    </View>
  );
}

/** คำตอบจากเอเจนซีใต้รีวิว */
export function ReviewReply({ reply, at, agencyName }: { reply: string; at?: string | null; agencyName?: string }) {
  const styles = useStyles();
  return (
    <View style={styles.reply}>
      <Text style={styles.replyHead}>
        ตอบกลับจาก{agencyName ? ` ${agencyName}` : 'เอเจนซี'}
        {at ? ` · ${formatShortThaiDate(at.slice(0, 10))}` : ''}
      </Text>
      <Text style={styles.replyText}>{reply}</Text>
    </View>
  );
}

export function ReviewItem({
  review,
  tourTitle,
  agencyName,
}: {
  review: Review;
  tourTitle?: string;
  agencyName?: string;
}) {
  const styles = useStyles();
  const { configured, user } = useAuth();
  const [reporting, setReporting] = useState(false);
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const canReport = configured && !!user && msg?.ok !== true;

  const onSubmit = async () => {
    if (!reason || busy) return;
    setBusy(true);
    const res = await reportReview(review.id, reason, note);
    setBusy(false);
    if (res.data === null) setMsg({ ok: false, text: res.error });
    else {
      setMsg({ ok: true, text: 'ส่งรายงานแล้ว ทีมงานจะตรวจสอบรีวิวนี้' });
      setReporting(false);
    }
  };

  return (
    <View style={styles.item}>
      <View style={styles.head}>
        <Text style={styles.name}>{review.reviewer_name}</Text>
        <Text style={styles.date}>{formatShortThaiDate(review.created_at.slice(0, 10))}</Text>
      </View>
      <Stars value={review.rating} size={14} />
      {tourTitle ? <Text style={styles.tour}>{tourTitle}</Text> : null}
      {review.comment ? <Text style={styles.comment}>{review.comment}</Text> : null}
      {review.photos && review.photos.length > 0 ? (
        <View style={styles.photos}>
          <PhotoStrip photos={review.photos.map((path) => ({ path, caption: review.reviewer_name }))} />
        </View>
      ) : null}
      {review.reply ? <ReviewReply reply={review.reply} at={review.replied_at} agencyName={agencyName} /> : null}

      {canReport && !reporting && (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            setReporting(true);
            setMsg(null);
          }}
          hitSlop={8}
          style={styles.reportLink}>
          <Text style={styles.reportLinkText}>รายงานรีวิวนี้</Text>
        </Pressable>
      )}

      {reporting && (
        <View style={styles.reportBox}>
          <Text style={styles.reportTitle}>รีวิวนี้ไม่เหมาะสมเพราะ</Text>
          <View style={styles.reasons}>
            {REPORT_REASONS.filter((r) => r !== 'bad_photo' || (review.photos?.length ?? 0) > 0).map((r) => {
              const on = reason === r;
              return (
                <Pressable
                  key={r}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  onPress={() => setReason(r)}
                  style={[styles.reason, on && styles.reasonOn]}>
                  <Text style={[styles.reasonText, on && styles.reasonTextOn]}>{REPORT_REASON_LABEL[r]}</Text>
                </Pressable>
              );
            })}
          </View>
          <TextInput
            value={note}
            onChangeText={setNote}
            placeholder="รายละเอียดเพิ่มเติม (ไม่บังคับ)"
            placeholderTextColor={styles.placeholder.color}
            maxLength={500}
            multiline
            style={styles.note}
          />
          <View style={styles.reportActions}>
            <Pressable accessibilityRole="button" onPress={() => setReporting(false)} style={styles.btnMuted}>
              <Text style={styles.btnMutedText}>ยกเลิก</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: !reason || busy }}
              disabled={!reason || busy}
              onPress={onSubmit}
              style={[styles.btn, (!reason || busy) && styles.btnDisabled]}>
              <Text style={styles.btnText}>{busy ? 'กำลังส่ง…' : 'ส่งรายงาน'}</Text>
            </Pressable>
          </View>
        </View>
      )}
      {msg ? <Text style={msg.ok ? styles.msgOk : styles.msgErr}>{msg.text}</Text> : null}
    </View>
  );
}

const useStyles = makeStyles((C) =>
  StyleSheet.create({
    stars: { flexDirection: 'row', gap: 2 },
    starBtn: { padding: 4 },
    item: { gap: 4, padding: 14, borderRadius: 20, backgroundColor: C.surface },
    head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 },
    name: { fontFamily: Font.semi, fontSize: 14, color: C.text },
    date: { fontFamily: Font.regular, fontSize: 12, color: C.muted },
    tour: { fontFamily: Font.medium, fontSize: 12, color: C.muted },
    comment: { fontFamily: Font.regular, fontSize: 14, lineHeight: 22, color: C.body },
    photos: { marginTop: 6 },
    reply: { marginTop: 6, padding: 12, borderRadius: 14, backgroundColor: C.surfaceMuted, gap: 2 },
    replyHead: { fontFamily: Font.semi, fontSize: 12, color: C.muted },
    replyText: { fontFamily: Font.regular, fontSize: 14, lineHeight: 22, color: C.body },
    reportLink: { alignSelf: 'flex-start', marginTop: 4, paddingVertical: 4 },
    reportLinkText: { fontFamily: Font.medium, fontSize: 12, color: C.muted, textDecorationLine: 'underline' },
    reportBox: { marginTop: 6, gap: 8, padding: 12, borderRadius: 14, backgroundColor: C.surfaceMuted },
    reportTitle: { fontFamily: Font.semi, fontSize: 13, color: C.text },
    reasons: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    reason: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, backgroundColor: C.surface },
    reasonOn: { backgroundColor: C.selectedBg },
    reasonText: { fontFamily: Font.medium, fontSize: 13, color: C.text },
    reasonTextOn: { color: C.selectedFg },
    placeholder: { color: C.placeholder },
    note: {
      minHeight: 60,
      borderRadius: 12,
      backgroundColor: C.surface,
      padding: 10,
      fontFamily: Font.regular,
      fontSize: 14,
      color: C.text,
      textAlignVertical: 'top',
    },
    reportActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8 },
    btn: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 999, backgroundColor: C.marigold },
    btnDisabled: { opacity: 0.5 },
    btnText: { fontFamily: Font.semi, fontSize: 13, color: C.onMarigold },
    btnMuted: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 999, backgroundColor: C.surface },
    btnMutedText: { fontFamily: Font.semi, fontSize: 13, color: C.text },
    msgOk: { fontFamily: Font.medium, fontSize: 12, color: C.successFg },
    msgErr: { fontFamily: Font.medium, fontSize: 12, color: C.danger },
  }),
);
