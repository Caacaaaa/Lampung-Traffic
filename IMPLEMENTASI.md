# Catatan Implementasi dan Evaluasi LAMPUNG TRAFFIC

## 1. Gambaran umum

LAMPUNG TRAFFIC merupakan sistem informasi pemantauan dan analisis lalu lintas Kota Bandar Lampung. Sistem menggabungkan laporan masyarakat, verifikasi petugas, observasi lapangan, pemetaan digital, perhitungan Indeks Kemacetan (IK), identifikasi titik rawan, dan rekomendasi penanganan.

## 2. Teknologi

- **Runtime/backend:** Node.js 22.13+ dan Express.js 4.
- **Templating:** EJS.
- **Frontend:** HTML, CSS, JavaScript, Bootstrap 5.3.3, dan Bootstrap Icons.
- **Peta:** Leaflet.js dengan basemap OpenStreetMap.
- **Database:** PostgreSQL melalui driver `pg`.
- **Autentikasi:** `express-session` dan `bcryptjs` untuk hash kata sandi.
- **Unggah bukti:** Multer, foto JPG/PNG dengan batas ukuran 3 MB.

## 3. Implementasi perubahan

### 3.1 Pembatasan tanggal peta

Peta menggunakan tanggal lokal Asia/Jakarta (WIB). Ketika halaman dibuka, filter tanggal otomatis diisi dengan tanggal hari ini. Atribut `max` pada input tanggal membatasi pemilihan tanggal mendatang. API `/api/markers` juga memvalidasi tanggal di sisi server sehingga pembatasan tidak hanya bergantung pada antarmuka. Data laporan dan observasi ditampilkan sesuai rentang tanggal yang dipilih. Saat tanggal berganti melewati tengah malam WIB dan halaman masih terbuka, sistem memuat ulang titik untuk tanggal baru. Data historis tetap tersimpan di PostgreSQL; titik dari hari sebelumnya tidak ditampilkan pada tampilan harian default, tetapi dapat ditinjau melalui filter tanggal.

Titik rawan yang sudah dipublikasikan merupakan hasil analisis historis dan tetap ditampilkan sebagai layer tersendiri, bukan titik laporan harian.

### 3.2 Sidebar responsif

Sidebar panel menggunakan posisi fixed dan transformasi untuk membuka/menutup sebagai drawer overlay. Pada layar ponsel dan tablet (di bawah 1200 piksel), sidebar tampil sebagai popup dengan backdrop dan tidak mendorong konten halaman ke bawah. Pada layar desktop lebar, sidebar tampil menetap di sisi kiri.

### 3.3 Kode pelacakan enam digit

Laporan baru memperoleh kode acak enam digit menggunakan generator kriptografis Node.js. Pengguna cukup memasukkan kode tersebut pada halaman Cek Status. Dukungan kode dan token untuk laporan versi lama tetap disediakan. Percobaan pengecekan dibatasi lima kali per 15 menit per alamat IP pada proses aplikasi.

Kode enam digit lebih mudah digunakan, tetapi ruang kombinasinya lebih kecil daripada token panjang. Untuk penggunaan produksi, pembatasan percobaan perlu dipindahkan ke rate limiter terdistribusi atau penyimpanan persisten dan dapat ditambah verifikasi tambahan.

### 3.4 Validasi wilayah laporan

Validasi koordinat laporan mendukung point-in-polygon dari GeoJSON. Jalankan `npm run boundary` untuk mengunduh poligon administrasi Kota Bandar Lampung dari layanan RBI Badan Informasi Geospasial (BIG). File disimpan di `data/bandar-lampung.geojson` dan digunakan server untuk menolak koordinat di luar poligon.

Jika file GeoJSON belum tersedia, sistem masih memakai bounding box perkiraan untuk pengujian. Bounding box bukan batas administratif presisi. Sebelum sistem digunakan secara operasional, pastikan GeoJSON berhasil diunduh dan cocokkan hasilnya dengan peta/batas resmi yang berlaku.

### 3.5 Filter jalan

Halaman Peta Kemacetan menyediakan kolom pencarian/pemilihan nama jalan. Daftar saran jalan diperoleh dari nama jalan laporan dan lokasi observasi. Filter diterapkan pada laporan, observasi, dan nama titik rawan.

### 3.6 Informasi titik rawan dan rekomendasi

Halaman Titik Rawan menjelaskan bahwa titik dihitung dari observasi petugas berulang, ambang jumlah observasi, rata-rata IK, dan persetujuan administrator. Halaman Rekomendasi menampilkan faktor dominan dan alternatif tindakan sesuai faktor, seperti evaluasi lampu lalu lintas, manajemen arus, penertiban parkir, penataan aktivitas tepi jalan, pemeriksaan keselamatan, serta perbaikan drainase. Rekomendasi bersifat indikatif dan perlu dikonfirmasi melalui survei teknis.

### 3.7 Halaman Tentang

Halaman Tentang diperbarui dengan profil sistem, tujuan, hak akses pengguna, alur proses, teknologi, metode IK, dan batasan penggunaan hasil analisis.

## 4. Pengujian yang dilakukan

- Pemeriksaan sintaks JavaScript backend dan frontend menggunakan `node --check`.
- Kompilasi seluruh template EJS untuk memeriksa kesalahan sintaks.
- Render uji untuk halaman Peta, Cek Status, Tentang, Rekomendasi, Titik Rawan, dan Laporan Terkirim.
- Integrasi database PostgreSQL dan pengunduhan GeoJSON BIG perlu diuji pada lingkungan lokal yang memiliki koneksi PostgreSQL dan internet.

## 5. Batasan dan rekomendasi sebelum produksi

1. Batas wilayah harus menggunakan GeoJSON resmi yang telah diverifikasi; fallback bounding box hanya untuk pengujian.
2. `express-session` saat ini menggunakan MemoryStore bawaan. Ganti dengan session store PostgreSQL/Redis untuk produksi.
3. Aktifkan HTTPS dan cookie `secure`, gunakan `SECRET` acak yang stabil melalui environment variable, dan jangan gunakan kredensial default.
4. Tambahkan perlindungan CSRF, Helmet/security headers, validasi konten file unggahan, serta rate limiting terdistribusi.
5. Pastikan folder unggahan menggunakan persistent storage atau object storage saat hosting.
6. Siapkan backup PostgreSQL, pemantauan aplikasi, dan prosedur pemulihan data.
7. Validasi bobot, ambang skor, dan klasifikasi IK dengan data lalu lintas lapangan sebelum hasil dipakai sebagai dasar keputusan resmi.

## 6. Deploy dan hosting

Aplikasi dapat di-deploy pada VPS atau platform hosting yang mendukung Node.js 22.13+ dan PostgreSQL. Konfigurasi koneksi database, secret session, port, dan SSL harus diberikan melalui environment variables pada layanan hosting. Instal dependensi, siapkan database, unduh GeoJSON, jalankan seed/migrasi sesuai kondisi data, lalu jalankan aplikasi. Untuk produksi, jangan mengandalkan penyimpanan file lokal sementara atau MemoryStore session.
