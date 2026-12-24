import { router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { DealBadge } from "@/components/deal-badge";
import { Icon } from "@/components/icon";
import { Scene } from "@/components/scene";
import { Font } from "@/constants/theme";
import type { Tour } from "@/data/tours";
import { bestDeal, dealPct, discounted } from "@/lib/deals";
import { formatBaht, formatDuration, formatShortThaiDate } from "@/lib/format";
import { useBookings } from "@/store/bookings";
import { useCompare } from "@/store/compare";
import { makeStyles, useColors } from "@/theme/theme-provider";

/** แถวทัวร์ในผลการค้นหา: รูปซ้าย ข้อมูลขวา */
export function TourListItem({
  tour,
  nextDeparture,
}: {
  tour: Tour;
  nextDeparture?: string;
}) {
  const styles = useStyles();
  const C = useColors();
  const seats = nextDeparture ? tour.seatsLeft?.[nextDeparture] : undefined;
  const rating =
    tour.reviews > 0 ? `${tour.rating.toFixed(1)} (${tour.reviews})` : "ใหม่";
  const deal = bestDeal(tour);
  const { favorites, toggleFavorite } = useBookings();
  const saved = favorites.includes(tour.id);
  const compare = useCompare();
  const inCompare = compare.has(tour.id);
  const compareOff = !inCompare && compare.full;
  // ราคาของรอบที่แสดง (ถ้ารอบนั้นมีดีล) ไม่งั้นใช้ดีลที่ดีที่สุดของทัวร์
  const shownPct =
    nextDeparture && dealPct(tour, nextDeparture) > 0
      ? dealPct(tour, nextDeparture)
      : (deal?.pct ?? 0);
  const price = discounted(tour.price, shownPct);

  // ปุ่มหัวใจต้องอยู่นอกปุ่มของแถว (บนเว็บ <button> ซ้อนกันไม่ได้)
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${tour.title} ${formatDuration(tour.days, tour.nights)} เริ่ม ${formatBaht(tour.price)}`}
        onPress={() =>
          router.push({ pathname: "/tour/[id]", params: { id: tour.id } })
        }
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      >
        <Scene scene={tour.scene} image={tour.image} style={styles.thumb} />
        <View style={styles.info}>
          <Text style={styles.meta} numberOfLines={1}>
            {tour.place}
            {tour.agency ? ` · ${tour.agency.name}` : ""}
          </Text>
          <Text style={styles.title} numberOfLines={2}>
            {tour.title}
          </Text>
          <View style={styles.line}>
            <Icon
              name="star"
              size={12}
              color={tour.reviews > 0 ? C.marigoldDot : C.muted}
              filled={tour.reviews > 0}
            />
            <Text style={styles.small}>
              {rating} · {formatDuration(tour.days, tour.nights)}
            </Text>
          </View>
          <Text
            style={[styles.small, !nextDeparture && styles.warn]}
            numberOfLines={1}
          >
            {nextDeparture
              ? `รอบถัดไป ${formatShortThaiDate(nextDeparture)}${seats !== undefined && seats <= 5 ? ` · เหลือ ${seats} ที่` : ""}`
              : "ยังไม่มีรอบให้จอง"}
          </Text>
          {deal && <DealBadge deal={deal} countdown={false} />}
          <Text style={styles.price}>
            <Text style={styles.small}>เริ่ม </Text>
            {shownPct > 0 && (
              <Text style={styles.strike}>{formatBaht(tour.price)} </Text>
            )}
            {formatBaht(price)}
          </Text>
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          saved ? `เลิกบันทึก ${tour.title}` : `บันทึก ${tour.title}`
        }
        accessibilityState={{ selected: saved }}
        onPress={() => toggleFavorite(tour.id)}
        hitSlop={6}
        style={styles.heart}
      >
        <Icon
          name="heart"
          size={18}
          color={saved ? C.heartOn : C.muted}
          filled={saved}
          strokeWidth={2}
        />
      </Pressable>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityLabel={`เปรียบเทียบ ${tour.title}`}
        accessibilityState={{ checked: inCompare, disabled: compareOff }}
        disabled={compareOff}
        onPress={() => compare.toggle(tour.id)}
        hitSlop={4}
        style={[styles.compare, compareOff && styles.dim]}
      >
        <View style={[styles.box, inCompare && styles.boxOn]}>
          {inCompare && <Icon name="check" size={12} color={C.selectedFg} strokeWidth={3} />}
        </View>
        <Text style={styles.compareText}>เทียบ</Text>
      </Pressable>
    </View>
  );
}

const useStyles = makeStyles((C) =>
  StyleSheet.create({
    row: {
      flexDirection: "row",
      gap: 12,
      padding: 10,
      borderRadius: 16,
      backgroundColor: C.surface,
    },
    pressed: { opacity: 0.8 },
    thumb: { width: 112, height: 132, borderRadius: 12 },
    compare: {
      position: "absolute",
      right: 6,
      bottom: 6,
      height: 40,
      paddingHorizontal: 8,
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
    },
    dim: { opacity: 0.4 },
    box: {
      width: 20,
      height: 20,
      borderRadius: 6,
      borderWidth: 2,
      borderColor: C.dotted,
      alignItems: "center",
      justifyContent: "center",
    },
    boxOn: { backgroundColor: C.selectedBg, borderColor: C.selectedBg },
    compareText: { fontFamily: Font.medium, fontSize: 13, color: C.body },
    info: { flex: 1, minWidth: 0, gap: 2, paddingVertical: 2 },
    meta: {
      fontFamily: Font.medium,
      fontSize: 12,
      color: C.muted,
      paddingRight: 32,
    },
    heart: {
      position: "absolute",
      top: 4,
      right: 4,
      width: 40,
      height: 40,
      alignItems: "center",
      justifyContent: "center",
    },
    title: {
      fontFamily: Font.displaySemi,
      fontSize: 15,
      lineHeight: 22,
      color: C.text,
    },
    line: { flexDirection: "row", alignItems: "center", gap: 4 },
    small: {
      fontFamily: Font.regular,
      fontSize: 12,
      lineHeight: 18,
      color: C.muted,
    },
    warn: { color: C.warningFg },
    strike: {
      fontFamily: Font.regular,
      fontSize: 12,
      color: C.muted,
      textDecorationLine: "line-through",
    },
    price: {
      fontFamily: Font.display,
      fontSize: 17,
      lineHeight: 24,
      color: C.text,
      marginTop: "auto",
    },
  }),
);
