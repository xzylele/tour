-- TourDee: พิกัดทัวร์สำหรับหน้าแผนที่
-- รันใน Supabase Dashboard → SQL Editor หลังไฟล์ 20261213030000 (รันซ้ำได้)

alter table public.tours
  add column if not exists lat double precision,
  add column if not exists lng double precision;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'tours_coords_valid') then
    alter table public.tours add constraint tours_coords_valid check (
      (lat is null and lng is null)
      or (lat between -90 and 90 and lng between -180 and 180)
    );
  end if;
end;
$$;

-- พิกัดทัวร์ตัวอย่าง (ตรงกับ src/data/tour-coords.ts) ใส่เฉพาะทัวร์ที่ยังไม่มีพิกัด ไม่ทับค่าที่เอเจนซีตั้งเอง
update public.tours t
   set lat = v.lat, lng = v.lng
  from (values
  ('phuket-phiphi', 7.7407, 98.7784),
  ('chiangmai-inthanon', 18.5885, 98.4867),
  ('krabi-4-islands', 8.011, 98.838),
  ('samui-angthong', 9.625, 99.68),
  ('bangkok-old-town', 13.75, 100.4913),
  ('ayutthaya-heritage', 14.355, 100.565),
  ('bangkok-yaowarat-cruise', 13.74, 100.509),
  ('nan-slow-life', 18.7756, 100.773),
  ('chiangrai-phuchifa', 19.824, 99.763),
  ('japan-tokyo-fuji', 35.6762, 139.6503),
  ('korea-seoul', 37.5665, 126.978),
  ('switzerland-jungfrau', 46.6863, 7.8632),
  ('similan-islands', 8.65, 97.646),
  ('lipe-satun', 6.489, 99.301),
  ('koh-tao-nangyuan', 10.0956, 99.827),
  ('koh-chang-trad', 12.049, 102.333),
  ('phangnga-jamesbond', 8.275, 98.501),
  ('huahin-pranburi', 12.5684, 99.9577),
  ('koh-larn-pattaya', 12.92, 100.78),
  ('surin-islands', 9.43, 97.87),
  ('pai-maehongson', 19.359, 98.442),
  ('khaoyai-nature', 14.439, 101.372),
  ('khaokho-phutabberk', 16.78, 101.12),
  ('chiangdao-monjam', 19.365, 98.964),
  ('phukradueng-loei', 16.883, 101.88),
  ('kanchanaburi-erawan', 14.37, 99.144),
  ('khaosok-cheowlan', 8.967, 98.817),
  ('sukhothai-heritage', 17.017, 99.704),
  ('phuket-old-town', 7.884, 98.388),
  ('lampang-horse-carriage', 18.29, 99.492),
  ('amphawa-maeklong', 13.425, 99.955),
  ('chiangmai-nimman-art', 18.799, 98.968),
  ('nakhonpathom-damnoen', 13.519, 99.959),
  ('japan-osaka-kyoto', 34.6937, 135.5023),
  ('japan-hokkaido-snow', 43.0618, 141.3545),
  ('korea-busan-beach', 35.1587, 129.1604),
  ('taiwan-taipei-jiufen', 25.033, 121.5654),
  ('vietnam-danang-banahills', 16.0544, 108.2022),
  ('singapore-marina-bay', 1.2834, 103.8607),
  ('france-paris-eiffel', 48.8584, 2.2945),
  ('italy-rome-venice', 41.9028, 12.4964),
  ('iceland-northern-lights', 64.1466, -21.9426)
  ) as v(id, lat, lng)
 where t.id = v.id and t.lat is null;