# Verifikasi MVP JejakDana

## 12 Desember 2026 — Verifikasi commit `a2a3231`

**Demo satu desa layak dilanjutkan.** Empat temuan sebelumnya sudah ditangani di kode dan tes lokal. Pemulihan logout baru teruji ketika proses yang memiliki antrean tetap hidup. Bagian audit sebelumnya disimpan sebagai riwayat.

### Prioritas sebelum menggunakan data nyata

1. **Draf bisa salah menyebut desa.** Dalam uji lokal dengan proyek sintetis UJI-02, nama proyek menjadi “Saluran Air Desa Uji B”, tetapi kepala laporan tetap menyebut Desa Contoh Makmur dan data demo. [Pembuat draf](../src/lib/anomaly.ts#L432) menyimpan kalimat tersebut secara tetap. Ambil nama desa, kecamatan, kabupaten, dan status demo dari desa pemilik proyek. Uji draf dua desa termasuk hasil salin dan unduh.
2. **Pemulihan logout belum terjamin lintas proses.** [Antrean pencabutan](../src/lib/auth.ts#L77) tinggal di memori proses. [Endpoint logout](../src/app/api/auth/session/route.ts#L81) mengambil keputusan dari antrean lokal. [Tes pemulihan](../src/lib/__tests__/security-audit.test.ts#L1277) menyinkronkan antrean pada proses asal. Saat proses itu berhenti atau permintaan ulang tiba di proses lain, hasil sukses belum membuktikan pencabutan sesi awal. Gunakan pencatatan yang tahan restart dan verifikasi hasil per sesi. Uji dengan dua proses independen, gangguan sementara, dan restart. [Pedoman sesi OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html#manual-session-expiration).
3. **Tautan proyek pada instalasi multidesa berisiko 404.** [Panel perangkat](../src/app/kelola/page.tsx#L39) memakai desa petugas. [Halaman detail](../src/app/proyek/[code]/page.tsx#L123), [verifikasi](../src/app/proyek/[code]/cek/page.tsx#L24) dan [draf](../src/app/proyek/[code]/lapor/page.tsx#L24) mencari proyek dalam desa bawaan. Tentukan desa dari kode proyek yang unik dan pertahankan cakupan akses. Uji dari panel desa kedua sampai ke tautan bukti publik. Temuan ini berasal dari peninjauan kode.

### Lima perbaikan sebelumnya

| Area | Verifikasi |
|---|---|
| [Pendaftaran warga](../src/lib/auth.ts#L616) | Pemilihan desa mengikuti konfigurasi dan daftar desa. Tes mencakup desa tunggal, campuran, banyak desa dan data kosong. |
| [Moderasi](../src/app/admin/moderasi/page.tsx#L17) dan [foto tersembunyi](../src/app/api/evidence/route.ts#L160) | Pemeriksaan desa tersedia pada kedua jalur. Tes fungsi dengan dua desa sintetis lulus. |
| [Kualitas bukti](../src/lib/supabase/storage.ts#L216) | Tes membuktikan berkas rusak dan layanan dekode yang gagal menghentikan penyimpanan simulasi. |
| [Login demo](../src/lib/auth.ts#L431) | Harus aktif eksplisit. Tes penolakan sesi lama dan penyembunyian daftar akun saat dinonaktifkan lulus. |
| [Logout](../src/lib/session-events.ts#L27) | UI membedakan penghapusan cookie dari pencabutan server dan menyediakan sinkronisasi ulang. Batas lintas proses dicatat di atas. |

### Bukti dan batas pengujian

- Bun melaporkan 81 tes lulus, 769 pemeriksaan, dan 0 kegagalan. TypeScript lulus. Audit dependensi tidak menemukan kerentanan dikenal pada 142 paket.
- Login demo admin dan perangkat desa, pembacaan sesi, serta panel moderasi dan hak jawab menghasilkan HTTP 200 dengan peran dan konten yang sesuai. Pemeriksaan Supabase hanya baca menemukan satu desa demo dan bucket privat. Mode demo, alat simulasi dan izin reset aktif secara lokal.
- Chrome dengan pengurangan gerak membuka pemilih proyek, menuju draf CM-01 dan memulihkan suntingan sesudah muat ulang. Pada lebar 375, 390, 768, 1280 dan 1440 piksel tidak terlihat luapan horizontal di editor. Pemeriksa visual pemilih proyek memberi satu kegagalan aturan font Plus Jakarta Sans dan 16 peringatan terkait format layar, kartu berulang, teks 12 px dan lebar tautan. Prioritaskan teks kecil dan area sentuh. Keseragaman daftar dan font mengikuti desain yang ada.
- Belum diuji pada dua desa nyata, dua proses server terpisah, login tautan email, kamera HP fisik, pembaca layar, performa produksi, atau alur unggah sampai moderasi langsung. Tidak ada perubahan kode aplikasi maupun pengiriman laporan.

### Opsi bantuan AI untuk F08

Tempatkan **Bantu susun permintaan klarifikasi** di [editor draf](../src/components/LaporClient.tsx#L255). Sediakan pratinjau, pilihan pakai atau abaikan, dan pemulihan teks semula. Batasi keluaran ke paragraf permohonan. Pertahankan identitas proyek, angka, tautan, perhitungan kuorum dan status dari aplikasi. Gunakan hanya kategori temuan publik yang diperlukan. Hindari mengirim isi draf pribadi, identitas warga, foto atau koordinat. Pastikan penyuntingan, salin dan unduh tetap berjalan tanpa AI. Warga memutuskan sendiri kapan laporan dikirim.

[Panduan resmi Techcomfest 2027 bagian G.6](https://techcomfest.ukmpcc.org/pdf/rulebook/Rulebook%20WEB%20APP%20Techcomfest%202027.pdf#page=6) mengatur penggunaan AI dalam pembuatan aplikasi. Izin khusus untuk perubahan ide setelah pendaftaran belum terkonfirmasi. Jelaskan fungsi tambahan ini saat demo bila digunakan.

## 12 Desember 2026 — Audit ulang setelah perubahan 0007

**Keputusan rilis.** Demo satu desa bisa dilanjutkan. Tunda penerimaan data warga sungguhan sampai pendaftaran tanpa data contoh, isolasi desa, dan validasi bukti lolos di staging. Audit mencakup perubahan lokal yang belum di-commit pada cabang `m0ndexy` dengan dasar `6ad87e2`. Bagian sebelumnya adalah riwayat.

### Temuan yang masih relevan

| Prioritas | Dampak dan bukti dari kode | Kriteria selesai |
|---|---|---|
| Tinggi · warga baru | [Pembuatan profil email](../src/lib/auth.ts#L561) selalu mengisi `SEED_VILLAGE.id`. [Relasi profil](../supabase/schema.sql#L69) mensyaratkan desa tersebut ada. Di instalasi tanpa Desa Contoh Makmur, pembuatan profil pertama akan gagal. Bila desa contoh masih ada, warga baru dikaitkan ke desa contoh. | Gunakan desa yang ditentukan server atau biarkan kosong sampai dipilih dan diverifikasi. Uji login pertama hingga membuka formulir laporan dengan satu desa nyata tanpa seed di staging. |
| Tinggi · akses lintas desa | [Perubahan moderasi](../src/lib/store.ts#L1703) memeriksa penugasan desa. [Halaman moderasi](../src/app/admin/moderasi/page.tsx#L15) meminta [seluruh proyek dan laporan tersembunyi](../src/lib/store.ts#L653) untuk admin. [Akses foto tersembunyi](../src/app/api/evidence/route.ts#L143) juga hanya memeriksa peran setelah sesi valid. Ringkasan publik mengambil satu desa dan seluruh proyek sehingga angka juga bisa tercampur. Risiko ini bersyarat, instalasi saat ini hanya memiliki satu desa demo. | Batasi kueri dan akses berkas sesuai desa serta aturan demo. Uji dua desa dengan data sintetis. Pastikan admin desa A hanya menerima laporan dan foto tersembunyi milik A, dan ringkasan publik konsisten per desa. |
| Sedang · mutu bukti | [Penghitungan dHash](../src/lib/server-image.ts#L243) menghasilkan `null` saat gambar tidak dapat didekode. [Unggahan](../src/lib/supabase/storage.ts#L191) tetap berlanjut. [Pemeriksaan kemiripan](../src/lib/store.ts#L385) memerlukan dua dHash valid. SHA tetap diperiksa, tetapi [penyimpanan](../src/lib/store.ts#L1205) dapat menggunakan nilai pengganti nol. | Bedakan kegagalan membaca gambar dan kegagalan layanan. Hentikan unggahan sebelum penyimpanan jika bukti tidak dapat dibaca. Uji berkas rusak dan kegagalan pemrosesan dengan penyimpanan simulasi. |
| Sedang · mode demo | [Login demo](../src/app/api/auth/session/route.ts#L40) diblokir hanya saat flag bernilai `false`. [Pembacaan sesi yang sudah aktif](../src/lib/auth.ts#L417) tetap menerima identitas demo hingga dicabut atau kedaluwarsa. [Halaman masuk](../src/components/LoginClient.tsx#L328) tetap menawarkan akun contoh saat dinonaktifkan. | Aktifkan mode demo hanya jika flag eksplisit `true`. Gunakan keputusan server yang sama untuk login, sesi lama dan tampilan. Uji transisi aktif ke nonaktif. |
| Sedang · keluar akun | [Server](../src/lib/auth.ts#L622) menghapus cookie walau penyimpanan pencabutan gagal. API mengembalikan 503, tetapi [navbar](../src/components/BrandHeader.tsx#L88) mempertahankan tampilan login dan memberi pesan umum. Klik ulang tidak lagi membawa cookie lama untuk dicabut. | Bersihkan tampilan lokal, sampaikan status pencabutan secara spesifik dan sediakan mekanisme pemulihan di server. Verifikasi pada dua instans dengan kegagalan sementara. |

Untuk akses laporan dan berkas, ikuti [pemeriksaan izin per permintaan dari OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html#validate-the-permissions-on-every-request). [Dokumentasi Supabase](https://supabase.com/docs/guides/database/postgres/row-level-security#bypassing-row-level-security) menjelaskan mengapa klien server dengan hak service role memerlukan pembatasan aplikasi saat melewati RLS.

### Hasil verifikasi

- **Kuota** — Dengan penghitung bersama simulasi dan cookie yang disimpan sejak respons pertama, tiga jalur masing-masing menerima 15 permintaan dan menolak yang ke-16. Saat penghitung tidak tersedia, ketiganya menolak sementara. Uji ini tidak mengirim berkas ke hosting.
- **Sesi dan klaim** — Tes kegagalan pemeriksaan pencabutan dan pelaporan kegagalan logout lulus. Profil email mempertahankan peran dan desa dari server. [ID klaim wajib](../src/lib/schemas.ts#L59) dengan nilai null eksplisit jika belum ada progres, dan [server membandingkannya](../src/lib/store.ts#L1120). Tes dHash server pada foto yang dikompresi ulang dan diubah ukurannya lulus.
- **Supabase** — Pemeriksaan hanya baca menemukan satu desa demo, bucket privat, serta RPC kuota dan reset pada skema API peran server. [Migrasi 0007](../supabase/migrations/0007_hardening_and_staff.sql) membatasi transaksi reset ke desa contoh dan menolak keberadaan desa non-demo. Pembersihan Storage berlangsung terpisah. Ketiga flag demo lokal aktif.
- **Preview** — API sesi sempat mengembalikan 500 karena modul Next.js lokal hilang. Sesudah memuat ulang server dev, login perangkat desa dan admin, pembacaan sesi, panel hak jawab serta moderasi merespons 200 dengan peran dan konten yang diharapkan. Chrome 390 × 844 membuka halaman lapor, masuk dan moderasi tanpa sesi tanpa luapan horizontal atau galat JavaScript teramati. Kontrol sembunyikan tidak terlihat bagi pengunjung.
- **Otomatis** — 72 tes lulus, 667 pemeriksaan, TypeScript lulus. Bun tidak melaporkan kerentanan dikenal pada 142 paket.

**Batas verifikasi.** Belum menguji reset, eksekusi RPC kuota pada hosting, login email individu, unggah hingga moderasi dan penarikan foto, atau isolasi dua desa secara langsung. Pemeriksaan kamera, lokasi perangkat dan sidik foto belum membuktikan keberadaan pelapor di lokasi. Pemeriksaan browser terbatas pada alur di atas, tanpa audit visual menyeluruh, pembaca layar atau pengukuran performa produksi.

## 12 Desember 2026 — Audit ulang setelah migrasi 0006

**Status terbaru.** Login petugas pada preview sudah berfungsi. Pengujian lokal menemukan selisih satu permintaan pada kuota unggahan perangkat. Alur demo bisa dilanjutkan, sedangkan rilis untuk data warga masih membutuhkan perbaikan dan pengujian menyeluruh. Hasil di bagian bertanggal lebih awal merupakan riwayat.

| Prioritas | Hasil dan tindak lanjut |
|---|---|
| Tinggi untuk data nyata | Konfigurasi lokal mengaktifkan reset, simulasi, dan login demo. Reset memerlukan admin dan flag server. Fungsi reset mengosongkan enam tabel tanpa filter desa, lalu membersihkan unggahan. Kegagalan di tengah proses dapat menyisakan data parsial. Batasi reset pada lingkungan demo terpisah dan verifikasi cakupan data sebelum menghapus. [Reset](../src/lib/store.ts#L1618) |
| Tinggi untuk desa non-demo | Kedua peran petugas masih memakai akun demo, sedangkan akun email dipetakan ke warga. Periksa alur petugas individual dan pembatasan per desa sebelum membuka akses pada desa non-demo. [Login](../src/app/api/auth/session/route.ts#L53) · [Profil](../src/lib/auth.ts#L407) |
| Tinggi | Saat status pencabutan sesi gagal dibaca, server masih mengembalikan false. Tes baru mengonfirmasi pencatatan peringatan dan hasil false tersebut. Bedakan kegagalan layanan dari sesi yang dipastikan aktif sebelum mengizinkan operasi sensitif. [Sesi](../src/lib/auth.ts#L194) |
| Sedang · F18 | Uji lokal memakai fungsi aplikasi dan penyimpanan kuota simulasi. Browser baru menyimpan cookie yang diterima pada respons pertama. Semua 16 permintaan diizinkan pada batas 15. Penghitung pertama mencatat 1, berikutnya 15. Satukan pencatatan sejak permintaan pertama dan uji penolakan ke-16 pada semua jalur unggahan. Bila RPC gagal, penghitung masih berpindah ke memori proses. [Kuota](../src/lib/rate-limit.ts#L83) |
| Sedang · F10 | ID klaim masih opsional di API. Penolakan klaim lama berlaku saat field dikirim. Wajibkan field dengan null eksplisit jika belum ada progres. Hash isi berkas dihitung server, sementara analisis kemiripan visual masih memakai sidik dari klien. [Kontrak](../src/lib/schemas.ts#L59) · [Validasi](../src/lib/store.ts#L997) |

**Bukti pemeriksaan.** Pada port 3000, login perangkat desa dan admin menghasilkan HTTP 200, peran sesi sesuai, panel hak jawab dan moderasi terbuka. Supabase terhubung menunjukkan desa demo, bucket privat, struktur tabel pencabutan sesi, kuota dan bukti dapat dibaca melalui peran server, serta RPC kuota tercantum pada skema API peran server. Migrasi 0006 juga memberikan hak luas atas seluruh objek skema public. Periksa kebutuhan tiap izin saat menyiapkan lingkungan produksi. [Migrasi izin](../supabase/migrations/0006_grant_service_role.sql)

Chrome 390 px mengonfirmasi draf bertahan setelah muat ulang dan gerbang masuk sebelum verifikasi. Navbar 1100 px mengarah ke draf proyek yang sedang dibuka. TypeScript dan 63 tes lulus, 482 pemeriksaan. Audit dependensi melaporkan nol kerentanan dikenal pada 142 paket. Pemeriksaan Supabase hanya baca. Eksekusi RPC pada hosting, unggah sampai tersimpan, moderasi hingga penarikan foto, dan pemulihan ketika database terganggu belum diuji langsung.

## Audit ulang setelah migrasi 0005

**Alur demonstrasi membaik. Penerimaan laporan warga sungguhan masih memerlukan verifikasi operasional dan perbaikan berikut.** Bagian ini mencatat hasil terbaru pada working tree lokal; tabel audit awal di bawah dipertahankan sebagai riwayat.

| Prioritas | Temuan tersisa | Kriteria selesai |
|---|---|---|
| Tinggi | Semua login perangkat desa dan admin masih memilih identitas dari daftar demo. Sebaliknya, jalur email membuat akun warga. Penjagaan `is_demo` sudah diterapkan pada progres, termin, hak jawab, dan moderasi. Akibatnya, untuk desa yang memang ditandai non-demo, petugas sungguhan belum punya jalur untuk melakukan pekerjaan tersebut. [Login petugas](../src/app/api/auth/session/route.ts) · [Peran akun email](../src/lib/auth.ts) · [Penjagaan desa](../src/lib/store.ts) | Sediakan akun individual dengan peran dan desa yang ditetapkan server. Uji satu petugas dan satu moderator pada desa staging non-demo, termasuk penolakan akses lintas peran. |
| Tinggi | Kegagalan membaca tabel pencabutan sesi diperlakukan sebagai sesi belum dicabut. Kegagalan menyimpan pencabutan juga bisa berakhir dengan logout yang terlihat sukses. Proses lain dapat tetap menerima sesi lama ketika penyimpanan bermasalah. [Penyimpanan dan pembacaan sesi](../src/lib/auth.ts) | Untuk operasi sensitif, tolak sementara ketika status sesi tidak dapat diperiksa. Uji logout pada dua instans dan ketika penyimpanan tidak tersedia. |
| Tinggi | Kuota perangkat 15/jam berjalan di SQL. Pada PostgreSQL 17 bersih dengan peran standar yang dibuat untuk pengujian, migrasi tidak memberikan izin eksekusi RPC kepada `service_role`. Izin bawaan hosting bisa berbeda. Saat RPC gagal, aplikasi memakai penghitung di memori per proses. Identitas kuota juga berubah antara permintaan pertama dan permintaan berikut yang sudah memiliki cookie. [Migrasi](../supabase/migrations/0005_mvp_integrity_and_limits.sql) · [Kuota](../src/lib/rate-limit.ts) | Pastikan izin eksplisit bagi peran server. Gunakan identitas yang konsisten dan penyimpanan bersama. Verifikasi batas sejak unggahan pertama melalui dua instans. |
| Sedang | UI sudah mengirim ID klaim dan server mendeteksi klaim kedaluwarsa. Kontrak API masih mengizinkan ID klaim absen, sehingga sebagian pengiriman bisa diterapkan ke klaim terbaru tanpa mengetahui apa yang dilihat warga. [Skema](../src/lib/schemas.ts) · [Pemeriksaan klaim](../src/lib/store.ts) | Wajibkan field pada kontrak pengiriman. Gunakan nilai null eksplisit untuk proyek yang belum mempunyai klaim. |
| Sedang | Server menghitung hash isi dan menolak pasangan foto identik. Sidik kemiripan visual yang dipakai untuk dua foto dan perbandingan dengan arsip masih berasal dari klien. Jarak lapangan dihitung dari koordinat yang dilaporkan perangkat. [Pemeriksaan foto](../src/lib/store.ts) | Hitung sidik visual dari gambar terdekode di server jika digunakan untuk menilai bukti. Tampilkan lokasi dan kemiripan sebagai indikator untuk diperiksa. |

**Perbaikan yang terkonfirmasi.** Di Supabase terhubung, pembacaan struktur view publik kini berhasil untuk `sign_present`, `observed_volume`, `detail_photo_url`, dan `voter_token`. Kolom `content_hash` pada progres juga tersedia. Form hak jawab dapat memuat pratinjau lampiran pada build bersih. Kode kini meneruskan lampiran hingga penyimpanan dan pengaturan akses foto. Kode juga menolak pencairan ulang untuk termin yang sama, memperbaiki batas catatan ketidaksesuaian, serta memisahkan watermark petugas dan warga.

**Verifikasi.** Build produksi terisolasi dan TypeScript lulus. Sebanyak 61 tes lulus dengan 472 pemeriksaan. Audit dependensi melaporkan nol kerentanan dikenal pada 142 paket. PostgreSQL 17 lokal menjalankan migrasi 0001–0005 dan seed. CM-01 memperoleh tiga suara sah dan status merah. Pengujian fungsi SQL oleh pemilik database menerima pemakaian 1–15 dan menolak pemakaian ke-16. Ini bukan pengujian izin RPC pada hosting.

**Browser dan konfigurasi.** Chrome mengonfirmasi draf CM-01 bertahan setelah muat ulang, login diwajibkan sebelum pengambilan bukti, dan navbar pada lebar 1100 px mempertahankan proyek tujuan. Kode perangkat dari lingkungan audit menerima 403 di preview port 3000 dan 200 pada build bersih. Pratinjau lampiran F14 berhasil pada build bersih. Penyebab perbedaan konfigurasi preview belum dikonfirmasi. Service-role key tidak ditemukan pada lingkungan audit. Penerbitan hak jawab, pengiriman dua foto via HP sungguhan, penarikan akses foto setelah moderasi di hosting, dan rotasi sandi database belum terverifikasi. Audit tidak mengubah data Supabase.

## Riwayat audit sebelum migrasi 0005

11 Desember 2026. Pemeriksaan mencakup working tree lokal branch `m0ndexy` pada basis `6ad87e2`, termasuk perubahan yang belum dikomit. Build produksi lokal dibuka melalui proses baru. Pemeriksaan Supabase yang terhubung hanya memakai pembacaan data publik.

**Keputusan:** alur melihat proyek dan membuat draf siap didemonstrasikan. MVP untuk menerima laporan warga sungguhan belum lengkap. Masalah paling mendesak adalah perbedaan skema antara aplikasi dan Supabase yang terhubung. Prioritas fungsional berikutnya adalah foto hak jawab dan pembatasan unggahan.

## Status 16 fitur wajib

| ID | Hasil pemeriksaan |
|---|---|
| F01 · Beranda desa | Beranda memuat pagu, realisasi, jumlah proyek, jumlah yang perlu ditindaklanjuti, dan penanda demo. Jumlah per status lokasi tersedia di peta. Halaman dibuka di Chrome. |
| F02 · Alokasi per bidang | Klik bidang pada treemap mengubah filter yang dipakai peta dan daftar proyek. Diperiksa di kode. |
| F03 · Peta proyek | Peta dan marker sesuai lencana terimplementasi. Tes konfigurasi peta dan warna marker lulus. GPS fisik di lapangan masih perlu diuji. |
| F04 · Daftar proyek | Filter bidang dan lencana tersedia. Urutan awal memakai selisih. Diperiksa di kode. |
| F05 · Detail proyek | Detail CM-01 terbuka. Komponen menampilkan termin, dana terhadap progres, galeri, verifikasi, dan tanggapan. Kelengkapan bukti warga pada data terhubung bergantung pada F10. |
| F06 · Titik ganda | Aturan memeriksa jarak dan kemiripan judul lintas tahun. Contoh CM-01 dan CM-02 tercakup dalam tes. |
| F07 · Harga per satuan tinggi | Perbandingan proyek sejenis dengan satuan yang sama tersedia. Tes kasus CM-05 lulus. |
| F08 · Draf eskalasi | Di Chrome, pencarian CM-01 menemukan satu proyek, suntingan bertahan sesudah muat ulang, dan salinan cocok dengan isi editor. Situs resmi dibuka oleh warga secara terpisah. |
| F09 · Login warga | Jalur magic link dan label samaran ada. Setelah tombol masuk ditekan, proyek tujuan dipertahankan. Pengiriman email dan pembuatan profil di lingkungan tujuan belum terverifikasi. |
| F10 · Verifikasi warga | Login diwajibkan sebelum kamera. Dua foto simulasi berhasil diambil sampai langkah penilaian. View Supabase terhubung belum menyediakan tiga kolom bukti yang diperlukan. Selain itu, spesifikasi meminta catatan faktual untuk penilaian tidak sesuai, maksimal 280 karakter. Skema saat ini membolehkan catatan kosong hingga 400 karakter. |
| F12 · Progres perangkat desa | Jalur kamera, watermark, koordinat, perhitungan radius dan waktu server ada. Pada foto perangkat desa watermark sekarang memuat jarak, kode proyek, dan jam klien. Spesifikasi meminta koordinat dan jam. Penyimpanan progres nyata belum diuji. |
| F13 · Termin cair | UI dan handler tersedia. Nilai termin dihubungkan ke proyek dan tanggal diisi server. Pengulangan aksi masih dapat menimpa tanggal cair. Penulisan pada Supabase terhubung belum diuji. |
| F14 · Hak jawab | Parsial. Form dan API hanya meneruskan teks. Fungsi penyimpanan sudah mengenal foto opsional, tetapi halaman belum menyediakan lampiran dan rute penyajian foto belum mengenal folder tanggapan. |
| F16 · Moderasi | UI, pemeriksaan peran, filter publik, dan pemeriksaan akses foto tersedia. Pada PostgreSQL lokal, menyembunyikan laporan mengeluarkannya dari view publik dan kuorum. Pengujian penarikan foto melalui layanan Storage yang terpasang masih diperlukan. |
| F17 · Bendera asimetris | Di PostgreSQL lokal, tiga akun sah memberi status merah. Mengubah satu akun menjadi berusia sehari saat mengirim menurunkan suara sah menjadi dua dan menghapus status merah. Menyembunyikan satu laporan lagi menurunkannya menjadi satu. Jalur cadangan aplikasi masih memiliki perbedaan perhitungan. |
| F18 · Batas unggah dan verifikasi | Parsial. Batas lima verifikasi per jam per akun ada. Pemeriksaan kuota dan penyimpanan terpisah sehingga belum menjamin batas pada pengiriman serentak antarproyek. Pembatas unggahan per perangkat yang diminta spesifikasi belum ditemukan. |

F11, F15, dan F19–F22 ditandai **Nanti** dalam spesifikasi dan tidak menahan penyelesaian MVP. [Spesifikasi fitur dan alur](<../JejakDana Spesifikasi Produk dan Rencana Kerja.md>)

## Keamanan dan integritas

1. **Skema terhubung belum cocok dengan rilis.** Pembacaan struktur view publik berhasil untuk `id`. Tiga pembacaan tanpa mengambil baris untuk `sign_present`, `observed_volume`, dan `detail_photo_url` masing-masing menghasilkan HTTP 400 / PostgreSQL `42703`. Aplikasi belum bisa menampilkan ketiga fakta dari view tersebut. Pemeriksaan ini tidak membuktikan kondisi tabel privat atau bucket produksi. README juga masih berhenti di migrasi 0003. Verifikasi riwayat migrasi target dan rencanakan penyesuaian data sebelum rilis. [Migrasi fakta](../supabase/migrations/0003_verification_facts.sql) · [Migrasi privasi dan kuorum](../supabase/migrations/0004_private_storage_and_quorum.sql)
2. **Kredensial peran sudah dipisah di kode.** Tes mengonfirmasi kode perangkat ditolak sebagai admin dan kode identik untuk dua peran ditolak. Konfigurasi lokal masih menggunakan nama kode lama. Dua kode peran baru dan service-role key tidak ditemukan di konfigurasi yang diperiksa. Akun petugas masih dipakai bersama per peran. Rotasi sandi database yang pernah dibagikan belum terkonfirmasi. [Autentikasi](../src/lib/auth.ts) · [Konfigurasi contoh](../.env.local.example)
3. **Kedaluwarsa sesi sudah diperiksa server.** Logout juga mencabut sesi pada proses yang melayaninya. Daftar pencabutan tersimpan di memori dan hilang saat restart. Beberapa instans tidak berbagi daftar itu. Jalur callback email juga memanggil pembuat cookie tanpa konteks request, sehingga penentuan `Secure` di jalur ini bergantung pada konfigurasi hosting. [Pemeriksaan sesi](../src/lib/auth.ts) · [Callback](../src/app/auth/callback/route.ts)
4. **Pembacaan bukti baru lebih terkontrol.** SQL 0004 mengatur bucket standar menjadi privat. Handler memeriksa moderasi untuk dua foto warga. Pada PostgreSQL lokal, flag publik mati dan kebijakan daftar objek lama dihapus. Untuk instalasi lama yang pernah menyimpan URL publik absolut, migrasi 0004 tidak mengubah referensi tersebut. Pastikan foto terbit lama tetap bisa dibuka dan foto tersembunyi tertutup setelah migrasi. [Migrasi](../supabase/migrations/0004_private_storage_and_quorum.sql) · [Penyajian bukti](../src/app/api/evidence/route.ts)
5. **Asal dan keunikan bukti masih perlu dibedakan.** Unggahan biasa menolak URL eksternal, memeriksa tipe berkas dari isinya, membuang sejumlah metadata dan menghitung sidik berkas di server. Untuk foto baru, pembanding kemiripan visual masih membandingkan bit dari potongan SHA-256 seperti dHash. Hasilnya cocok untuk mengenali berkas identik, tetapi tidak andal untuk menilai kemiripan visual. Dua foto wajib juga belum diperiksa agar isinya berbeda. Perhitungan jarak memakai koordinat yang dikirim perangkat. Radius, kamera dan kuorum memberi sinyal pendukung, bukan jaminan keberadaan orang di lapangan. [Pemrosesan berkas](../src/lib/server-image.ts) · [Pembanding foto](../src/lib/anomaly.ts) · [Penyimpanan laporan](../src/lib/store.ts)
6. **Suara perlu terikat pada klaim yang benar-benar dilihat warga.** Server mengaitkan suara dengan progres terbaru saat menerima laporan. Bila progres berubah saat warga memotret, penilaian lama bisa tercatat pada klaim baru. Selain itu, jika ringkasan SQL tidak tersedia, perhitungan cadangan publik menghitung laporan lintas klaim dan memakai ID laporan sebagai pengganti ID pengguna. Angka untuk publik dapat berbeda dari aturan tiga akun unik pada klaim terbaru. [Penyimpanan dan pemuatan ringkasan](../src/lib/store.ts) · [Perhitungan cadangan](../src/lib/anomaly.ts)
7. **Pemisahan desa demo baru sebagian.** Jalur verifikasi warga, unggah progres, dan hak jawab mengecek desa tujuan. Jalur perubahan termin dan moderasi belum menerapkan pengecekan yang sama. Ini perlu ditutup sebelum data demo dan data warga sungguhan dikelola oleh instalasi yang sama. [Operasi data](../src/lib/store.ts)

## Bukti pengujian dan batasnya

- **Browser.** Chrome pada 390 × 844 dan lebar 1100 px. Navigasi proyek mempertahankan CM-01, draf hanya menandai satu menu aktif, hasil sunting bisa disalin dan dipulihkan, dan tombol GPS dapat disentuh. Akun contoh dengan GPS serta kamera simulasi berhasil mencapai penilaian setelah dua foto. Pengujian berhenti sebelum mengirim laporan.
- **Database terisolasi.** PostgreSQL 17 menjalankan migrasi 0001–0004 dan seed 12 proyek di database sementara. Tabel katalog Storage dan nama peran dibuat sebagai pengganti minimal untuk menjalankan SQL. Uji memeriksa kuorum, umur akun saat pengiriman, penyembunyian laporan, dan konfigurasi bucket. Layanan Supabase Storage, email, dan otorisasi produksi berada di luar uji ini.
- **Pemeriksaan proyek.** TypeScript lulus, 48 tes lulus, dan `bun audit` melaporkan nol kerentanan dikenal pada 142 paket. Temuan integritas di atas tetap memerlukan pengujian melalui alur aplikasi karena tes helper saja belum mencakup semua jalur.
- **Syarat penutupan.** Jalankan satu alur penuh di staging dengan skema yang sesuai — login email warga, dua foto dari HP, penyimpanan bukti, akses publik, moderasi dan penarikan foto. Verifikasi jalur perangkat desa untuk progres, termin, serta hak jawab berfoto, dan kuota unggahan saat beberapa laporan masuk bersamaan.
