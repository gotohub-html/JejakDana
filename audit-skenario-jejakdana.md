# Audit skenario JejakDana

12 Desember 2026 · Sesudah migrasi 0008 · Audit aturan produk dan alur bukti

**Prioritas pertama adalah menjaga riwayat temuan sampai ada tindak lanjut yang dapat diperiksa.** Desa boleh memperbarui progres. Warga perlu tetap bisa mengetahui apa yang dipersoalkan, apa jawaban desa, dan bukti apa yang mendasari penyelesaian.

## Pembaruan setelah migrasi 0010 · 12 Desember 2026

**38 dari 38 skenario lokal sesuai sasaran.** Pada Supabase demo, CM-01 tetap memerlukan tindak lanjut dengan satu temuan historis. Ketujuh laporan di seluruh proyek tetap ada. Belum ada penutupan sungguhan yang dicatat pada data demo.

- **W10.** Laporan satu foto tetap bisa dibaca. Tiga bukti lama CM-01 mempertahankan status historis. Penghitungan laporan baru dan perkiraan volume warga hanya memakai bukti dua foto.
- **B02.** Jarak dihitung ke bagian terdekat pada jalur terdaftar. Uji mencakup tikungan, sisi luar, kedua ujung dan proyek tanpa jalur. Ruas 600 m CM-01 adalah simulasi. Proyek nyata memerlukan koordinat survei.
- **Cek perbaikan.** [Aturan dan urutan langkah](README.md#penutupan-lewat-cek-perbaikan-warga) memakai tiga warga di luar pelapor asal. Pengujian lokal memeriksa penolakan bukti berulang, usia akun, peran, lokasi, kebutuhan jawaban berfoto, hasil berbeda, putaran terpisah dan pembukaan kembali saat moderasi.
- **Cakupan.** 109 tes aplikasi dan tiga rangkaian SQL lokal lulus. Peramban menguji tampilan dengan lebar 375 hingga 1440 piksel. Pengiriman cek disimulasikan secara lokal. Kamera dan GPS fisik serta penyelesaian oleh tiga akun nyata belum diuji.

## Pembaruan setelah migrasi 0009 · 12 Desember 2026

Temuan berikut merangkum hasil perbaikan. Bagian setelahnya menyimpan kondisi awal saat audit 0008.

- **Riwayat temuan.** Di Supabase demo, CM-01 memiliki satu temuan terbuka dengan tiga laporan yang memenuhi aturan lama. Pembaruan progres memulai hitungan baru. Bukti, status dan jawaban tetap terkait dengan putaran asal. Tanggapan umum yang sudah ada tetap bersifat umum.
- **Tindak lanjut.** Jawaban desa yang dikaitkan ke temuan mengubahnya menjadi menunggu cek ulang. Bila jumlah laporan sah turun di bawah tiga akibat moderasi, riwayat tetap terlihat dan bukti tersembunyi tidak ditautkan. Belum ada penutupan otomatis. Kebijakan penutupan perlu menetapkan siapa yang berwenang dan bukti apa yang diperlukan.
- **Batas pemulihan.** Migrasi mengenali putaran lama yang memenuhi syarat saat migrasi berjalan. Bila bukti sudah disembunyikan sebelumnya, data yang tersedia belum tentu menunjukkan apakah putaran itu pernah mencapai tiga laporan sah.
- **Angka dan bukti.** Ringkasan memakai putaran terbaru. Draf meminta klarifikasi sebelum ambang terpenuhi, menautkan temuan dan memeriksa perubahan sumber. Persentase pengukuran memakai target yang tercatat saat laporan dibuat. Kedua foto perlu diperiksa sebelum penilaian dan tersedia bagi moderator. Foto progres dengan akurasi GPS di atas 100 m tidak memperoleh lencana hijau.
- **Hasil uji.** 104 tes aplikasi lulus. Dua rangkaian uji SQL lokal lulus pada instalasi lewat migrasi dan lewat schema.sql. Uji progres tetap 30% dan progres naik menjadi 100% mempertahankan temuan lama dengan nol suara pada putaran baru. Simulasi peramban menguji cek ulang warga dan hak jawab tanpa menyimpan laporan baru ke Supabase.
- **Sisa tinjauan.** 36 dari 38 skenario sesuai sasaran. W10 masih menghitung laporan lama tanpa foto detail dengan label khusus. B02 masih memakai satu pin untuk ruas panjang. Cakupan ruas memerlukan koordinat yang dapat diverifikasi. GPS dan pengambilan foto asli di HP belum diuji dalam putaran ini.

## Yang terlihat pada data demo

| Proyek | Hasil pemeriksaan | Arti bagi warga |
| --- | --- | --- |
| CM-01 · Jalan 600 m | Dana cair 70%, desa melaporkan 180 m atau 30%. Ada 5 penilaian terbit, 3 memenuhi aturan merah yang berlaku. Hanya 1 mencantumkan volume, yaitu 250 m. | Belum cukup data untuk perkiraan warga. Angka 3 dari 5 adalah jumlah penilaian, bukan persentase pekerjaan. |
| CM-07 · Sumur bor | Dana cair 50%, belum ada laporan fisik, 0 dari 0 penilaian. | Belum bisa menghitung selisih. Belum ada dasar untuk mengatakan pekerjaan belum dimulai atau sudah sesuai. |
| CM-08 · Pelatihan | Dana cair 50%, target 40 peserta, belum ada laporan fisik. | Jumlah peserta mengukur jangkauan. Kehadiran 40 orang di awal acara belum membuktikan semua sesi terlaksana. |
| CM-10 · Lampu jalan | Dana cair 100%, laporan lama 70%. Keterangan di data contoh menyebut 14 dari 20 lampu terpasang dan menyala. | Warga perlu membedakan jumlah tiang, lampu terpasang, dan lampu yang benar-benar menyala. |

Sumber pemeriksaan adalah data publik Supabase proyek demo dan HTML dari empat halaman lokal. Ketiganya pada CM-01 yang memenuhi aturan merah **tidak memiliki foto detail tercatat**. Laporan tersebut tetap sah menurut aturan lama. Data lama perlu ditandai supaya publik bisa membedakan standar bukti yang berlaku saat laporan dikirim. Jangan menghapus laporan lama atau membuat foto pengganti.

## Temuan yang perlu didahulukan

### 1. Status temuan bisa hilang saat progres diperbarui

**Teruji di PostgreSQL lokal dan simulasi aplikasi.** Di salinan data contoh CM-01, pembaruan baru dengan isi dan progres yang sama mengubah jumlah suara sah dari 3 menjadi 0 dan menonaktifkan tanda tindak lanjut. Empat laporan publik pada basis data lokal tetap tersimpan. Di simulasi terpisah tanpa selisih anggaran atau anomali lain, lencana berubah dari merah menjadi hijau. CM-01 sendiri masih memiliki penanda lain yang dapat membuatnya kuning.

Pergantian putaran penilaian sesuai [aturan 5.3](<JejakDana Spesifikasi Produk dan Rencana Kerja.md#53-pembatasan>) tentang satu penilaian per klaim. Masalahnya, status temuan terbuka ikut bergantung pada putaran itu.

**Keputusan yang disarankan**

- Pisahkan *penilaian progres terbaru*, *validitas lokasi foto*, dan *tindak lanjut temuan*. Perubahan foto atau volume hanya membuka putaran penilaian baru. Suara lama tidak dipindahkan.
- Simpan temuan yang mencapai kuorum dengan klaim asal, waktu, alasan, bukti yang masih terbit, jawaban desa, dan riwayat perubahan status. Pembaruan berulang untuk masalah yang sama ditautkan ke temuan yang sudah ada.
- Alur yang diusulkan adalah **Terbuka → Dijawab desa → Menunggu cek ulang → Selesai**. Jika bukti berbeda, tampilkan **Masih dipersoalkan**. Jika bukti dimoderasi hingga kurang dari kuorum, tampilkan **Dasar bukti sedang ditinjau** tanpa membuka isi yang disembunyikan.
- Hak jawab tidak menutup temuan otomatis. Sebagai kebijakan awal, minta bukti perbaikan, cek ulang warga lain di bagian yang sama, dan keputusan beralasan dari peninjau yang berwenang. Selama kewenangan penutupan belum disepakati, pertahankan status menunggu cek ulang. Simpan siapa yang membuat keputusan secara internal.

**Uji penerimaan.** Setelah desa mengirim 30% lagi, warga melihat “Belum ada penilaian untuk pembaruan ini” dan “1 temuan sebelumnya masih terbuka”. Jawaban desa tampil pada temuan asal. Laporan yang disembunyikan tidak terlihat di riwayat publik atau draf.

[Perhitungan status](src/lib/anomaly.ts#L269) · [Ringkasan SQL](supabase/schema.sql#L376) · [Hak jawab](src/lib/store.ts#L1938)

### 2. Linimasa menampilkan klaim yang tidak pernah diunggah

**Terlihat pada CM-01 dan CM-10.** Saat jumlah pembaruan kurang dari tiga, halaman menyisipkan kartu 0% memakai gambar sampul, tanggal termin pertama, serta informasi jarak dari foto lain. Kartu itu diberi teks “Klaim progres 0%”. Saat ada lebih dari tiga pembaruan, linimasa hanya menyertakan tiga yang terbaru.

**Perbaikan.** Tampilkan hanya klaim tersimpan. Jika diperlukan, gunakan penanda teks “Termin pertama dicairkan” tanpa persentase, foto atau jarak pinjaman. Berikan akses ke seluruh riwayat termasuk koreksi. Uji dengan 0, 1, 2, 3, dan 4 pembaruan. Angka 0% hanya boleh muncul jika memang dilaporkan.

[Pembuatan linimasa](src/app/proyek/%5Bcode%5D/page.tsx#L200) · [Kartu foto](src/components/ProjectDetailClient.tsx#L622)

### 3. Volume perlu definisi pekerjaan selesai

Perhitungan 180 ÷ 600 × 100 = 30% benar **untuk panjang yang memenuhi definisi selesai**. Foto menguatkan laporan. Aplikasi tidak mengukur panjang otomatis. Salah memilih satuan atau mengukur bagian yang berbeda dapat menghasilkan angka yang meyakinkan tetapi keliru.

| Jenis proyek | Ukuran yang disarankan | Skenario yang harus ditangani |
| --- | --- | --- |
| Jalan, drainase, irigasi | Panjang segmen yang memenuhi kriteria proyek, dengan titik awal dan akhir | Dua laporan 0–100 m dan 80–180 m mencakup 180 m unik. Jangan menjumlahkannya menjadi 200 m. |
| Bangunan dan rehabilitasi | Tahapan berbobot dari rencana pekerjaan yang disetujui | Fondasi untuk seluruh luas 120 m² belum berarti bangunan selesai. Semua bobot harus berjumlah 100%. Tanpa dasar bobot, tampilkan “Estimasi manual” dan sumbernya. |
| Lampu jalan | Jumlah titik unik yang terpasang dan lolos uji fungsi sesuai target | Dari 20 tiang, 14 terpasang dan 10 menyala. Jika targetnya berfungsi, capaian 50%, pemasangan 70%. |
| Sumur, fasilitas tunggal | Tahapan dengan bukti dan kriteria penerimaan | Pengeboran selesai, pompa atau aliran air belum diuji. Jangan menyimpulkan 100% dari keberadaan satu unit. |
| Pelatihan | Capaian peserta serta sesi terlaksana, disajikan terpisah | 40 dari 40 peserta hadir dan 1 dari 4 sesi berjalan. Tampilkan kedua ukuran. Hindari label “fisik” untuk program ini. |

Untuk pekerjaan bertahap, gunakan jumlah dari **bobot tahap × fraksi tahap selesai**. Contoh ilustratif, fondasi berbobot 20% selesai penuh dan struktur berbobot 40% selesai setengah menghasilkan 40% total bila tahap lainnya belum mulai. Angka bobot harus mengikuti dokumen proyek. Kualitas buruk tetap bisa dilaporkan walaupun volume mencapai 100%.

**Aturan input yang perlu diperkuat**

| Kasus | Perilaku sekarang | Sasaran |
| --- | --- | --- |
| Mengetik 1.000 | Dibaca 1, sedangkan tampilan Indonesia memakai titik untuk ribuan | Tampilkan hasil pembacaan beserta satuan dan minta konfirmasi jika ambigu. Gunakan format yang sama di dua formulir. |
| 180 m sudah tercatat, hari ini bertambah 30 m | Input mengharapkan total kumulatif. Memasukkan 30 dianggap koreksi turun | Perlihatkan “Sebelumnya 180 m, total baru 210 m, tambahan 30 m”. Bila belum ada angka lama terukur jangan menghitung delta dari persentase. |
| Target 600 berubah menjadi 900 m | Persentase desa menyimpan target lama. Median 90 m untuk klaim lama dihitung ulang menjadi 10% memakai target baru | Simpan versi target per klaim beserta alasan perubahan. Perbandingan lama tetap 90/600 = 15%. Jangan membandingkan angka lintas satuan. Ini simulasi perubahan data, belum ada form perubahan target dalam MVP. |
| “Selesai” dengan 0 m | Skema menerima kombinasi ini | Tanyakan apakah angka untuk seluruh proyek atau bagian yang dilihat. Tolak kontradiksi untuk pengukuran penuh. Izinkan “Tidak bisa mengukur”. |
| Desa melaporkan 0% dan memang belum ada pekerjaan | “Belum ada” dan “Sesuai” selalu ditolak | Izinkan konfirmasi nol. Saat belum ada klaim desa, simpan pengamatan awal tanpa memaksa penilaian terhadap klaim. |
| Terlihat melebihi target | Volume melebihi target ditolak | Pertahankan batas persentase. Sediakan catatan “Ukuran atau target perlu diperiksa” agar pengamatan tidak hilang. |

[Perhitungan volume](src/lib/work-progress.ts) · [Formulir](src/components/VolumeInput.tsx) · [Validasi pengamatan](src/lib/schemas.ts#L75) · [Validasi server](src/lib/store.ts#L1388)

### 4. Cek ulang warga perlu membandingkan bagian dan waktu yang sama

**Contoh.** A melihat 90 m di ujung barat pada Senin. B melihat 120 m di ujung timur pada Selasa. C mengukur 180 m dari seluruh ruas pada Jumat. Median 120 m benar secara hitung, tetapi mencampur cakupan dan waktu. Ketiganya bisa jujur.

1. Tanyakan **“Bagian mana yang kamu lihat?”** dengan pilihan seluruh proyek, segmen atau titik tertentu, dan tidak yakin. Gunakan pilihan sesuai proyek. Cukup satu ketukan untuk seluruh proyek.
2. Izinkan laporan singkat tanpa angka. Catat perkiraan warga sebelum menampilkan angka warga lain saat membandingkan. Pilihan “Bukti berbeda” perlu alasan singkat. Pilihan “Ada perkembangan” perlu menjelaskan apa yang berubah.
3. Hitung nilai tengah hanya dari pengamatan yang sebanding. Pertahankan minimal tiga akun berbeda yang memenuhi syarat, pada satu versi target dan cakupan yang sama. Tampilkan jumlah, rentang, dan tanggal. Untuk 90, 120, 600 m, tampilkan “Median 120 m, rentang 90–600 m, perlu cek ulang”. Jangan menyiratkan semua sepakat.
4. Pisahkan penilaian terhadap desa dari hubungan dengan laporan warga. B dapat berbeda dengan A tentang panjang jalan, sementara keduanya sepakat kualitas buruk. Satu kiriman tetap bernilai maksimal satu suara. Untuk jumlah benda seperti lampu, tampilkan rentang dua nilai tengah jika median pecahan agar tidak terkesan ada setengah lampu.
5. Pertahankan satu penilaian per akun per klaim. Untuk salah input atau perubahan lapangan sebelum desa memperbarui klaim, sediakan revisi berjejak atau bukti tambahan yang tidak menambah suara. Simpan riwayat dan hitung ulang dari versi aktif.

**Skenario lokasi.** Jalan 600 m memakai satu pin dengan radius 50 m. Seseorang yang berdiri 250 m dari pin di ruas yang sama dapat ditolak saat cek ulang. Pakai garis ruas atau daftar titik yang disetujui. Sampai geometri tersedia, tawarkan laporan lokasi tambahan yang ditandai untuk ditinjau. Jangan memperbesar radius global karena akan mencakup proyek tetangga.

[GPS](src/lib/geo.ts#L26) · [Perkiraan warga](src/lib/work-progress.ts#L63) · [Pengiriman laporan](src/lib/store.ts#L1363) · [Pilihan cek ulang](src/components/VerificationWizardClient.tsx#L1448)

## Skenario lintas fitur

**P0** berarti perlu diselesaikan sebelum laporan warga dipakai untuk keputusan nyata. **P1** berarti penting untuk uji lapangan. **P2** berarti pengembangan setelah alur dasar stabil. Kolom pemeriksaan membedakan hasil yang dijalankan dari risiko yang baru ditemukan lewat kode.

| Prioritas | Skenario dan dampak | Pemeriksaan | Tindakan dan syarat lulus |
| --- | --- | --- | --- |
| P0 | Suara lama dan baru tercampur. Alasan terbanyak dan akun baru memakai semua laporan, sementara kuorum hanya klaim terbaru. | [Kode ringkasan](src/app/proyek/%5Bcode%5D/page.tsx#L149) | Semua angka pada kartu memakai putaran sama. Tampilkan jumlah tidak sesuai terbit dan jumlah yang memenuhi syarat secara terpisah. Jika 0 dari 0, tampilkan “Belum dinilai” tanpa centang hijau. |
| P0 | Satu laporan sah sudah menghasilkan judul dugaan. Draf memakai nama desa demo tetap dan versi tersimpan per kode proyek bisa tertinggal setelah moderasi. | B04, [pembuat draf](src/lib/anomaly.ts#L419), [penyimpanan draf](src/components/LaporClient.tsx#L28) | Ambil identitas desa dari data. Usulkan bahasa klarifikasi sebelum kuorum. Peringatkan jika sumber berubah sebelum salin, pertahankan suntingan pengguna, tautkan klaim yang dirujuk. Jangan mengirim otomatis. |
| P0 | Foto desa berakurasi 200 m bisa mendapat hijau bila koordinat berada dekat pin. Lokasi diambil sebelum pemotretan. | B01, [panel desa](src/components/OfficialPanelClient.tsx#L363), [kamera warga](src/components/VerificationWizardClient.tsx#L292) | Catat waktu ukur, minta pembacaan baru bila kedaluwarsa dan beri status “Lokasi belum pasti” saat akurasi buruk. Pengamatan tetap bisa disimpan sebagai catatan. |
| P0 | Orang atau pantulan pada foto kedua terlewat sensor. Moderator melihat foto utama saja dalam daftar. | [Sensor](src/lib/camera.ts#L84), [moderasi](src/components/ModerationClient.tsx#L629), [akses bukti](src/app/api/evidence/route.ts#L136). Belum diuji di HP kali ini. | Periksa kedua foto sebelum terbit, tampilkan keduanya ke moderator termasuk hubungan cek ulang. Jika disembunyikan, uji kedua URL dan catatan dari sesi publik yang berbeda. |
| P1 | Warga yang sudah menilai tidak bisa merespons temuan lain pada klaim yang sama. Foto temuan asal tidak ditampilkan berdampingan saat menentukan hasil. | [Gerbang akses](src/app/proyek/%5Bcode%5D/cek/page.tsx#L30), [formulir](src/components/VerificationWizardClient.tsx#L1448) | Jelaskan batas satu suara sebelum kamera. Tawarkan perbandingan setelah pengamatan sendiri, lalu bukti tambahan tanpa menggandakan kuorum. |
| P1 | Temuan asal disembunyikan tetapi cek ulang lain masih terbit. | Uji SQL lokal memastikan tautan dan pilihan terhadap induk hilang. | Selama bukti anak sah, pertahankan pengamatan mandiri. Tinjau catatan yang mengutip data pribadi induk. Saat induk dipulihkan, hitung ulang sekali. |
| P1 | Foto progres identik di proyek yang sama tidak memicu pendeteksi lintas proyek. Pemeriksaan penggunaan ulang foto antarunggahan warga hanya berlaku pada jalur cek ulang. | B03, [deteksi foto](src/lib/anomaly.ts#L56), [pemicu SQL](supabase/migrations/0008_work_volume_and_peers.sql#L60) | Tandai penggunaan ulang bukti dalam proyek untuk ditinjau, termasuk laporan biasa. Jangan menolak otomatis foto hanya karena sudut pandangnya mirip. |
| P1 | Dua petugas menyimpan pembaruan hampir bersamaan atau progres berubah saat foto warga diunggah. | [Kode server](src/lib/store.ts#L1363), [snapshot](src/lib/store.ts#L1245). Risiko konkurensi, belum diuji paralel. | Periksa versi terakhir dalam transaksi penyimpanan. Jika berubah, pertahankan draf dan foto dengan persetujuan pengguna, minta tinjau ulang. Jangan pindahkan suara otomatis. |
| P1 | Koneksi putus sesudah server menerima foto. Pengguna mengulang pengiriman dan sulit tahu hasilnya. | [Penanganan konflik](src/components/VerificationWizardClient.tsx#L545). Simulasi jaringan belum dijalankan. | Gunakan ID pengiriman unik. Ulangan permintaan sama mengembalikan hasil pertama. Tampilkan “Lihat laporan saya” bila sudah tersimpan. |
| P1 | Dana sudah cair tanpa laporan fisik. Notifikasi termin mengubah selisih kosong menjadi 0 poin. | B05, [notifikasi](src/components/kelola/TerminTab.tsx#L52) | Selisih tetap “Belum dapat dihitung”. Bedakan tanggal pencatatan dengan tanggal pencairan. Hubungkan nominal dengan sumber dan bukti pencairan yang boleh dipublikasikan. |
| P1 | Pembaca menganggap persentase dana proyek adalah persentase seluruh APBDes. | D01–D03, [agregasi](src/lib/store.ts#L1039) | Tulis “Rp1.295 juta dari Rp2.045 juta pagu proyek, 63,3%”. Pagu APBDes Rp2.480 juta termasuk operasional Rp435 juta. Jangan menyimpulkan realisasi operasional dari transaksi proyek. |
| P1 | Warga cek proyek 2025 atau desa lain. Rute detail dan draf memakai desa bawaan. Simulasi demo juga harus dipisahkan dari pemakaian nyata. | [Pemilihan wilayah](src/lib/store.ts#L672), [rute proyek](src/app/proyek/%5Bcode%5D/page.tsx#L122), [alat demo](src/lib/demo-tools.ts). Satu desa demo tersedia. | Tentukan penanganan proyek arsip. Tampilkan tahun dan desa konsisten pada tautan, bukti, dan draf. Uji dua desa dan pastikan bukti simulasi tidak masuk perhitungan nyata. |
| P2 | Titik ganda atau harga tinggi ditafsirkan sebagai kesimpulan pelanggaran. | [Pembanding](src/lib/anomaly.ts#L141) | Perlihatkan tahun, jumlah pembanding, segmen, dan perbedaan spesifikasi. Beri opsi klarifikasi pekerjaan lanjutan. Pertahankan bahasa “perlu diperiksa”. |

## Urutan pengerjaan yang disarankan

1. **Kebenaran angka dan riwayat.** Hilangkan klaim 0% buatan, satukan cakupan statistik, bedakan belum dinilai dari sudah sesuai, validasi volume dan lokasi, dan perbaiki draf yang kedaluwarsa. Pertahankan seluruh bukti asli.
2. **Tindak lanjut per temuan.** Mulai dari riwayat masalah terbuka, hak jawab yang terhubung dan permintaan cek ulang. Tampilkan “Apa yang berubah sejak laporan saya?” agar warga tidak perlu mencari proyek dari awal.
3. **Pengukuran per jenis pekerjaan.** Uji jalan dengan segmen dan lampu dengan titik fungsi terlebih dahulu. Lanjutkan ke bangunan berbobot dan kegiatan nonfisik setelah dasar pengukurannya disepakati.
4. **Uji lapangan sebelum peluncuran.** Gunakan perangkat berbeda, dua akun warga lama, satu akun baru, petugas serta moderator di data uji. Uji sinyal lemah, pindah lokasi, izin kamera ditolak, wajah di cermin, pengiriman ulang, moderasi dan pemulihan. Untuk menguji kuorum merah, tambahkan warga lama ketiga.

## Cara mengulang pemeriksaan

- `bun scripts/audit-skenario.ts` menjalankan 38 skenario lokal. Saat audit, 27 sesuai sasaran dan 11 perlu tinjauan. Sasaran mencakup usulan kebijakan baru, sehingga 11 ini tidak semuanya bug. W09 memakai lencana sebagai indikator sementara sampai ada status temuan tersendiri. V11 hanya menguji aturan formulir, yang belum melihat angka resmi. B02 memakai contoh ruas lurus, bukan survei lokasi sungguhan.
- `bun run typecheck` lulus. `bun test` lulus 97 tes dengan 841 pemeriksaan. Pengujian tersebut terpisah dari 38 skenario.
- [Uji SQL](supabase/tests/work_volume_and_peers.sql) lulus pada PostgreSQL 17 lokal dengan migrasi 0001–0008 dan data contoh. [Simulasi pembaruan identik](supabase/tests/audit_claim_history.sql) dijalankan di transaksi lokal yang dibatalkan. Supabase bersama hanya dibaca melalui data publik selama audit ini.
- Audit memeriksa logika, data contoh, kode, dan respons HTML. Belum dilakukan pengujian pengiriman langsung ke Supabase bersama, uji pengguna, GPS fisik, pembaca layar, performa produksi, atau pengujian beban. Tidak ada perubahan aturan aplikasi atau data produksi dalam audit ini.
