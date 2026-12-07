# JejakDana

Web app transparansi Dana Desa. Perangkat desa memotret progres proyek di lokasi, warga mengecek langsung di lapangan, dan setiap rupiah yang sudah cair disandingkan dengan pekerjaan yang benar-benar terlihat.

Karya untuk Techcomfest 2027, Web Application Competition, Sub-Tema 1 (Smart Governance & Public Service).

> Semua desa, proyek, angka, dan foto di aplikasi ini adalah **data demo**. Desa Contoh Makmur adalah desa fiktif. Foto bertanda "Foto ilustrasi" bukan bukti lapangan sungguhan.

## Masalah yang dijawab

Desa wajib mengumumkan realisasi APBDes, biasanya lewat baliho atau infografis. Tetapi warga tidak punya cara praktis untuk memeriksa apakah "Rp150 juta untuk jalan RT 3" benar-benar dikerjakan, sesuai volume, dan sebanding dengan dana yang sudah dicairkan.

Dashboard anggaran sudah banyak. JejakDana menambahkan satu lapisan: **verifikasi lapangan dua arah**. Klaim perangkat desa diuji dengan bukti warga, memakai aturan yang sulit dikalahkan oleh suara bayaran.

JejakDana menyajikan dugaan yang terdokumentasi, bukan vonis. Pemeriksaan resmi tetap di Inspektorat, Ombudsman, atau aparat yang berwenang.

## Cara kerjanya

1. **Perangkat desa mengunggah progres.** Foto diambil dari kamera HP di lokasi (tanpa galeri), lokasinya dicocokkan dengan titik proyek, dan waktunya dicatat server.
2. **Warga mengecek di lapangan.** Warga berdiri dalam radius 50 m dari titik proyek, mengambil dua foto (gambaran luas dan detail pekerjaan), menjawab apakah papan proyek terpasang, lalu menilai sesuai atau tidak sesuai.
3. **Lencana berubah otomatis.** Proyek jadi merah ("Perlu tindak lanjut") kalau minimal 3 akun berbeda yang berumur 7 hari atau lebih menilai "tidak sesuai" dengan foto dari dalam radius. Suara "sesuai" tidak pernah membatalkan merah. Klaim progres baru membuka penilaian baru.
4. **Desa punya hak jawab.** Perangkat desa bisa menulis tanggapan resmi yang tampil di samping laporan warga.
5. **Warga bisa melapor ke kanal resmi.** Aplikasi menyusun draf laporan siap salin untuk LAPOR!.

Selisih antara dana cair dan progres fisik ditampilkan di setiap proyek sebagai "meteran": dua batang di garis ukur yang sama, dengan selisihnya ditandai.

## Peran

| Peran | Bisa melakukan | Cara masuk |
| --- | --- | --- |
| Pengunjung | Melihat anggaran, peta, daftar proyek, dan detail bukti | Tanpa login |
| Warga | Mengecek proyek di lapangan | Tautan sekali pakai lewat email, atau akun contoh Warga #701 |
| Perangkat desa | Unggah progres, tandai termin cair, tulis hak jawab | Akun demo + kode petugas |
| Admin | Menyembunyikan atau memulihkan laporan yang melanggar | Akun demo + kode petugas |

Nama dan email warga tidak pernah tampil ke publik. Yang tampil hanya label anonim (misalnya Warga #3F9A2) dan usia akun.

## Teknologi

- Next.js 15 (App Router) dan React 19, TypeScript
- Tailwind CSS 4
- Supabase: Postgres dengan RLS, Storage untuk foto bukti, Auth untuk login email warga
- zod untuk validasi di setiap route handler
- GSAP dan Lenis untuk gerak, otomatis mati kalau pengguna memilih "kurangi gerakan"
- Bun untuk instalasi paket dan tes

Fitur peramban yang dipakai: `getUserMedia` untuk kamera, Geolocation API dengan akurasi tinggi, dan canvas untuk kompresi, upaya buram wajah, sidik gambar dHash, serta cap waktu dan lokasi pada foto.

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
4. `supabase/seed.sql` (data demo Desa Contoh Makmur)

Migrasi pertama sudah membuat bucket Storage `evidence-photos` dengan akses baca publik.

### Variabel lingkungan

| Nama | Isi |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | URL proyek Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Anon key Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | Service role key. Hanya dipakai di server, jangan pernah dibuka ke klien |
| `SUPABASE_STORAGE_BUCKET` | `evidence-photos` |
| `JEJAKDANA_SESSION_SECRET` | Minimal 32 karakter acak (`openssl rand -hex 32`). Wajib di produksi |
| `JEJAKDANA_STAFF_CODE` | Kode yang dibagikan ke perangkat desa dan admin untuk masuk |
| `ALLOW_DEMO_RESET` | `true` hanya untuk laptop sendiri. Mengizinkan admin mereset data demo |
| `NEXT_PUBLIC_DEMO_TOOLS` | `true` hanya untuk merekam video demo. Memunculkan GPS dan foto simulasi |

### Login email warga

Di dasbor Supabase, buka **Authentication > URL Configuration**:

- **Site URL**: domain produksi, misalnya `https://jejakdana.vercel.app`
- **Redirect URLs**: `https://jejakdana.vercel.app/auth/callback**` dan `http://localhost:3000/auth/callback**`

Pengirim email bawaan Supabase hanya bisa mengirim beberapa email per jam. Pasang SMTP sendiri (misalnya Resend atau Brevo) sebelum aplikasi dinilai.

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
- Maksimal 5 laporan per jam per akun, satu suara per akun per klaim progres, dan ukuran foto dibatasi.
- Tidak ada KTP atau nomor identitas yang disimpan.

## Keterbatasan

- GPS bisa dipalsukan dan warga bisa dibayar. JejakDana mempersulit kecurangan, tetapi tidak menghilangkannya.
- Buram wajah otomatis tidak selalu berhasil, terutama untuk wajah kecil atau dari samping. Pengguna tetap diminta tidak memotret wajah orang.
- Peta desa berupa gambar ilustrasi dengan titik proyek, bukan peta interaktif berbasis koordinat asli.

## Tim

Tim JejakDana, Techcomfest 2027.
