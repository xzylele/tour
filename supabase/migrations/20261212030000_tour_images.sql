-- TourDee: เพิ่มคอลัมน์รูปภาพทัวร์ (image_url)
-- รันหลัง 20261212010000_tours_seats.sql จากนั้นรัน supabase/seed/tours.sql เพื่ออัปเดตข้อมูลและรูปภาพ

alter table public.tours
  add column if not exists image_url text;
