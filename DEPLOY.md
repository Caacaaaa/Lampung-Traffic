# Informasi Teknis, Deploy, dan Hosting — LAMPUNG TRAFFIC

## 1. Web ini dibuat dengan apa?
| Lapisan | Teknologi |
|---|---|
| Server / backend | Node.js (disarankan 22 LTS) + Express 4 |
| Tampilan | EJS (server-side rendering), Bootstrap 5.3, Bootstrap Icons |
| Peta | Leaflet 1.9 + ubin OpenStreetMap; batas kota dari GeoJSON resmi BIG 2026 (`public/bandar-lampung.geojson`) |
| Database | PostgreSQL (`pg`), skema di `schema.sql` (dibuat otomatis saat start) |
| Keamanan | `bcryptjs` (hash password), `express-session` (login), pembatasan percobaan (rate limit), unggah foto via `multer` (JPG/PNG, maks 3 MB) |

Ini aplikasi **dinamis** (butuh server Node + database), jadi **tidak bisa** di-hosting di layanan statis seperti GitHub Pages, Netlify (mode statis), atau Firebase Hosting statis.

## 2. Apakah bisa di-deploy dan di-hosting? Bisa.
Syarat: server yang bisa menjalankan Node.js, PostgreSQL, dan menyimpan file foto (folder `public/uploads`).

| Pilihan | Cocok untuk | Catatan |
|---|---|---|
| **VPS** (Ubuntu) + Nginx + PM2 | Paling fleksibel, cocok untuk demo/produksi kecil | Anda mengelola sendiri server, HTTPS, dan backup |
| **PaaS** (Railway, Render, Fly.io, dsb.) + PostgreSQL terkelola | Paling cepat (deploy dari GitHub) | Disk bawaan umumnya sementara: foto unggahan bisa hilang saat redeploy, gunakan volume/penyimpanan persisten |
| **Hosting cPanel** dengan fitur "Setup Node.js App" | Bila kampus/penyedia sudah punya | Pastikan versi Node sesuai dan ada PostgreSQL (banyak paket hanya MySQL) |

Harga dan paket gratis berubah-ubah; cek halaman resmi penyedia sebelum memilih.

## 3. Langkah singkat di VPS Ubuntu
```bash
# 1) Pasang Node 22, PostgreSQL, Nginx
sudo apt update && sudo apt install -y postgresql nginx
# (pasang Node 22 LTS lewat NodeSource / nvm)

# 2) Database
sudo -u postgres psql -c "CREATE USER lt_user WITH PASSWORD 'GANTI_PASSWORD_KUAT';"
sudo -u postgres psql -c "CREATE DATABASE lampung_traffic OWNER lt_user;"

# 3) Aplikasi
git clone <repo-anda> lampung-traffic && cd lampung-traffic
npm install --omit=dev
cp .env.example .env     # isi DATABASE_URL, SECRET (acak panjang), NODE_ENV=production, TRUST_PROXY=1, COOKIE_SECURE=true
npm install -g pm2 && pm2 start server.js --name lampung-traffic && pm2 save && pm2 startup

# 4) Nginx reverse proxy ke http://127.0.0.1:3000, lalu HTTPS gratis:
sudo apt install -y certbot python3-certbot-nginx && sudo certbot --nginx -d domain-anda.id
```

## 4. Daftar periksa sebelum dipublikasikan
1. **HTTPS wajib.** Browser hanya mengizinkan GPS (tombol "Gunakan GPS") di HTTPS atau localhost.
2. Isi `SECRET` dengan string acak panjang (contoh: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`). Nilai contoh di `.env.example` jangan dipakai.
3. **Ganti password akun awal** `admin/admin123` dan `petugas/petugas123` (`npm run akun` atau menu Akun), lalu hapus akun yang tidak dipakai.
4. Set `TRUST_PROXY=1` bila di belakang proxy, agar pembatasan percobaan memakai IP pengunjung yang benar.
5. Set `COOKIE_SECURE=true` setelah HTTPS aktif.
6. Jangan unggah `.env`, `node_modules`, atau `data.db` ke Git/hosting publik (cek `.gitignore`).
7. Simpan `public/uploads` di penyimpanan persisten dan jadwalkan backup database (`pg_dump`).
8. Sesi login memakai penyimpanan memori bawaan Express: cukup untuk demo, tetapi sesi hilang saat server restart. Untuk produksi, ganti ke `connect-pg-simple`.
9. Ubin OpenStreetMap publik punya kebijakan pemakaian wajar; bila trafik tinggi, gunakan penyedia ubin sendiri atau berlangganan.
10. Sesuaikan koordinat lokasi awal dengan titik penelitian yang sebenarnya.
