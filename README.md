# Chess PDF OCR — starter v0.1

Aplikasi awal untuk menguji OCR pada PDF catur hasil pindai.

## Fitur saat ini
- Unggah dan tampilkan PDF.
- OCR halaman terpilih atau seluruh halaman.
- OCR bahasa Inggris menggunakan Tesseract.js.
- Hasil dapat diunduh sebagai TXT.
- Pemrosesan OCR dilakukan di browser.

## Jalankan di komputer
Membutuhkan Node.js 20 atau lebih baru.

```bash
npm install
npm run dev
```

Buka alamat lokal yang ditampilkan Vite.

## Deploy ke Vercel
1. Unggah seluruh isi folder proyek ke repositori GitHub (struktur folder harus dipertahankan).
2. Di Vercel pilih **Add New → Project**, lalu impor repositori.
3. Framework: Vite. Build command: `npm run build`. Output directory: `dist`.
4. Deploy.

## Batasan versi awal
- OCR baru memakai bahasa Inggris.
- Notasi catur belum memiliki koreksi khusus; hasil `O-O`, `Nf3`, `Bxc6`, dan sejenisnya perlu diuji.
- Ekspor saat ini berupa TXT, belum PDF searchable yang mempertahankan halaman asli.
- Tesseract dan data bahasa diunduh saat pertama kali dipakai; offline penuh belum disiapkan.
- OCR seluruh buku 300 halaman dapat memakan waktu dan memori. Uji beberapa halaman terlebih dahulu.

## Rencana pengembangan
1. Prapemroses gambar (grayscale, threshold, deskew).
2. Koreksi notasi catur berbasis pola SAN/PGN.
3. Ekspor PDF searchable dengan lapisan teks.
4. Deteksi diagram papan catur.
5. Cache model OCR dan PWA untuk penggunaan offline.
# chess-pdf-ocr.
