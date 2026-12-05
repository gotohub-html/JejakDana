-- JejakDana Seed Data (Idempoten)
-- Memuat data Desa Contoh Makmur, 5 bidang APBDes, 10 profil (DEMO_USERS + warga historis),
-- 12 proyek (CM-01 s.d. CM-12), termin, progres, verifikasi, dan tanggapan resmi.

begin;

-- 1. Village
insert into villages (
  id, name, district, regency, fiscal_year,
  total_budget_million, total_apbdes_idr, is_demo, last_updated_label
) values (
  'desa-contoh-makmur',
  'Desa Contoh Makmur',
  'Kec. Contoh',
  'Kab. Contoh',
  2026,
  2480,
  2480000000,
  true,
  '28 Nov 2026'
)
on conflict (id) do update set
  name = excluded.name,
  district = excluded.district,
  regency = excluded.regency,
  fiscal_year = excluded.fiscal_year,
  total_budget_million = excluded.total_budget_million,
  total_apbdes_idr = excluded.total_apbdes_idr,
  is_demo = excluded.is_demo,
  last_updated_label = excluded.last_updated_label;

-- 2. Profiles (4 DEMO_USERS + 6 akun warga historis dari seed proyek)
insert into profiles (id, village_id, role, display_name, role_label, email, created_at) values
  ('usr-warga-701', 'desa-contoh-makmur', 'warga', 'Warga #701 (Akun Terverifikasi)', 'Warga', 'warga701@contohmakmur.id', now() - interval '42 days'),
  ('usr-warga-baru-815', 'desa-contoh-makmur', 'warga_baru', 'Warga #815 (Akun Baru 2 Hari)', 'Warga baru (< 7 hari)', 'warga815@contohmakmur.id', now() - interval '2 days'),
  ('usr-perangkat-01', 'desa-contoh-makmur', 'perangkat_desa', 'Budi Santoso (Kasi Kesejahteraan)', 'Perangkat desa', 'perangkat@contohmakmur.id', now() - interval '365 days'),
  ('usr-admin-01', 'desa-contoh-makmur', 'admin', 'Admin Moderasi JejakDana', 'Admin moderasi', 'admin@jejakdana.id', now() - interval '400 days'),
  ('usr-warga-412', 'desa-contoh-makmur', 'warga', 'Warga #412', 'Warga', 'warga412@contohmakmur.id', now() - interval '48 days'),
  ('usr-warga-287', 'desa-contoh-makmur', 'warga', 'Warga #287', 'Warga', 'warga287@contohmakmur.id', now() - interval '91 days'),
  ('usr-warga-118', 'desa-contoh-makmur', 'warga', 'Warga #118', 'Warga', 'warga118@contohmakmur.id', now() - interval '63 days'),
  ('usr-warga-640', 'desa-contoh-makmur', 'warga', 'Warga #640', 'Warga', 'warga640@contohmakmur.id', now() - interval '30 days'),
  ('usr-warga-509', 'desa-contoh-makmur', 'warga', 'Warga #509', 'Warga', 'warga509@contohmakmur.id', now() - interval '22 days'),
  ('usr-warga-301', 'desa-contoh-makmur', 'warga', 'Warga #301', 'Warga', 'warga301@contohmakmur.id', now() - interval '55 days')
on conflict (id) do update set
  village_id = excluded.village_id,
  role = excluded.role,
  display_name = excluded.display_name,
  role_label = excluded.role_label,
  email = excluded.email,
  created_at = excluded.created_at;

-- 3. Budget Fields (5 bidang APBDes)
insert into budget_fields (
  id, village_id, field_key, label, budget_million, budget_idr, share_pct, project_count, note, sort_order
) values
  ('bf-pembangunan', 'desa-contoh-makmur', 'pembangunan', 'Pembangunan Desa', 1815, 1815000000, 73.4, 8, '8 proyek fisik 2026', 1),
  ('bf-pemerintahan', 'desa-contoh-makmur', 'pemerintahan', 'Penyelenggaraan Pemerintahan', 435, 435000000, 17.5, 0, 'Operasional desa', 2),
  ('bf-pemberdayaan', 'desa-contoh-makmur', 'pemberdayaan', 'Pemberdayaan Masyarakat', 90, 90000000, 3.6, 1, '1 program pelatihan', 3),
  ('bf-bencana', 'desa-contoh-makmur', 'bencana', 'Penanggulangan Bencana', 80, 80000000, 3.2, 1, '1 proyek lumbung', 4),
  ('bf-pembinaan', 'desa-contoh-makmur', 'pembinaan', 'Pembinaan Kemasyarakatan', 60, 60000000, 2.4, 1, '1 proyek fasilitas', 5)
on conflict (id) do update set
  label = excluded.label,
  budget_million = excluded.budget_million,
  budget_idr = excluded.budget_idr,
  share_pct = excluded.share_pct,
  project_count = excluded.project_count,
  note = excluded.note,
  sort_order = excluded.sort_order;

-- 4. Projects (12 proyek: CM-01 s.d. CM-12)
insert into projects (
  id, code, village_id, budget_field_id, field_key, field_label, title, location_label,
  fiscal_year, budget_million, budget_idr, work_type, target_volume, target_unit,
  lat, lng, map_x, map_y, hero_image
) values
  ('proj-cm-01', 'CM-01', 'desa-contoh-makmur', 'bf-pembangunan', 'pembangunan', 'Pembangunan Desa', 'Jalan Rabat Beton RT 03', 'RT 03 Dusun Krajan', 2026, 420, 420000000, 'jalan_rabat_beton', 600, 'm', -7.0512, 110.4381, 48, 54, '/images/road-concrete.png'),
  ('proj-cm-02', 'CM-02', 'desa-contoh-makmur', 'bf-pembangunan', 'pembangunan', 'Pembangunan Desa', 'Jalan Rabat Beton RT 03 (TA 2025)', 'RT 03 Dusun Krajan', 2025, 185, 185000000, 'jalan_rabat_beton', 250, 'm', -7.05136, 110.43812, 46, 50, '/images/road-concrete.png'),
  ('proj-cm-03', 'CM-03', 'desa-contoh-makmur', 'bf-pembangunan', 'pembangunan', 'Pembangunan Desa', 'Saluran Drainase RT 05', 'RT 05 Dusun Krajan', 2026, 260, 260000000, 'drainase_batu', 320, 'm', -7.0491, 110.4408, 69, 38, '/images/drainage.png'),
  ('proj-cm-04', 'CM-04', 'desa-contoh-makmur', 'bf-pembangunan', 'pembangunan', 'Pembangunan Desa', 'Balai Dusun Kidul', 'Dusun Kidul', 2026, 310, 310000000, 'bangunan_gedung', 120, 'm2', -7.0548, 110.4362, 34, 68, '/images/village-hall.png'),
  ('proj-cm-05', 'CM-05', 'desa-contoh-makmur', 'bf-pembangunan', 'pembangunan', 'Pembangunan Desa', 'Jalan Rabat Beton Gang Mawar', 'Gang Mawar RT 02', 2026, 160, 160000000, 'jalan_rabat_beton', 150, 'm', -7.0484, 110.4355, 31, 36, '/images/road-concrete.png'),
  ('proj-cm-06', 'CM-06', 'desa-contoh-makmur', 'bf-pembangunan', 'pembangunan', 'Pembangunan Desa', 'Rehab Posyandu Melati', 'RW 01 Dusun Lor', 2026, 175, 175000000, 'bangunan_gedung', 72, 'm2', -7.0472, 110.4392, 56, 26, '/images/village-hall.png'),
  ('proj-cm-07', 'CM-07', 'desa-contoh-makmur', 'bf-pembangunan', 'pembangunan', 'Pembangunan Desa', 'Sumur Bor RW 02', 'RW 02 Blok Tengah', 2026, 140, 140000000, 'air_bersih', 1, 'unit', -7.0525, 110.4426, 74, 57, '/images/field-treemap.png'),
  ('proj-cm-08', 'CM-08', 'desa-contoh-makmur', 'bf-pemberdayaan', 'pemberdayaan', 'Pemberdayaan Masyarakat', 'Pelatihan Pengelolaan BUMDes', 'Balai Desa Contoh Makmur', 2026, 90, 90000000, 'pelatihan', 40, 'peserta', -7.0504, 110.4342, 25, 50, '/images/village-hall.png'),
  ('proj-cm-09', 'CM-09', 'desa-contoh-makmur', 'bf-pembangunan', 'pembangunan', 'Pembangunan Desa', 'Irigasi Tersier Blok Wetan', 'Blok Wetan', 2026, 230, 230000000, 'drainase_batu', 410, 'm', -7.0502, 110.4439, 82, 40, '/images/drainage.png'),
  ('proj-cm-10', 'CM-10', 'desa-contoh-makmur', 'bf-pembangunan', 'pembangunan', 'Pembangunan Desa', 'Lampu Jalan Tenaga Surya', 'Poros Utama Desa', 2026, 120, 120000000, 'penerangan_jalan', 20, 'titik', -7.0536, 110.4404, 60, 64, '/images/field-treemap.png'),
  ('proj-cm-11', 'CM-11', 'desa-contoh-makmur', 'bf-pembinaan', 'pembinaan', 'Pembinaan Kemasyarakatan', 'Taman Baca Dusun Lor', 'Dusun Lor', 2026, 60, 60000000, 'fasilitas_publik', 1, 'unit', -7.0468, 110.4368, 38, 26, '/images/village-hall.png'),
  ('proj-cm-12', 'CM-12', 'desa-contoh-makmur', 'bf-bencana', 'bencana', 'Penanggulangan Bencana', 'Lumbung Pangan Darurat', 'Blok Selatan RT 06', 2026, 80, 80000000, 'lumbung_pangan', 1, 'unit', -7.0558, 110.4391, 50, 75, '/images/field-treemap.png')
on conflict (id) do update set
  code = excluded.code,
  budget_field_id = excluded.budget_field_id,
  field_key = excluded.field_key,
  field_label = excluded.field_label,
  title = excluded.title,
  location_label = excluded.location_label,
  fiscal_year = excluded.fiscal_year,
  budget_million = excluded.budget_million,
  budget_idr = excluded.budget_idr,
  work_type = excluded.work_type,
  target_volume = excluded.target_volume,
  target_unit = excluded.target_unit,
  lat = excluded.lat,
  lng = excluded.lng,
  map_x = excluded.map_x,
  map_y = excluded.map_y,
  hero_image = excluded.hero_image;

-- 5. Disbursements
insert into disbursements (
  id, project_id, stage_number, label, pct, amount_million, amount_idr, status, disbursed_at, date_label
) values
  ('disb-cm01-1', 'proj-cm-01', 1, 'Termin I', 40, 168, 168000000, 'cair', '2026-04-18T09:00:00+07:00', '18 Apr 2026'),
  ('disb-cm01-2', 'proj-cm-01', 2, 'Termin II', 30, 126, 126000000, 'cair', '2026-10-02T10:15:00+07:00', '2 Okt 2026'),
  ('disb-cm01-3', 'proj-cm-01', 3, 'Termin III', 30, 126, 126000000, 'rencana', null, 'Rencana Des 2026'),

  ('disb-cm02-1', 'proj-cm-02', 1, 'Termin I', 50, 92.5, 92500000, 'cair', '2025-05-14T09:00:00+07:00', '14 Mei 2025'),
  ('disb-cm02-2', 'proj-cm-02', 2, 'Termin II', 50, 92.5, 92500000, 'cair', '2025-10-20T09:00:00+07:00', '20 Okt 2025'),

  ('disb-cm03-1', 'proj-cm-03', 1, 'Termin I', 60, 156, 156000000, 'cair', '2026-06-11T09:00:00+07:00', '11 Jun 2026'),
  ('disb-cm03-2', 'proj-cm-03', 2, 'Termin II', 40, 104, 104000000, 'rencana', null, 'Rencana Des 2026'),

  ('disb-cm04-1', 'proj-cm-04', 1, 'Termin I', 50, 155, 155000000, 'cair', '2026-07-04T10:00:00+07:00', '4 Jul 2026'),
  ('disb-cm04-2', 'proj-cm-04', 2, 'Termin II', 50, 155, 155000000, 'rencana', null, 'Rencana Des 2026'),

  ('disb-cm05-1', 'proj-cm-05', 1, 'Termin I', 60, 96, 96000000, 'cair', '2026-08-08T09:00:00+07:00', '8 Agu 2026'),
  ('disb-cm05-2', 'proj-cm-05', 2, 'Termin II', 40, 64, 64000000, 'rencana', null, 'Rencana Des 2026'),

  ('disb-cm06-1', 'proj-cm-06', 1, 'Termin I', 60, 105, 105000000, 'cair', '2026-07-19T09:00:00+07:00', '19 Jul 2026'),
  ('disb-cm06-2', 'proj-cm-06', 2, 'Termin II', 40, 70, 70000000, 'rencana', null, 'Rencana Des 2026'),

  ('disb-cm07-1', 'proj-cm-07', 1, 'Termin I', 50, 70, 70000000, 'cair', '2026-09-10T09:00:00+07:00', '10 Sep 2026'),
  ('disb-cm07-2', 'proj-cm-07', 2, 'Termin II', 50, 70, 70000000, 'rencana', null, 'Rencana Des 2026'),

  ('disb-cm08-1', 'proj-cm-08', 1, 'Termin I', 50, 45, 45000000, 'cair', '2026-09-25T09:00:00+07:00', '25 Sep 2026'),
  ('disb-cm08-2', 'proj-cm-08', 2, 'Termin II', 50, 45, 45000000, 'rencana', null, 'Rencana Des 2026'),

  ('disb-cm09-1', 'proj-cm-09', 1, 'Termin I', 40, 92, 92000000, 'cair', '2026-05-05T09:00:00+07:00', '5 Mei 2026'),
  ('disb-cm09-2', 'proj-cm-09', 2, 'Termin II', 40, 92, 92000000, 'cair', '2026-09-14T09:00:00+07:00', '14 Sep 2026'),
  ('disb-cm09-3', 'proj-cm-09', 3, 'Termin III', 20, 46, 46000000, 'rencana', null, 'Rencana Des 2026'),

  ('disb-cm10-1', 'proj-cm-10', 1, 'Termin I', 60, 72, 72000000, 'cair', '2026-06-22T09:00:00+07:00', '22 Jun 2026'),
  ('disb-cm10-2', 'proj-cm-10', 2, 'Termin II', 40, 48, 48000000, 'cair', '2026-10-18T09:00:00+07:00', '18 Okt 2026'),

  ('disb-cm11-1', 'proj-cm-11', 1, 'Termin I', 50, 30, 30000000, 'cair', '2026-08-12T09:00:00+07:00', '12 Agu 2026'),
  ('disb-cm11-2', 'proj-cm-11', 2, 'Termin II', 50, 30, 30000000, 'rencana', null, 'Rencana Des 2026'),

  ('disb-cm12-1', 'proj-cm-12', 1, 'Termin I', 50, 40, 40000000, 'cair', '2026-08-29T09:00:00+07:00', '29 Agu 2026'),
  ('disb-cm12-2', 'proj-cm-12', 2, 'Termin II', 50, 40, 40000000, 'rencana', null, 'Rencana Des 2026')
on conflict (id) do update set
  label = excluded.label,
  pct = excluded.pct,
  amount_million = excluded.amount_million,
  amount_idr = excluded.amount_idr,
  status = excluded.status,
  disbursed_at = excluded.disbursed_at,
  date_label = excluded.date_label;

-- 6. Progress Updates
insert into progress_updates (
  id, project_id, uploaded_by, progress_pct, caption, decrease_reason,
  photo_url, photo_hash, captured_at, captured_at_label,
  lat, lng, distance_m, within_geofence, gps_accuracy_m, face_blur_applied
) values
  ('prog-cm01-1', 'proj-cm-01', 'usr-perangkat-01', 15, 'Pembersihan bahu jalan dan pemasangan papan bekisting awal sepanjang 90 meter.', null, '/images/field-treemap.png', '1a3c7e5e5c381810', '2026-05-12T08:30:00+07:00', '12 Mei 2026 08:30 WIB', -7.05128, 110.43818, 14, true, 12, true),
  ('prog-cm01-2', 'proj-cm-01', 'usr-perangkat-01', 30, 'Pengecoran segmen pertama sepanjang 180 meter dari target 600 meter selesai diuji.', null, '/images/road-concrete.png', '3c7c7e7a52424666', '2026-11-20T09:42:00+07:00', '20 Nov 2026 09:42 WIB', -7.05112, 110.43817, 12, true, 9, true),
  ('prog-cm02-1', 'proj-cm-02', 'usr-perangkat-01', 100, 'Pengecoran ruas RT 03 tahun anggaran 2025 selesai 250 meter dan diserahterimakan.', null, '/images/road-concrete.png', '8e9c9c8c8e86c6c4', '2025-11-18T10:10:00+07:00', '18 Nov 2025 10:10 WIB', -7.05144, 110.43822, 15, true, 11, true),
  ('prog-cm03-1', 'proj-cm-03', 'usr-perangkat-01', 55, 'Pasangan batu kali dinding saluran sisi barat selesai 176 meter.', null, '/images/drainage.png', '55aacc3311ee4488', '2026-11-19T14:05:00+07:00', '19 Nov 2026 14:05 WIB', -7.04915, 110.44086, 9, true, 8, true),
  ('prog-cm04-1', 'proj-cm-04', 'usr-perangkat-01', 45, 'Pemasangan rangka atap baja ringan dan plesteran dinding luar selesai separuh.', null, '/images/village-hall.png', 'a1b2c3d4e5f60718', '2026-11-17T11:25:00+07:00', '17 Nov 2026 11:25 WIB', -7.05555, 110.4362, 84, false, 14, true),
  ('prog-cm05-1', 'proj-cm-05', 'usr-perangkat-01', 55, 'Pengecoran gang selebar 2,5 meter dengan talud penahan tepi sepanjang 82 meter.', null, '/images/road-concrete.png', '7172737475767778', '2026-11-18T15:30:00+07:00', '18 Nov 2026 15:30 WIB', -7.04854, 110.4356, 20, true, 10, true),
  ('prog-cm06-1', 'proj-cm-06', 'usr-perangkat-01', 52, 'Penggantian plafon ruang periksa dan pemasangan keramik lantai depan.', null, '/images/village-hall.png', '2233445566778899', '2026-11-16T10:15:00+07:00', '16 Nov 2026 10:15 WIB', -7.04736, 110.4393, 22, true, 12, true),
  ('prog-cm09-1', 'proj-cm-09', 'usr-perangkat-01', 76, 'Saluran irigasi tersier sepanjang 310 meter sudah dialiri air menuju sawah blok wetan.', null, '/images/drainage.png', '9988776655443322', '2026-11-21T08:50:00+07:00', '21 Nov 2026 08:50 WIB', -7.0503, 110.44398, 14, true, 9, true),
  ('prog-cm10-1', 'proj-cm-10', 'usr-perangkat-01', 70, '14 dari 20 tiang lampu tenaga surya sudah terpasang dan menyala di poros desa.', null, '/images/field-treemap.png', '1122aabb3344ccdd', '2026-11-19T16:40:00+07:00', '19 Nov 2026 16:40 WIB', -7.05382, 110.44056, 31, true, 12, true),
  ('prog-cm11-1', 'proj-cm-11', 'usr-perangkat-01', 50, 'Rak buku kayu jati dan meja baca anak sudah terpasang di ruang utama.', null, '/images/village-hall.png', '44556677aabbccdd', '2026-11-15T13:10:00+07:00', '15 Nov 2026 13:10 WIB', -7.04692, 110.43691, 18, true, 11, true),
  ('prog-cm12-1', 'proj-cm-12', 'usr-perangkat-01', 45, 'Struktur lantai kedap lembap dan ventilasi gudang penyimpanan gabah terpasang.', null, '/images/field-treemap.png', '6677889900aabbcc', '2026-11-18T11:00:00+07:00', '18 Nov 2026 11:00 WIB', -7.05598, 110.43925, 26, true, 13, true)
on conflict (id) do update set
  progress_pct = excluded.progress_pct,
  caption = excluded.caption,
  photo_url = excluded.photo_url,
  photo_hash = excluded.photo_hash,
  captured_at = excluded.captured_at,
  captured_at_label = excluded.captured_at_label,
  distance_m = excluded.distance_m,
  within_geofence = excluded.within_geofence;

-- 7. Citizen Verifications
insert into verifications (
  id, project_id, progress_update_id, user_id, user_label,
  physical_state, verdict, mismatch_reason, note,
  photo_url, photo_hash, evidence_lat, evidence_lng,
  distance_m, within_geofence, gps_accuracy_m, low_accuracy,
  face_blur_applied, moderation, moderation_reason,
  created_at, created_at_label
) values
  ('ver-cm01-1', 'proj-cm-01', 'prog-cm01-2', 'usr-warga-412', 'Warga #412', 'masih_dikerjakan', 'tidak_sesuai', 'progres_lebih_rendah', 'Baru sekitar 180 meter yang dicor, sebagian ujung timur masih tanah berbatu.', '/images/road-concrete.png', '3c7c7e7a52424667', -7.05129, 110.43821, 16, true, 11, false, true, 'terbit', null, '2026-11-21T16:12:00+07:00', '21 Nov 2026 16:12 WIB'),
  ('ver-cm01-2', 'proj-cm-01', 'prog-cm01-2', 'usr-warga-287', 'Warga #287', 'masih_dikerjakan', 'tidak_sesuai', 'progres_lebih_rendah', 'Pekerjaan berhenti tiga minggu terakhir, sisa pasir belum diratakan di depan musala.', '/images/field-treemap.png', '1a3c7e5e5c381814', -7.05134, 110.43826, 24, true, 15, false, true, 'terbit', null, '2026-11-22T07:45:00+07:00', '22 Nov 2026 07:45 WIB'),
  ('ver-cm01-3', 'proj-cm-01', 'prog-cm01-2', 'usr-warga-118', 'Warga #118', 'masih_dikerjakan', 'tidak_sesuai', 'progres_lebih_rendah', 'Dana cair sudah 70 persen tetapi panjang cor di lapangan belum sampai separuh jalan.', '/images/road-concrete.png', '3c7c7e7a52424661', -7.05131, 110.43823, 19, true, 10, false, true, 'terbit', null, '2026-11-23T11:05:00+07:00', '23 Nov 2026 11:05 WIB'),
  ('ver-cm01-4', 'proj-cm-01', 'prog-cm01-2', 'usr-warga-640', 'Warga #640', 'masih_dikerjakan', 'sesuai', null, 'Segmen pertama sudah rapi dan bisa dilewati motor, tinggal menunggu kiriman semen tahap lanjut.', '/images/field-treemap.png', '1a3c7e5e5c381819', -7.05138, 110.43829, 28, true, 14, false, true, 'terbit', null, '2026-11-24T08:15:00+07:00', '24 Nov 2026 08:15 WIB'),
  ('ver-cm01-5', 'proj-cm-01', 'prog-cm01-2', 'usr-warga-509', 'Warga #509', 'belum_ada', 'tidak_sesuai', 'lokasi_berbeda', 'Foto terlalu gelap dan bukan di ruas jalan RT 03.', '/images/drainage.png', 'f0f0c88844221100', -7.05147, 110.43837, 41, true, 18, false, true, 'disembunyikan', 'Foto gelap tidak menampilkan objek proyek di lokasi', '2026-11-23T19:40:00+07:00', '23 Nov 2026 19:40 WIB'),
  ('ver-cm03-1', 'proj-cm-03', 'prog-cm03-1', 'usr-warga-301', 'Warga #301', 'masih_dikerjakan', 'sesuai', null, 'Tukang aktif setiap hari dan saluran sudah mengalir lancar saat hujan.', '/images/drainage.png', '55aacc3311ee4489', -7.04917, 110.44089, 12, true, 10, false, true, 'terbit', null, '2026-11-22T09:20:00+07:00', '22 Nov 2026 09:20 WIB')
on conflict (id) do update set
  physical_state = excluded.physical_state,
  verdict = excluded.verdict,
  mismatch_reason = excluded.mismatch_reason,
  note = excluded.note,
  moderation = excluded.moderation,
  moderation_reason = excluded.moderation_reason;

-- 8. Official Responses
insert into responses (
  id, project_id, uploaded_by, author_name, author_role, message, photo_url, created_at, created_at_label
) values (
  'resp-cm01-1',
  'proj-cm-01',
  'usr-perangkat-01',
  'Budi Santoso',
  'Kasi Kesejahteraan Desa Contoh Makmur',
  'Pengecoran segmen kedua tertunda karena pasokan semen terlambat. Pekerjaan dilanjutkan awal Desember. Foto progres berikutnya akan diunggah setelah segmen kedua selesai.',
  null,
  '2026-11-24T14:20:00+07:00',
  '24 Nov 2026 14:20 WIB'
)
on conflict (id) do update set
  message = excluded.message,
  author_name = excluded.author_name,
  author_role = excluded.author_role;

commit;
