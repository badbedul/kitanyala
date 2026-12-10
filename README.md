# Kita Nyala — Frontend V1

Frontend publik awal untuk platform relawan dan donasi Kita Nyala.

## Teknologi
- HTML5
- CSS3
- JavaScript murni (tanpa framework)
- Google Fonts: DM Sans dan Plus Jakarta Sans

## Menjalankan
Buka repository melalui GitHub Pages setelah mengaktifkannya, atau jalankan secara lokal menggunakan Live Server / server statis dan buka `index.html`.

## Struktur
- `index.html` — landing page dan kerangka halaman publik.
- `style.css` — identitas visual, komponen, layout, dan responsive styles.
- `app.js` — data contoh, filter program, navigasi halaman, dan UI demo.

## Baseline produk yang dipertahankan
- Nama produk: Kita Nyala.
- Warna utama: `#127C2A`.
- Fokus: website publik, program, kampanye donasi, kegiatan relawan, registrasi/login, dashboard relawan, dan dashboard admin.
- Alur relawan: Daftar → Lengkapi Profil → Cari Aktivitas → Daftar → Verifikasi Admin → Diterima → Hadir → Selesai → Riwayat → Sertifikat.
- Donasi menggunakan pembayaran manual dengan verifikasi admin.

## Catatan tahap V1
Data program dalam `app.js` adalah data dummy untuk preview frontend. Login, registrasi, dashboard, donasi, verifikasi admin, dan penyimpanan belum terhubung ke backend/API maupun PostgreSQL. Jangan gunakan data contoh sebagai transaksi atau data operasional.

## Deploy ke GitHub Pages
1. Buka **Settings → Pages** di repository.
2. Pilih **Deploy from a branch**.
3. Pilih branch **main** dan folder **/(root)**.
4. Simpan, lalu tunggu GitHub Pages menerbitkan situs.


## Publikasi GitHub Pages

Workflow otomatis sudah disiapkan di `.github/workflows/deploy-pages.yml` untuk menerbitkan folder root setiap ada push ke branch `main`.

Langkah satu kali di GitHub:
1. Buka **Settings → Pages** pada repository.
2. Pada bagian **Build and deployment**, pilih **GitHub Actions** sebagai Source.
3. Buka tab **Actions**, lalu pantau workflow **Deploy Kita Nyala to GitHub Pages**.

Alamat situs setelah deployment berhasil: `https://badbedul.github.io/kitanyala/`.

Jika deployment belum berjalan setelah Pages diaktifkan, jalankan workflow melalui **Actions → Deploy Kita Nyala to GitHub Pages → Run workflow**.


## Identitas visual
- `assets/kita-nyala-logo.jpg` — logo resmi untuk header dan footer.
- Slot TikTok dan WhatsApp pada footer disiapkan; tautan final menunggu ID akun dan link chat resmi.


## Pengelolaan terpusat melalui backend

- Panel admin: \`/admin/\`
- Identitas visual: tema draft/publish di \`themes\` dan \`theme_settings\`.
- Konfigurasi setiap halaman: \`page_settings\`.
- Program, kampanye, kegiatan, artikel, pengguna, donasi, pendaftaran, dan audit log dibaca dari API.
- Workflow GitHub Pages hanya mengunggah artefak website publik dari folder \`dist\`; folder database, migration, dan function backend tidak dipublikasikan.

**Status aktivasi:** panel admin dan sambungan API sudah disiapkan di source code. Backend belum aktif sampai project database Kita Nyala dibuat, migration dijalankan, Edge Function dideploy, dan API URL diisi pada \`api-config.js\`.
