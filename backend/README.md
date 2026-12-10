# Kita Nyala Backend V1

REST API terpusat berbasis Supabase Edge Functions + PostgreSQL.

## Prinsip
- PostgreSQL merupakan sumber kebenaran data operasional dan transaksi.
- Schema inti mengikuti database V1: 21 tabel.
- Edge Function \`kn-api\` menjadi pintu API pusat.
- Frontend publik dan Admin Dashboard memanggil API, tidak menyimpan data operasional sebagai source of truth.
- Seluruh endpoint admin memeriksa role ADMIN di backend.
- Token API internal menggunakan HMAC JWT berumur 2 jam. Password di-hash di backend dengan PBKDF2-HMAC-SHA256 310.000 iterasi.
- Perubahan pembayaran dan status pendaftaran menggunakan fungsi PostgreSQL transaksional.
- File bukti pembayaran harus disimpan privat di Google Drive; kolom database hanya menyimpan referensi internal \`gdrive://FILE_ID\`.

## Isi
- \`supabase/migrations/202612100001_schema_v1.sql\` — locked database schema V1.
- \`supabase/migrations/202612100002_backend_procedures_v1.sql\` — transaksi publikasi tema, donasi, pembayaran, review relawan, attendance, dan completion.
- \`supabase/functions/kn-api/index.ts\` — API.
- \`supabase/config.toml\` — function config.
- \`../admin/\` — Admin Dashboard static client.

## API utama
- \`GET /health\`, \`GET /api/site-config\`
- \`POST /api/auth/register\`, \`POST /api/auth/login\`, \`GET /api/auth/me\`, \`POST /api/auth/logout\`
- Public read: \`/api/programs\`, \`/api/campaigns\`, \`/api/activities\`, \`/api/articles\`, \`/api/skills\`, \`/api/interests\`
- Admin appearance: \`/api/admin/themes\`, \`/api/admin/themes/:id/settings\`, \`/api/admin/themes/:id/publish\`
- Admin pages: \`/api/admin/page-settings\`, \`/api/admin/page-settings/:page_key\`
- Admin operational: dashboard, programs, campaigns, activities, articles, users, donations, applications, audit logs.
- Member: own profile, volunteer profile, own donations and applications, activity application.
- Donations: create, read limited status, submit internal Drive proof reference.

## Menyiapkan deployment
1. Buat project Supabase khusus Kita Nyala.
2. Jalankan migration berurutan.
3. Deploy function \`kn-api\` dengan \`verify_jwt=false\` karena function memverifikasi token API internal.
4. Set secret \`KITA_NYALA_JWT_SECRET\`. Bila secret khusus belum dibuat, function memiliki fallback server-side ke service-role key; secret key tidak pernah dikirim ke browser.
5. Masukkan URL function pada \`api-config.js\`.
6. Buat akun dari register endpoint, lalu ubah role akun admin menggunakan operator database tepercaya.
7. Aktifkan Admin Dashboard di \`/admin/\`.

## Batas integrasi saat ini
- Upload langsung dari browser ke Google Drive belum diaktifkan. API pembayaran menerima referensi internal Drive yang sudah tersimpan; integrasi OAuth/Drive upload perlu disambungkan sebelum pembayaran produksi.
- Rate limiting terdistribusi dan verifikasi email perlu ditambahkan sebelum go-live.
- Periksa RLS dan permission database saat project database pertama kali dibuat. Jangan pernah expose service-role key ke frontend.
