# Chess PDF OCR v0.2

- Unggah dan tampilkan PDF.
- OCR satu halaman atau seluruh PDF dengan Tesseract.js (bahasa Inggris).
- Ekspor hasil teks ke TXT.
- Ekspor PDF Searchable: mempertahankan halaman asli dan menambahkan lapisan teks OCR transparan pada halaman yang telah diproses.

## Jalankan lokal
Node.js 20+:
```bash
npm install
npm run dev
```

## Perbarui proyek yang sudah ada di GitHub
Ekstrak ZIP ini. Salin/unggah file penggantinya ke repositori dengan struktur folder yang sama. Pastikan `package.json` ikut diperbarui karena versi ini menambahkan dependensi `pdf-lib`. Setelah commit dan push, Vercel akan menjalankan deployment baru.

## Catatan
OCR seluruh buku besar dapat memakan waktu dan memori. Uji beberapa halaman dahulu. Versi ini menggunakan OCR bahasa Inggris dan lapisan teks transparan; kualitas notasi catur serta karakter khusus masih perlu pengembangan lebih lanjut.
