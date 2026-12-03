# JejakDana: Spesifikasi Produk dan Rencana Kerja

Techcomfest 2027 · Web Application Competition · Sub-Tema 1 (Smart Governance & Public Service)

Versi 1.0 · 29 November 2026 · Batas pengumpulan karya: 18 Desember 2026, pukul 23.59 WIB

## 1. Ringkasan

JejakDana adalah web app transparansi Dana Desa yang menjembatani angka di baliho dengan kenyataan di lapangan. Perangkat desa mengunggah foto progres lewat kamera browser, waktu dicatat server, dan lokasi dicocokkan dengan titik proyek. Warga memverifikasi lewat isian fakta dan foto bukti. Proyek yang mengumpulkan cukup bukti ketidaksesuaian otomatis berlencana merah, lalu app menyusun draf laporan siap salin untuk kanal resmi seperti LAPOR!.

**Masalah.** Desa wajib mengumumkan realisasi APBDes, tetapi warga tidak punya cara praktis memeriksa apakah proyek seperti “Rp150 juta untuk jalan RT 3” benar-benar terwujud, sesuai volume, dan sebanding dengan dana yang sudah dicairkan.

**Pembeda.** Dashboard anggaran dan peta proyek sudah banyak. JejakDana menambahkan lapisan verifikasi lapangan dua arah: klaim perangkat desa diuji bukti warga, dengan aturan yang sulit dikalahkan suara bayaran.

**Prinsip.** App menyajikan dugaan yang terdokumentasi, bukan vonis. Pembuktian akhir tetap di Inspektorat, Ombudsman, atau aparat penegak hukum.

## 2. Dasar masalah dan posisi produk

- **Kewajiban informasi.** Permendagri No. 20 Tahun 2018 Pasal 72 mewajibkan informasi realisasi APBDes memuat realisasi kegiatan, kegiatan yang belum selesai atau tidak terlaksana, sisa anggaran, dan alamat pengaduan. Dikutip dari dokumen Bappenas; cek teks resminya sebelum dikutip di slide.
- **Modus yang berulang.** KPK menyebut lima modus korupsi pengadaan desa: mark up, proyek fiktif, laporan proyek prematur, penggelapan, dan manipulasi dokumen administrasi. ICW menambahkan modus seperti anggaran ganda. Pemetaannya ada di bagian 7.
- **Aplikasi sejenis.** Jaga Desa (terintegrasi dengan sistem keuangan desa), platform e-Gov Desa milik Pemprov Sumut, dan sejumlah karya akademik pemantauan dana desa. Sejauh yang kami temukan, kebanyakan menyajikan data anggaran dan pelaporan; JejakDana berfokus pada verifikasi lapangan yang bisa diuji publik.

## 3. Peran pengguna

| Peran | Bisa melakukan | Catatan |
| --- | --- | --- |
| Pengunjung | Membaca semua data publik | Tanpa login |
| Warga | Memverifikasi proyek | Magic link atau Google, nama samaran, tanpa KTP |
| Perangkat desa | Unggah progres, tandai termin, beri tanggapan | Akun dibuat admin, terikat ke satu desa |
| Admin | Menyembunyikan verifikasi yang melanggar | Internal tim |

## 4. Daftar fitur

MVP = wajib ada sebelum 18 Des. Nanti = dikerjakan hanya jika waktu sisa.

| ID | Fitur | Peran | Status |
| --- | --- | --- | --- |
| F01 | Beranda desa: total pagu, % dana cair, jumlah proyek, proyek terverifikasi lokasi, proyek perlu tindak lanjut, badge DEMO | Publik | MVP |
| F02 | Treemap APBDes per bidang, klik bidang menyaring proyek | Publik | MVP |
| F03 | Peta proyek dengan marker sesuai lencana | Publik | MVP |
| F04 | Daftar proyek: filter bidang dan lencana, urut dari selisih terbesar | Publik | MVP |
| F05 | Halaman proyek: linimasa termin, bar dana cair vs progres fisik, galeri foto, ringkasan verifikasi, tanggapan desa | Publik | MVP |
| F06 | Penanda “Titik ganda” (anggaran ganda) | Publik | MVP |
| F07 | Penanda “Harga per satuan tinggi” (mark up) | Publik | MVP, dipotong pertama jika mepet |
| F08 | Draf laporan eskalasi (salin dan buka kanal LAPOR!) | Publik | MVP |
| F09 | Masuk dengan magic link atau Google, nama samaran | Warga | MVP |
| F10 | Verifikasi: isian fakta, dua foto kamera, penilaian akhir | Warga | MVP |
| F11 | Ubah atau hapus suara dalam 24 jam | Warga | Nanti |
| F12 | Unggah progres: kamera, lokasi, geofence, watermark | Perangkat desa | MVP |
| F13 | Tandai termin sudah cair | Perangkat desa | MVP |
| F14 | Tanggapan (hak jawab) dengan teks dan foto | Perangkat desa | MVP |
| F15 | Form tambah atau edit proyek | Perangkat desa | Nanti (MVP memakai seed) |
| F16 | Sembunyikan verifikasi | Admin | MVP |
| F17 | Aturan bendera asimetris dan akun baru tidak dihitung | Sistem | MVP |
| F18 | Rate limit unggah dan verifikasi | Sistem | MVP |
| F19 | Badge “pola tidak biasa” (lonjakan suara akun baru) | Sistem | Nanti |
| F20 | Tingkat kepercayaan akun bertingkat | Sistem | Nanti |
| F21 | Penanda penyedia berulang (konflik kepentingan) | Sistem | Nanti |
| F22 | Pembanding harga satuan resmi daerah | Sistem | Nanti |

Nanti juga: notifikasi, multi-desa, ekspor PDF.

## 5. Aturan bisnis

### 5.1 Lencana proyek

Urutan prioritas dari atas ke bawah: yang pertama terpenuhi, itu yang tampil.

| Lencana | Syarat | Warna |
| --- | --- | --- |
| Perlu tindak lanjut | needs\_follow\_up bernilai benar | Merah |
| Perlu dicek | Foto terbaru di luar radius, atau selisih dana cair vs progres lebih dari 20 poin, atau Titik ganda | Kuning |
| Terverifikasi lokasi | Foto terbaru di dalam radius dan selisih tidak lebih dari 20 poin | Hijau |
| Belum ada bukti | Belum ada foto progres | Abu |

Penanda tambahan (chip, tidak mengubah warna lencana): Titik ganda, Harga per satuan tinggi.

### 5.2 Aturan bendera (needs\_follow\_up)

Sebuah proyek berbendera jika ada minimal 3 akun berbeda yang menilai “tidak sesuai” dengan bukti foto di dalam radius, dari akun berumur minimal 7 hari. Suara “sesuai” tidak pernah membatalkan bendera, karena itu mudah dikalahkan dengan suara bayaran. Semua ambang (3 suara, 7 hari, 20 poin, radius 50 m) disimpan sebagai konfigurasi.

### 5.3 Pembatasan

- Satu suara per akun per klaim progres. Klaim baru membuka penilaian baru, suara lama tetap tercatat untuk klaim lamanya.
- Maksimal 5 verifikasi per jam per akun, dan rate limit unggah per perangkat.
- Akurasi GPS di atas 100 m memunculkan peringatan, dan hasilnya ditandai “akurasi rendah”.

### 5.4 Bahasa antarmuka

Gunakan “selisih”, “perlu dicek”, dan “dugaan ketidaksesuaian”. Hindari “korupsi” dan “penyelewengan”. Petunjuk di kolom catatan: “Tulis fakta yang kamu lihat, tanpa nama orang.”

## 6. Alur utama

### Alur A: perangkat desa mengunggah progres

1. Login, buka /kelola, pilih proyek, tekan “Unggah progres”.
2. Browser meminta izin kamera dan lokasi. Jika ditolak, tampilkan panduan mengaktifkan.
3. Ambil foto lewat kamera (tanpa pilihan galeri). App menempelkan watermark koordinat dan jam, lalu menampilkan pratinjau.
4. Isi persentase progres dan catatan. Foto dikompres di klien (sekitar 1280 px, JPEG, di bawah 500 KB).
5. Server mengisi waktu, menghitung jarak ke titik proyek, menetapkan dalam atau luar radius, lalu menyimpan.
6. Layar hasil: “Terverifikasi lokasi (12 m dari titik proyek)” atau “Di luar radius (84 m)”, dengan tombol Ambil ulang.

Kasus pinggir: akurasi GPS rendah (peringatan), persentase lebih kecil dari update sebelumnya (minta konfirmasi dan catatan), perangkat tanpa kamera (pesan “buka lewat HP”).

### Alur B: warga memverifikasi

1. Buka halaman proyek, tekan “Verifikasi klaim ini” (klaim = foto terbaru dan persentase yang diklaim). Belum login: diarahkan masuk, lalu kembali.
2. Isi fakta: (a) papan proyek terpasang, ya atau tidak; (b) kondisi fisik: belum ada, sebagian, atau selesai; (c) volume yang terlihat, angka dengan satuan proyek (opsional).
3. Ambil dua foto lewat kamera: gambaran luas dan detail pekerjaan. Foto papan proyek saja tidak dihitung sebagai bukti pekerjaan.
4. Pilih penilaian akhir: Sesuai atau Tidak sesuai. Untuk Tidak sesuai, wajib memilih alasan (belum dibangun, volume kurang, kualitas buruk, lokasi berbeda, lainnya) dan menulis catatan faktual maksimal 280 karakter.
5. Validasi konsistensi: pilihan yang bertentangan dengan fakta (misalnya “Sesuai” padahal kondisi “belum ada”) ditolak dengan pesan penjelasan.
6. Server menghitung jarak foto bukti, menyimpan, dan memperbarui ringkasan proyek.

### Alur C: eskalasi

1. Proyek berlencana merah menampilkan tombol “Buat draf laporan”.
2. App menyusun draf: identitas desa dan proyek, anggaran, klaim (persentase dan tanggal foto), temuan (jumlah “tidak sesuai” yang valid dari total suara, alasan terbanyak, penanda Titik ganda bila ada), dan tautan halaman proyek.
3. Warga mengedit draf, menyalin, lalu membuka kanal LAPOR! sendiri. App tidak mengirim apa pun otomatis.

### Alur D: hak jawab

Perangkat desa bisa menambahkan tanggapan (teks dan foto) di proyek mana pun, dan tanggapan tampil di halaman proyek. Ini membuat proses adil dan mengurangi risiko sabotase.

### Alur E: moderasi

Admin melihat daftar verifikasi, menekan Sembunyikan, dan statusnya menjadi disembunyikan sehingga tidak ikut dihitung.

## 7. Peta modus korupsi dan fitur JejakDana

| Modus | Sinyal di JejakDana | Status |
| --- | --- | --- |
| Proyek fiktif | Dana cair tanpa foto bukti; warga mengisi kondisi “belum ada” | MVP |
| Laporan prematur | Klaim 100% berhadapan dengan kondisi fisik dari warga | MVP |
| Mark down (volume atau kualitas) | Isian volume, foto detail, alasan “volume kurang” atau “kualitas buruk” | MVP (sinyal) |
| Anggaran ganda | Titik lokasi sama pada tahun anggaran berbeda | MVP |
| Mark up | Harga per satuan jauh di atas proyek sejenis | MVP, dipotong pertama |
| Konflik kepentingan | Penyedia yang sama memenangi banyak proyek | Nanti |
| Penggelapan, manipulasi dokumen | Hanya sinyal tidak langsung (dana cair tanpa bukti lapangan); pembuktian lewat audit | Di luar jangkauan app |
| Pungli dan penyunatan | Di luar lingkup JejakDana | Nanti |

Kalimat untuk slide juri: JejakDana menangani langsung dua modus utama KPK (proyek fiktif dan laporan prematur), memberi sinyal untuk mark up, mark down, dan anggaran ganda, dan menyerahkan sisanya ke kanal resmi.

## 8. Skema data

Skema dasar ada di berkas schema.sql (tabel villages, profiles, budget\_fields, projects, disbursements, progress\_updates, verifications, dan view project\_summary). Bagian ini merangkum perubahan v2. Karena belum ada data, terapkan sebelum seed.

Aturan emas tetap sama: waktu foto dan jarak ke lokasi dihitung server, dan klien tidak punya policy INSERT.

```sql
-- 1. Umur akun, dipakai untuk mengabaikan akun baru
alter table profiles add column created_at timestamptz not null default now();

-- 2. Tahun anggaran, jenis pekerjaan, volume, penyedia
alter table projects
  add column fiscal_year int not null default 2026,
  add column work_type text,
  add column target_volume numeric check (target_volume > 0),
  add column volume_unit text,
  add column vendor_name text;

-- 3. Verifikasi v2: isian fakta + dua foto. Tabel dibuat ulang.
-- Policy baca publik di v1 SENGAJA tidak dibuat ulang (lihat view public_verifications).
drop view if exists project_summary;
drop table if exists verifications;

create table verifications (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  progress_update_id uuid not null references progress_updates(id) on delete cascade,
  user_id uuid not null references profiles(id),
  verdict verdict not null,
  reason mismatch_reason,
  note text check (char_length(note) <= 280),
  sign_present boolean not null,
  physical_state text not null check (physical_state in ('belum_ada', 'sebagian', 'selesai')),
  observed_volume numeric check (observed_volume >= 0),
  evidence_path text not null,
  detail_photo_path text not null,
  evidence_taken_at timestamptz not null default now(),
  evidence_lat double precision not null,
  evidence_lng double precision not null,
  evidence_distance_m real not null,
  evidence_within_geofence boolean not null,
  moderation moderation_status not null default 'terbit',
  created_at timestamptz not null default now(),
  unique (progress_update_id, user_id),
  check (verdict = 'sesuai' or reason is not null)
);
create index on verifications (project_id, moderation);
alter table verifications enable row level security;

-- 4. Ringkasan proyek v2: hanya bukti valid yang menyalakan bendera
create view project_summary as
select
  p.id as project_id,
  p.budget_idr,
  d.disbursed_idr,
  round(100.0 * d.disbursed_idr / p.budget_idr, 1) as disbursed_pct,
  u.progress_pct as latest_progress_pct,
  round(100.0 * d.disbursed_idr / p.budget_idr, 1) - coalesce(u.progress_pct, 0) as gap_pct,
  coalesce(vs.n_sesuai, 0) as n_sesuai,
  coalesce(vs.n_tidak_sesuai, 0) as n_tidak_sesuai,
  coalesce(vs.n_tidak_sesuai_valid, 0) as n_tidak_sesuai_valid,
  coalesce(vs.n_tidak_sesuai_valid, 0) >= 3 as needs_follow_up
from projects p
left join lateral (
  select coalesce(sum(amount_idr) filter (where status = 'cair'), 0) as disbursed_idr
  from disbursements where project_id = p.id
) d on true
left join lateral (
  select progress_pct from progress_updates
  where project_id = p.id order by taken_at desc limit 1
) u on true
left join lateral (
  select
    count(*) filter (where v.verdict = 'sesuai' and v.evidence_within_geofence) as n_sesuai,
    count(*) filter (where v.verdict = 'tidak_sesuai') as n_tidak_sesuai,
    count(distinct v.user_id) filter (
      where v.verdict = 'tidak_sesuai'
        and v.evidence_within_geofence
        and pr.created_at < now() - interval '7 days'
    ) as n_tidak_sesuai_valid
  from verifications v
  join profiles pr on pr.id = v.user_id
  where v.project_id = p.id and v.moderation = 'terbit'
) vs on true;

-- 5. Anggaran ganda: titik sama pada tahun anggaran berbeda (0,0005 derajat kira-kira 55 m)
create view duplicate_locations as
select a.id as project_id, b.id as other_project_id,
       b.fiscal_year as other_year, b.title as other_title, b.budget_idr as other_budget_idr
from projects a
join projects b
  on a.id <> b.id
 and a.village_id = b.village_id
 and a.fiscal_year <> b.fiscal_year
 and abs(a.lat - b.lat) < 0.0005
 and abs(a.lng - b.lng) < 0.0005;

-- 6. Harga per satuan. Tampilkan peringkat hanya jika group_size >= 3
create view unit_price_rank as
select
  p.id as project_id,
  p.budget_idr / p.target_volume as price_per_unit,
  count(*) over w as group_size,
  percent_rank() over (w order by p.budget_idr / p.target_volume) as price_rank
from projects p
where p.target_volume is not null
window w as (partition by p.work_type, p.volume_unit);

-- 7. Baca publik untuk verifikasi: kolom sensitif (user_id, koordinat) tidak ikut
create view public_verifications as
select id, project_id, progress_update_id, verdict, reason, note,
       sign_present, physical_state, observed_volume,
       evidence_path, detail_photo_path,
       evidence_distance_m, evidence_within_geofence, evidence_taken_at, created_at
from verifications
where moderation = 'terbit';

-- 8. Hak jawab perangkat desa
create table responses (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  uploaded_by uuid not null references profiles(id),
  body text not null check (char_length(body) <= 1000),
  photo_path text,
  created_at timestamptz not null default now()
);
alter table responses enable row level security;
create policy publik_baca_tanggapan on responses for select using (true);
```

## 9. Keamanan dan kehati-hatian

- RLS aktif di semua tabel, dan penulisan hanya lewat route handler (service role). Policy publik di v1 untuk verifications ternyata membuka user\_id dan koordinat bukti warga; v2 menutupnya lewat view public\_verifications. Jangan membuat ulang policy lama.
- Tidak menyimpan KTP, nomor identitas, atau nama petugas di kolom bebas. Nama akun warga boleh samaran.
- Koordinat bukti warga tidak ditampilkan ke publik; yang tampil hanya status dalam radius dan jaraknya.
- Foto: ingatkan agar tidak memotret wajah orang. Foto demo diambil sendiri.
- Rulebook menegaskan tanggung jawab keamanan data pengguna ada pada peserta: bucket penyimpanan baca publik dan tulis hanya lewat server, rate limit, dan cadangan data seed.
- Hak jawab dan bahasa netral mengurangi risiko pencemaran nama. Ini kehati-hatian praktis, bukan nasihat hukum.
- Data demo: desa dengan nama jelas fiktif dan badge DEMO di semua halaman. Angka APBDes boleh berbasis infografis publik, tetapi foto, status “tidak sesuai”, dan temuan harus jelas data demo, jangan menempel ke desa sungguhan.
- Keterbatasan yang jujur: GPS bisa dipalsukan dan warga asli bisa dibayar. App memperkuat bukti dan mempersulit kecurangan, bukan menghilangkannya.

## 10. Spesifikasi teknis

- Stack: Next.js (App Router), Supabase (Auth, Postgres dengan RLS, Storage), MapLibre, D3 atau Recharts untuk treemap, hosting Vercel. Satu repo GitHub (monorepo).
- Kamera: getUserMedia, tanpa input file galeri. Lokasi: Geolocation API dengan enableHighAccuracy. HTTPS wajib.
- Jarak: haversine di route handler; geofence default 50 m per proyek.
- Waktu: diisi server (taken\_at dan evidence\_taken\_at), bukan jam perangkat.
- Foto: dikompres di klien, watermark koordinat dan jam digambar di canvas sebelum unggah.
- Performa: halaman publik memakai server components dan cache; gambar galeri di-lazy-load.
- Uji di HP asli (Android dan iOS) sebelum video direkam, karena kamera dan GPS sering bermasalah di perangkat nyata.
- Tanpa template UI dan tanpa website builder (ketentuan lomba).

## 11. Pemetaan ke rubrik penilaian

| Kriteria | Bobot | Jawaban JejakDana |
| --- | --- | --- |
| Fungsionalitas dan kinerja | 30% | Alur lengkap yang benar-benar jalan (foto, geofence, verifikasi, lencana, draf), aturan bisnis deterministik, diuji di HP asli |
| Kesesuaian tema dan solusi | 25% | Transparansi dan akuntabilitas Dana Desa; dasar Permendagri dan modus KPK/ICW; peta modus (bagian 7) |
| UI/UX dan estetika | 25% | Treemap, peta, linimasa, bar dana cair vs progres, bahasa visual konsisten; desain sendiri tanpa template |
| Video demo | 20% | Skenario 3 menit (bagian 13) dengan momen “foto vs klaim” |

## 12. Data seed demo

Satu desa fiktif berlabel DEMO, lima bidang APBDes (cek pembagiannya dengan infografis desa yang dipakai), dan sekitar 12 proyek. Skenario yang sengaja ditanam:

| Proyek (fiktif) | Skenario | Hasil |
| --- | --- | --- |
| Jalan RT 3 (2026) | Dana cair 70%, progres 30%, tiga suara valid “tidak sesuai” | Merah, draf laporan aktif |
| Jalan RT 3 (2025, titik sama) | Anggaran ganda | Kuning dan chip Titik ganda |
| Drainase RT 5 | Foto di dalam radius, verifikasi “sesuai” | Hijau |
| Balai dusun | Foto di luar radius | Kuning |
| Pagar makam | Harga per satuan jauh di atas proyek sejenis | Chip Harga per satuan tinggi |
| Dua proyek lain | Belum ada foto | Abu |

Foto demo diambil sendiri (jalan, saluran, bangunan di sekitar tim), bukan foto desa sungguhan.

## 13. Skenario video demo (sekitar 3 menit)

Cek batas durasi dan format di rulebook sebelum merekam.

1. 0:00–0:20: masalah, baliho vs kenyataan.
2. 0:20–0:50: beranda desa, treemap, peta.
3. 0:50–1:20: proyek Jalan RT 3, dana cair 70% sementara progres 30%.
4. 1:20–1:50: perangkat desa mengunggah foto (kamera, lokasi, hasil “Terverifikasi lokasi”).
5. 1:50–2:25: warga mengisi fakta dan dua foto; setelah suara ketiga yang valid, lencana berubah merah.
6. 2:25–2:45: draf laporan, salin, buka LAPOR!.
7. 2:45–3:00: Titik ganda dan harga per satuan; penutup: memberi bukti, bukan menuduh.

## 14. Jadwal dan pembagian kerja

Hari ini 29 November, sisa sekitar 20 hari sampai 18 Desember.

| Periode | Target |
| --- | --- |
| 29 Nov–3 Des | Skema v2, seed desa fiktif (termasuk kasus ganda dan harga mencolok), auth dan peran, halaman desa dan proyek (baca), peta |
| 4–9 Des | Alur foto (kamera, lokasi, watermark, geofence, waktu server), unggah progres, tandai termin |
| 10–14 Des | Verifikasi warga v2, ringkasan dan lencana, aturan asimetris, akun baru tidak dihitung, rate limit, Titik ganda, harga per satuan, tanggapan desa, draf laporan, moderasi |
| 15–16 Des | Polish, responsive, performa, uji HP asli, rekam video, deploy final |
| 17–18 Des | Buffer dan pengumpulan. Jangan submit di menit terakhir |

Urutan pemotongan jika mepet: (1) harga per satuan, (2) badge pola tidak biasa, (3) UI moderasi (cukup lewat dashboard Supabase). Yang tidak boleh dipotong: foto dan geofence, verifikasi, aturan asimetris, Titik ganda, hak jawab.

Pembagian kerja (3 jalur; jika tim dua orang, gabungkan B dan C):

- Jalur A, front dan desain: halaman publik (F01 sampai F05), treemap, peta, bahasa visual.
- Jalur B, backend: skema, seed, route handler unggah, aturan verifikasi dan view (F06, F07, F17, F18).
- Jalur C, alur kamera: F08 sampai F10 dan F12 sampai F14, serta QA di HP asli.

## 15. Pertanyaan juri dan jawabannya

**Bagaimana kalau warga dibayar kontraktor?** Tidak bisa dicegah 100%. Karena itu bendera hanya dinyalakan suara “tidak sesuai” yang valid (bukti foto dalam radius, akun lama, akun berbeda), suara “sesuai” tidak bisa membatalkannya, ada hak jawab, dan pembuktian akhir diserahkan ke Inspektorat atau Ombudsman.

**Kenapa tidak verifikasi KTP?** KTP tidak membedakan warga asli yang dibayar, dan menyimpan KTP menambah beban keamanan data. Kami memilih bukti kehadiran (foto, lokasi, waktu server) alih-alih identitas.

**GPS bisa dipalsukan?** Ya. Lapisannya: kamera langsung, waktu server, geofence, dua foto, dan pola suara. Kami menyebutnya bukti yang diperkuat, bukan bukti mutlak.

**Apa bedanya dengan Jaga Desa dan dashboard yang ada?** Yang ada umumnya menampilkan data anggaran dan pelaporan. JejakDana menambahkan verifikasi lapangan dua arah yang bisa diuji publik, plus deteksi pola (titik ganda, harga per satuan).

**Bagaimana mencegah fitnah?** Bahasa netral, tanpa nama orang, minimal tiga suara valid, hak jawab, dan moderasi.

**Dari mana datanya?** Desa fiktif berlabel DEMO dengan angka berbasis infografis APBDes publik. Penerapan nyata bergantung pada kerja sama desa atau data resmi.

## 16. Checklist ketentuan lomba

- Web di-hosting dan bisa diakses publik lewat tautan.
- Kode di GitHub dalam satu monorepo.
- Video demo lewat Google Drive dengan akses viewer.
- Tanpa template dan tanpa website builder; karya orisinal, belum pernah dipublikasikan atau diikutkan lomba sejenis.
- AI boleh dipakai, tetapi tim harus bisa menjelaskan kodenya.
- Pendaftaran Gelombang II (Rp85.000 per tim) ditutup 17 Desember. Kedua rulebook berbeda soal tanggal awal gelombang, jadi konfirmasi ke panitia bila perlu.
- Pengumpulan sebelum 18 Desember 2026 pukul 23.59 WIB.

## 17. Sumber

- KPK, lima modus korupsi dana desa (TIMES Indonesia, Mei 2026): https://timesindonesia.co.id/peristiwa-nasional/590972/kpk-ungkap-lima-modus-korupsi-dana-desa-rp681-triliun-sudah-digelontorkan-selama-10-tahun
- KPK, laporan fiktif hingga mark up (iNews/RCTI+, 14 Okt 2026): https://www.rctiplus.com/news/detail/inews/5493441/kpk-bongkar-modus-korupsi-di-desa--laporan-fiktif-hingga-mark-up-harga
- ICW, ragam modus korupsi 2024 (GoodStats): https://data.goodstats.id/statistic/simak-ragam-modus-korupsi-di-indonesia-2024-eqesT
- ICW, pola penyelewengan dana desa selain desa fiktif (Tirto): https://tirto.id/pola-penyelewengan-dana-desa-selain-desa-fiktif-menurut-icw-ellb
- Jaga Desa terintegrasi dengan Sistem Keuangan Desa (Republika): https://ekonomi.republika.co.id/berita/tdubk9416/tingkatkan-transparansi-dana-desa-kini-diawasi-lewat-aplikasi
- e-Gov Desa Pemprov Sumut: https://sirinovsmart.sumutprov.go.id/frontpage/detailInovasi-1745.html
- Rulebook General: https://techcomfest.ukmpcc.org/pdf/rulebook/General%20Rulebook%20Techcomfest%202027.pdf
- Rulebook Web App: https://techcomfest.ukmpcc.org/pdf/rulebook/Rulebook%20WEB%20APP%20Techcomfest%202027.pdf
