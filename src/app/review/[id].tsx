import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AdminScreen, Banner, Card, FormField } from '@/components/admin-ui';
import { Icon } from '@/components/icon';
import { PrimaryButton } from '@/components/primary-button';
import { Stars } from '@/components/reviews';
import { Font } from '@/constants/theme';
import { formatThaiDate } from '@/lib/format';
import { discardReviewPhotos, MAX_REVIEW_PHOTOS, uploadReviewPhoto } from '@/lib/review-photos';
import { submitReview } from '@/lib/reviews-api';
import { supabaseConfigured } from '@/lib/supabase';
import { useAuth } from '@/store/auth';
import { useBookings } from '@/store/bookings';
import { useTours } from '@/store/tours';
import { makeStyles, useColors } from '@/theme/theme-provider';

/** รูปที่เลือก: uri ในเครื่องไว้แสดงทันที, path หลังอัปโหลดเสร็จ */
type Photo = { key: string; uri: string; path: string | null; error?: string };

const RATING_TEXT = ['', 'ไม่ประทับใจ', 'พอใช้', 'ดี', 'ดีมาก', 'ประทับใจสุด ๆ'];

export default function WriteReview() {
  const styles = useStyles();
  const C = useColors();
  const { user } = useAuth();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { bookings, reviewedIds, markReviewed } = useBookings();
  const { getTour, refresh: refreshTours } = useTours();
  const booking = bookings.find((b) => b.id === id);
  const tour = getTour(booking?.tourId);

  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [photos, setPhotos] = useState<Photo[]>([]);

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

  const uploading = photos.some((p) => !p.path && !p.error);
  const canAddPhotos = supabaseConfigured && !!user && photos.length < MAX_REVIEW_PHOTOS;

  const addPhotos = async () => {
    if (!user) return;
    setError(null);
    const left = MAX_REVIEW_PHOTOS - photos.length;
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      selectionLimit: left,
      quality: 0.7,
      base64: true,
    });
    if (res.canceled || res.assets.length === 0) return;
    const picked = res.assets.slice(0, left).map((a, i) => ({ asset: a, key: `${Date.now()}-${i}` }));
    setPhotos((list) => [...list, ...picked.map(({ asset, key }) => ({ key, uri: asset.uri, path: null }))]);
    // อัปโหลดทีละรูป รูปที่พลาดขึ้นป้ายให้ลบแล้วเลือกใหม่
    for (const { asset, key } of picked) {
      const up = await uploadReviewPhoto(user.id, booking.id, asset);
      setPhotos((list) =>
        list.map((p) => (p.key !== key ? p : up.data === null ? { ...p, error: up.error } : { ...p, path: up.data })),
      );
    }
  };

  const removePhoto = (key: string) => {
    const p = photos.find((x) => x.key === key);
    setPhotos((list) => list.filter((x) => x.key !== key));
    if (p?.path) discardReviewPhotos([p.path]);
  };

  const onSubmit = async () => {
    if (rating < 1) return setError('กรุณาเลือกจำนวนดาว');
    if (uploading) return setError('รอรูปอัปโหลดให้เสร็จก่อน');
    if (photos.some((p) => p.error)) return setError('ลบรูปที่อัปโหลดไม่สำเร็จก่อนส่งรีวิว');
    setSaving(true);
    setError(null);
    const res = await submitReview(
      booking.id,
      rating,
      comment.trim(),
      photos.map((p) => p.path).filter((p): p is string => !!p),
    );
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
          title={saving ? 'กำลังส่ง…' : uploading ? 'กำลังอัปโหลดรูป…' : 'ส่งรีวิว'}
          variant="primary"
          arrow
          height={52}
          disabled={saving || uploading}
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

      {supabaseConfigured && (
        <Card title={`รูปจากทริป (ไม่บังคับ) · ${photos.length}/${MAX_REVIEW_PHOTOS}`}>
          <Text style={styles.muted}>
            รูปจริงช่วยให้คนอื่นตัดสินใจง่ายขึ้น ทุกคนเห็นรูปในหน้าทัวร์ หลีกเลี่ยงรูปที่เห็นหน้าคนอื่นชัด ๆ หรือเอกสารส่วนตัว
          </Text>
          <View style={styles.grid}>
            {photos.map((p, i) => (
              <View key={p.key} style={styles.cell}>
                <Image source={{ uri: p.uri }} style={styles.photo} contentFit="cover" />
                {!p.path && (
                  <View style={[styles.overlay, p.error ? styles.overlayErr : undefined]} pointerEvents="none">
                    <Text style={styles.overlayText}>{p.error ? 'ไม่สำเร็จ' : 'กำลังอัปโหลด…'}</Text>
                  </View>
                )}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`ลบรูปที่ ${i + 1}`}
                  onPress={() => removePhoto(p.key)}
                  hitSlop={6}
                  style={styles.remove}>
                  <Icon name="close" size={14} color="#FFFFFF" strokeWidth={2.8} />
                </Pressable>
              </View>
            ))}
            {canAddPhotos && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="เพิ่มรูปจากทริป"
                onPress={addPhotos}
                style={({ pressed }) => [styles.cell, styles.add, pressed && styles.pressed]}>
                <Icon name="plus" size={24} color={C.text} />
                <Text style={styles.addText}>เพิ่มรูป</Text>
              </Pressable>
            )}
          </View>
          {photos.find((p) => p.error)?.error ? (
            <Text style={styles.err}>{photos.find((p) => p.error)?.error}</Text>
          ) : null}
        </Card>
      )}
    </AdminScreen>
  );
}

const useStyles = makeStyles((C) =>
  StyleSheet.create({
    title: { fontFamily: Font.displaySemi, fontSize: 17, lineHeight: 26, color: C.text },
    muted: { fontFamily: Font.regular, fontSize: 13, lineHeight: 20, color: C.muted },
    ratingText: { fontFamily: Font.semi, fontSize: 15, color: C.text },
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    cell: { width: 96, height: 96, borderRadius: 14, overflow: 'hidden' },
    photo: { width: '100%', height: '100%' },
    overlay: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center' },
    overlayErr: { backgroundColor: 'rgba(160,20,20,0.6)' },
    overlayText: { fontFamily: Font.semi, fontSize: 12, color: '#FFFFFF', textAlign: 'center' },
    remove: {
      position: 'absolute',
      top: 4,
      right: 4,
      width: 28,
      height: 28,
      borderRadius: 14,
      backgroundColor: 'rgba(0,0,0,0.6)',
      alignItems: 'center',
      justifyContent: 'center',
    },
    add: {
      borderWidth: 2,
      borderStyle: 'dashed',
      borderColor: C.dashed,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 4,
    },
    addText: { fontFamily: Font.medium, fontSize: 12, color: C.text },
    pressed: { opacity: 0.7 },
    err: { fontFamily: Font.medium, fontSize: 13, color: C.danger },
  }),
);
