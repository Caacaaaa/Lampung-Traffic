# Data batas administrasi

Jalankan `npm run boundary` untuk mengunduh poligon GeoJSON Kota Bandar Lampung dari layanan RBI Badan Informasi Geospasial (BIG). File disimpan sebagai `data/bandar-lampung.geojson` dan dipakai server untuk validasi titik laporan dengan point-in-polygon.

**Validasi dibuat fail-closed:** jika file GeoJSON belum tersedia atau tidak dapat dibaca, pengiriman laporan ditolak sementara. Ini mencegah titik di luar kota lolos karena penggunaan bounding box yang terlalu kasar. Pastikan file berhasil diunduh dan diverifikasi terhadap peta/batas resmi yang berlaku sebelum pelaporan diaktifkan.
