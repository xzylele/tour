import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import { AdminScreen, Banner, Card, FormField } from '@/components/admin-ui';
import { PrimaryButton } from '@/components/primary-button';
import { Stars } from '@/components/reviews';
import { Font } from '@/constants/theme';
import { formatThaiDate } from '@/lib/format';
import { submitReview } from '@/lib/reviews-api';
import { useBookings } from '@/store/bookings';
import { useTours } from '@/store/tours';
import { makeStyles } from '@/theme/theme-provider';

const RATING_TEXT = ['', 'ไม่ประทับใจ', 'พอใช้', 'ดี', 'ดีมาก', 'ประทับใจสุด ๆ'];

export default function WriteReview() {
  const styles = useStyles();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { bookings, reviewedIds, markReviewed } = useBookings();
  const { getTour, refresh: refreshTours } = useTours();
  const booking = bookings.find((b) => b.id === id);
  const tour = getTour(booking?.tourId);

  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  if (!booking || !tour) {
    return (
      <AdminScreen title="รีวิวทริป" backTo="/trips">
        <Banner kind="error">ไม่พบการจองนี้</Banner>
      </AdminScreen>
    );
  }

  if (reviewedIds.includes(booking.id)) {
    return (
      <AdminScreen title="รีวิวทริป" backTo="/trips">
        <Banner kind="ok">คุณรีวิวทริปนี้แล้ว ขอบคุณที่แบ่งปันประสบการณ์</Banner>
        <PrimaryButton
          title="ดูรีวิวของทัวร์นี้"
          variant="ink"
          arrow
          onPress={() => router.replace({ pathname: '/tour/[id]', params: { id: tour.id } })}
        />
      </AdminScreen>
    );
  }

  const onSubmit = async () => {
    if (rating < 1) return setError('กรุณาเลือกจำนวนดาว');
    setSaving(true);
    setError(null);
    const res = await submitReview(booking.id, rating, comment.trim());
    setSaving(false);
    if (res.error) return setError(res.error);
    markReviewed(booking.id);
    refreshTours(); // คะแนนเฉลี่ยของทัวร์เปลี่ยน
  };

  return (
    <AdminScreen
      title="รีวิวทริป"
      subtitle={tour.title}
      backTo="/trips"
      footer={
        <PrimaryButton
          title={saving ? 'กำลังส่ง…' : 'ส่งรีวิว'}
          arrow
          height={52}
          disabled={saving}
          onPress={onSubmit}
        />
      }>
      <Card>
        <Text style={styles.title}>{tour.title}</Text>
        <Text style={styles.muted}>
          เดินทาง {formatThaiDate(booking.departure)}
          {tour.agency ? ` · จัดโดย ${tour.agency.name}` : ''}
        </Text>
      </Card>

      {error && <Banner kind="error">{error}</Banner>}

      <Card title="ให้คะแนนทริปนี้">
        <Stars value={rating} size={34} onChange={setRating} />
        <Text style={styles.ratingText}>{RATING_TEXT[rating] || 'แตะดาวเพื่อให้คะแนน'}</Text>
      </Card>

      <Card title="เล่าประสบการณ์ (ไม่บังคับ)">
        <FormField
          label="ความคิดเห็น"
          value={comment}
          onChangeText={setComment}
          multiline
          maxLength={1000}
          placeholder="ไกด์ อาหาร ที่พัก การเดินทาง เป็นอย่างไรบ้าง"
          hint={`${comment.length}/1000 · ชื่อของคุณจะแสดงแบบย่อ เช่น สมชาย ใ.`}
        />
      </Card>
    </AdminScreen>
  );
}

const useStyles = makeStyles((C) =>
  StyleSheet.create({
    title: { fontFamily: Font.displaySemi, fontSize: 17, lineHeight: 26, color: C.text },
    muted: { fontFamily: Font.regular, fontSize: 13, lineHeight: 20, color: C.muted },
    ratingText: { fontFamily: Font.semi, fontSize: 15, color: C.text },
  }),
);
