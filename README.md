# JejakDana

Web app transparansi Dana Desa. Perangkat desa memotret progres proyek di lokasi, warga mengecek langsung di lapangan, dan setiap rupiah yang sudah cair disandingkan dengan pekerjaan yang benar-benar terlihat.

Karya untuk Techcomfest 2027, Web Application Competition, Sub-Tema 1 (Smart Governance & Public Service).

> Semua desa, proyek, angka, dan foto di aplikasi ini adalah **data demo**. Desa Contoh Makmur adalah desa fiktif. Foto bertanda "Foto ilustrasi" bukan bukti lapangan sungguhan.

## Masalah yang dijawab

Desa wajib mengumumkan realisasi APBDes, biasanya lewat baliho atau infografis. Tetapi warga tidak punya cara praktis untuk memeriksa apakah "Rp150 juta untuk jalan RT 3" benar-benar dikerjakan, sesuai volume, dan sebanding dengan dana yang sudah dicairkan.

Dashboard anggaran sudah banyak. JejakDana menambahkan satu lapisan: **verifikasi lapangan dua arah**. Klaim perangkat desa diuji dengan bukti warga, memakai aturan yang sulit dikalahkan oleh suara bayaran.

JejakDana menyajikan dugaan yang terdokumentasi, bukan vonis. Pemeriksaan resmi tetap di Inspektorat, Ombudsman, atau aparat yang berwenang.

## Cara kerjanya

1. **Perangkat desa mengunggah progres.** Foto diambil dari kamera HP di lokasi (tanpa galeri), lokasinya dicocokkan dengan titik atau ruas proyek, dan waktunya dicatat server.
2. **Warga mengecek di lapangan.** Warga berdiri dalam radius 50 m dari titik proyek atau bagian terdekat pada ruas yang terdaftar, mengambil dua foto (gambaran luas dan detail pekerjaan), menjawab apakah papan proyek terpasang, lalu menilai sesuai atau tidak sesuai.
3. **Lencana berubah otomatis.** Proyek jadi merah ("Perlu tindak lanjut") kalau minimal 3 akun berbeda yang berumur 7 hari atau lebih menilai "tidak sesuai" dengan dua foto dari dalam radius. Penilaian biasa tidak menutup temuan. Setiap pembaruan membuka putaran baru dengan hitungan sendiri. Temuan lama tetap terhubung ke bukti dan jawaban desa pada putaran asal. Jawaban desa menandai temuan sebagai menunggu cek ulang. Ketika moderasi mengurangi jumlah bukti sah hingga kurang dari tiga, temuan masuk peninjauan.
4. **Desa punya hak jawab.** Perangkat desa bisa menulis tanggapan resmi yang tampil di samping laporan warga.
5. **Warga bisa melapor ke kanal resmi.** Aplikasi menyusun draf laporan siap salin untuk LAPOR!.

### Penutupan lewat cek perbaikan warga

1. Di panel desa, pilih temuan pada tab Hak Jawab dan lampirkan foto perbaikan. Unggah juga progres baru dengan lokasi valid setelah temuan dibuka.
2. Di halaman proyek, pilih **Tindak lanjut warga → Cek perbaikan di lokasi** sebelum mengirim penilaian biasa. Satu akun hanya memiliki satu penilaian pada setiap putaran. Setiap cek terkait satu temuan.
3. Sedikitnya tiga akun warga berbeda berusia minimal tujuh hari di luar pelapor asal harus memilih **Sudah teratasi** pada putaran yang sama. Masing-masing harus mengirim dua foto baru dengan GPS akurat dalam 50 m dari bukti asal. Semua lokasi sumber harus terwakili dan tidak boleh ada sanggahan yang memenuhi syarat pada putaran itu.
4. Penutupan mengikuti bukti yang masih terbit. Jika konfirmasi yang tersisa kurang dari tiga, temuan terbuka kembali. Sinyal lain seperti selisih anggaran tetap berlaku. Riwayat satu foto dipertahankan terpisah tanpa mengisi foto buatan.

Untuk pekerjaan memanjang, isi kolom `projects.route_points` dari data survei sebagai larik 2–500 titik berurutan dengan properti numerik `lat` dan `lng`. Selama jalur belum tersedia, sistem memakai titik proyek. Hanya CM-01 di desa demo yang memperoleh jalur simulasi 600 m. Saat menggantinya dengan hasil survei, set `demo_route` ke false.

### Progres fisik dan cek ulang

Perangkat desa mengisi **total pekerjaan selesai sejak awal proyek**. Misalnya, 180 m dari target 600 m menghasilkan progres fisik 30%. Server memeriksa satuan dan target, menyimpan ukuran saat pelaporan, lalu membulatkan persentase. Hanya volume penuh yang menghasilkan 100%. Penurunan volume memerlukan alasan koreksi, termasuk jika hasil pembulatan sama. Proyek tanpa target terukur, satu unit tunggal, atau pekerjaan berbentuk paket tetap memakai persentase manual.

Di halaman proyek, pilih **Cek ulang temuan** untuk membandingkan pengamatan dengan laporan warga lain. Setelah pengecekan lokasi dan dua foto baru, warga menilai laporan desa dan memilih apakah temuannya menguatkan, berbeda, atau menunjukkan perkembangan. Satu akun hanya dapat mengirim satu penilaian per pembaruan desa, baik lewat cek biasa maupun cek ulang.

Perkiraan warga memakai nilai tengah volume dari minimal tiga akun berbeda pada pembaruan terbaru. Hanya laporan terbit dalam radius 50 m, akurasi GPS maksimal 100 m, dan usia akun minimal tujuh hari saat mengirim yang dihitung. Perkiraan ini ditampilkan terpisah dari laporan desa dan dana cair. Pilihan cek ulang tidak memberi suara tambahan untuk status merah.

## Peran

| Peran | Bisa melakukan | Cara masuk |
| --- | --- | --- |
| Pengunjung | Melihat anggaran, peta, daftar proyek, dan detail bukti | Tanpa login |
| Warga | Mengecek proyek di lapangan | Tautan sekali pakai lewat email, atau akun contoh Warga #701 |
| Perangkat desa | Unggah progres, tandai termin cair, tulis hak jawab | Tautan email akun perangkat desa (non-demo), atau akun demo + kode petugas |
| Admin | Menyembunyikan atau memulihkan laporan yang melanggar | Tautan email akun admin (non-demo), atau akun demo + kode petugas |

Nama dan email warga tidak pernah tampil ke publik. Yang tampil hanya label anonim (misalnya Warga #3F9A2) dan usia akun.

## Teknologi

- Next.js 15 (App Router) dan React 19, TypeScript
- Tailwind CSS 4
- Supabase: Postgres dengan RLS, Storage untuk foto bukti, Auth untuk login email warga
- zod untuk validasi di setiap route handler
- GSAP untuk gerak, otomatis mati kalau pengguna memilih "kurangi gerakan"
- MapLibre GL JS dengan peta dasar OpenStreetMap dan citra Esri untuk peta proyek interaktif
- Bun untuk instalasi paket dan tes

Fitur peramban yang dipakai: `getUserMedia` untuk kamera, Geolocation API dengan akurasi tinggi, dan canvas untuk kompresi, sensor blok hitam penuh berbasis perangkat (`@mediapipe/tasks-vision`) plus kuas sensor manual, sidik gambar dHash, serta cap waktu dan lokasi pada foto.

## Menjalankan di komputer sendiri

Butuh [Bun](https://bun.sh) dan satu proyek Supabase.

```bash
git clone https://github.com/gotohub-html/JejakDana.git
cd JejakDana
bun install
cp .env.local.example .env.local   # lalu isi nilainya
bun run dev
```

Buka http://localhost:3000.

### Menyiapkan database

Di Supabase SQL Editor, jalankan berurutan:

1. `supabase/migrations/0001_init_jejakdana.sql`
2. `supabase/migrations/0002_summary_latest_claim.sql`
3. `supabase/migrations/0003_verification_facts.sql`
4. `supabase/migrations/0004_private_storage_and_quorum.sql`
5. `supabase/migrations/0005_mvp_integrity_and_limits.sql`
6. `supabase/migrations/0006_grant_service_role.sql`
7. `supabase/migrations/0007_hardening_and_staff.sql`
8. `supabase/migrations/0008_work_volume_and_peers.sql`
9. `supabase/migrations/0009_persistent_findings.sql`
10. `supabase/migrations/0010_citizen_resolution.sql`
11. `supabase/seed.sql` (data demo Desa Contoh Makmur)

Untuk instalasi yang sudah menjalankan 0009, terapkan 0010 tanpa mengulang seed. Jalankan `supabase/tests/work_volume_and_peers.sql`, `supabase/tests/audit_claim_history.sql` dan `supabase/tests/citizen_resolution.sql` hanya di PostgreSQL lokal dengan data contoh. Ketiga tes membatalkan transaksi setelah pemeriksaan.

Migrasi mengatur bucket Storage `evidence-photos` menjadi privat. Semua foto bukti disajikan lewat route handler `/api/evidence` setelah pemeriksaan moderasi agar laporan yang disembunyikan tidak bisa dibuka publik.

### Variabel lingkungan

| Nama | Isi |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | URL proyek Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Anon key Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | Service role key. Hanya dipakai di server, jangan pernah dibuka ke klien |
| `SUPABASE_STORAGE_BUCKET` | `evidence-photos` |
| `JEJAKDANA_SESSION_SECRET` | Minimal 32 karakter acak (`openssl rand -hex 32`). Wajib di produksi |
| `JEJAKDANA_OFFICIAL_CODE` | Kode akses khusus untuk masuk sebagai perangkat desa |
| `JEJAKDANA_ADMIN_CODE` | Kode akses khusus untuk masuk sebagai admin moderasi (harus berbeda dari kode perangkat) |
| `JEJAKDANA_ALLOW_DEMO_LOGIN` | `true` hanya untuk demo lokal agar akun demo dan kode demo dapat dipakai (`false` atau kosong di produksi untuk memblokir seluruh login dan sesi demo) |
| `JEJAKDANA_DEFAULT_VILLAGE_ID` | Opsional. ID desa bawaan untuk pendaftaran warga email baru saat ada lebih dari satu desa (jika kosong, desa non-demo tunggal dipilih otomatis atau dibiarkan `null` bila multi-desa) |
| `ALLOW_DEMO_RESET` | `true` hanya untuk laptop sendiri. Mengizinkan admin mereset data demo |
| `NEXT_PUBLIC_DEMO_TOOLS` | `true` hanya untuk merekam video demo. Memunculkan GPS dan foto simulasi |

### Login email warga

Di dasbor Supabase, buka **Authentication > URL Configuration**:

- **Site URL**: domain produksi, misalnya `https://jejakdana.vercel.app`
- **Redirect URLs**: `https://jejakdana.vercel.app/auth/callback**` dan `http://localhost:3000/auth/callback**`

Pengirim email bawaan Supabase hanya bisa mengirim beberapa email per jam. Pasang SMTP sendiri (misalnya Resend atau Brevo) sebelum aplikasi dinilai.

### Penyediaan akun perangkat desa dan admin non-demo

Di lingkungan non-demo (`JEJAKDANA_ALLOW_DEMO_LOGIN=false`), seluruh login demo ditolak. Petugas desa dan admin masuk lewat tautan email individu menggunakan akun yang sudah ditetapkan di Supabase Auth dan tabel `profiles`:

1. Buat pengguna pada **Authentication > Users** di Supabase (atau biarkan pengguna masuk sekali terlebih dahulu sehingga profil dasar terbentuk), lalu catat UUID pengguna (`auth.users.id`).
2. Tetapkan peran dan desa pada tabel `profiles` lewat SQL Editor:

```sql
insert into profiles (id, village_id, role, display_name, role_label, email)
values (
  '<AUTH_USER_UUID>',
  '<VILLAGE_ID>',
  'perangkat_desa',
  'Sekretaris Desa Sukamaju',
  'Perangkat desa',
  'sekdes@sukamaju.desa.id'
)
on conflict (id) do update set
  village_id = excluded.village_id,
  role = excluded.role,
  display_name = excluded.display_name,
  role_label = excluded.role_label,
  email = excluded.email;
```

Untuk moderator lintas desa (`role = 'admin'`), isi `village_id` dengan `null` (akses moderasi lintas desa) atau isi `<VILLAGE_ID>` tertentu jika dibatasi ke satu desa. Pendaftaran mandiri tanpa baris `profiles` yang ditetapkan admin database selalu dibuat sebagai `warga`.

## Perintah

| Perintah | Fungsi |
| --- | --- |
| `bun run dev` | Server pengembangan |
| `bun run build` | Build produksi |
| `bun run typecheck` | Cek tipe TypeScript |
| `bun test` | Tes unit di `src/lib/__tests__` |

## Struktur folder

```
src/
  app/                 Halaman dan route handler (App Router)
    api/               Semua penulisan data lewat sini, dengan service role
    auth/callback/     Tujuan tautan login email
    proyek/[code]/     Detail proyek, cek lapangan, draf laporan
    kelola/            Panel perangkat desa
    admin/moderasi/    Moderasi laporan warga
  components/          Komponen antarmuka
    cek/               Bagian wizard cek lapangan warga
    kelola/            Tab panel perangkat desa
  lib/                 Logika domain: lencana, geofence, kamera, sesi, akses data
supabase/
  migrations/          Skema database berurutan
  schema.sql           Skema lengkap terbaru
  seed.sql             Data demo
anti-slop/             Catatan audit desain dan kode
```

## Keamanan dan privasi

- RLS aktif di semua tabel. Klien hanya membaca lewat view publik. Semua penulisan lewat route handler di server.
- View `public_verifications` menutup id akun, sidik foto, dan koordinat bukti warga. Publik hanya melihat jarak dan status dalam radius.
- Waktu foto dan tanggal termin cair memakai jam server, bukan jam perangkat.
- Maksimal 5 laporan per jam per akun (dijaga atomik di database), 15 unggahan per jam per perangkat, satu suara per akun per klaim progres, dan ukuran foto dibatasi.
- Tidak ada KTP atau nomor identitas yang disimpan.

## Keterbatasan

- Radius lokasi, kamera perangkat, dan kuorum warga adalah sinyal pendukung untuk mempersempit manipulasi, bukan jaminan mutlak keberadaan fisik atau kebenaran di lapangan. GPS bisa dipalsukan dan warga bisa dibayar.
- Sensor tubuh dan wajah otomatis berupaya menutup orang pada foto dengan blok hitam pekat, namun pantulan cermin/kaca atau sudut tertentu bisa terlewat sehingga tersedia kuas sensor manual sebelum foto dikirim. Pengguna tetap diminta tidak memotret wajah orang.
- Peta proyek memakai koordinat desa serta ubin peta eksternal (OpenStreetMap dan Esri) yang bergantung pada akurasi GPS perangkat dan koneksi jaringan.

## Tim

Tim Bismillah, JejakDana, Techcomfest 2027.
