# Panduan Go Live: GitHub → Cloudflare → Telegram (langkah demi langkah)

Perkiraan waktu: 60–90 menit. Tidak perlu menginstal apa pun di komputer jika Anda mengikuti Jalur 1 di Bagian D.

## 0. Apakah sudah siap go live?
**Siap untuk uji coba terbatas (soft launch)**: kode, database, login, booking, pembayaran manual, dan Telegram sudah lolos uji otomatis di komputer pengembangan (101 uji API, 9 uji UI, 16 uji lain). **Belum pernah dijalankan di akun Cloudflare Anda**, jadi anggap deploy pertama sebagai tahap uji. Jangan buka untuk publik luas sebelum **Bagian G (tes pertama)** lolos semua.
Yang perlu Anda ketahui: pembayaran tetap manual (customer unggah bukti, admin verifikasi), belum ada fitur "lupa password" lewat email, dan customer tidak menerima Telegram (hanya admin dan trainer).

**Prinsip keamanan rencana ini:** versi live dibuat sebagai proyek Cloudflare **baru** bernama `ptb-live`. Situs demo lama (`lushencounters`) tidak disentuh, jadi kalau ada masalah demo tetap jalan.

## A. Siapkan dulu (10 menit)
Siapkan di password manager (jangan di chat atau dokumen publik):
1. **Email admin** (misalnya email bisnis Anda) dan **password admin** yang panjang dan unik (minimal 12 karakter).
2. **Webhook secret**: teks acak 32+ karakter (huruf, angka, `_` atau `-`). Bisa dibuat dari password manager.
3. Akun: GitHub (sudah ada), Cloudflare (sudah ada), Telegram (aplikasi di ponsel).

## B. Unggah kode ke GitHub (10 menit)
1. Ekstrak `personal-trainer-booking-v2.2.zip` di komputer.
2. Buka repo Anda di github.com (`LushEncounters`). Klik **Add file → Upload files**.
3. Buka folder hasil ekstrak, pilih **semua isi di dalam folder** (bukan file zip-nya dan bukan folder pembungkusnya), lalu seret ke jendela browser. Pastikan ikut terunggah: folder `src`, `worker`, `migrations`, `public`, `docs`, `tests`, serta file `package.json`, `package-lock.json`, `wrangler.live.jsonc`, `.env.live`, `.gitignore`. File berawalan titik sering tersembunyi di Explorer/Finder; aktifkan "tampilkan file tersembunyi" bila perlu. Jangan ikut menyeret `node_modules` atau `dist`.
4. Tunggu semua file selesai, pilih **Commit directly to the main branch**, klik **Commit changes**.
5. **Cek:** di halaman repo harus ada folder `worker` dan `migrations`, dan file `wrangler.live.jsonc`.
Catatan: proyek demo lama akan otomatis membangun ulang dan seharusnya tetap berhasil (sudah diuji). Jika demo gagal build, itu tidak memengaruhi langkah berikutnya.

## C. Buat database D1 dan pasang ID-nya (10 menit)
1. Cloudflare dashboard → **Storage & Databases → D1 SQL database → Create database**. Nama: `ptb-db`. Klik Create.
2. Di halaman database, salin **Database ID** (deretan huruf-angka panjang).
3. Di GitHub, buka file `wrangler.live.jsonc` → ikon pensil (Edit). Ganti tulisan `REPLACE_WITH_YOUR_D1_ID` dengan ID tadi (tetap di dalam tanda kutip). Klik **Commit changes**.

## D. Isi struktur database (5 menit). Pilih SATU jalur
**Jalur 1 (tanpa instal, disarankan untuk pemula):**
1. Di Cloudflare: D1 → `ptb-db` → tab **Console**.
2. Buka file `docs/setup-database.sql` dari repo (atau dari zip), salin seluruh isinya, tempel di Console, klik **Execute**.
3. Jika Console menolak karena terlalu panjang atau ada banyak perintah, tempel dan jalankan file migrasi satu per satu **berurutan**: `migrations/0001_init.sql`, `0002_settings.sql`, `0003_login_attempts.sql`, `0004_telegram.sql`.
4. **Cek:** di tab Tables harus muncul `users`, `sessions`, `trainers`, `bookings`, `notifications`, `settings`, `login_attempts`, `telegram_links`.
**Jalur 2 (dengan Node.js terpasang):** di folder proyek jalankan `npm install`, `npx wrangler login`, lalu `npx wrangler d1 migrations apply DB -c wrangler.live.jsonc --remote`.
⚠️ Jangan mencampur kedua jalur. Jika nanti ada pembaruan skema, Anda harus menjalankan file migrasi baru dengan jalur yang sama.

## E. Buat proyek Cloudflare baru dari repo (10 menit)
1. **Workers & Pages → Create application →** pilih opsi impor dari **Git repository** (bukan "Hello World"), pilih repo Anda.
2. **Nama proyek: `ptb-live`** (harus persis sama dengan `name` di `wrangler.live.jsonc`; jika berbeda, build akan gagal).
3. Pengaturan build:
   - Build command: `npm run build:live`
   - Deploy command: `npx wrangler deploy -c wrangler.live.jsonc`
   - Root directory: `/`
4. Simpan dan deploy. Build pertama akan jalan; pada tahap ini login admin belum bisa karena secret belum diisi (normal).
5. Catat alamat situs (`https://ptb-live.<akun>.workers.dev`).

## F. Isi Secrets (5 menit)
1. Buka proyek `ptb-live` → **Settings → Variables and Secrets → Add**.
2. Tambahkan dua entri, tipe **Secret**: `ADMIN_EMAIL` dan `ADMIN_PASSWORD` (nilai dari Bagian A).
3. ⚠️ Jangan isi di bagian **Build variables**. Itu untuk proses build, bukan untuk aplikasi yang berjalan.
4. Deploy ulang (Deployments → **Retry build**, atau commit kecil ke GitHub).

## G. Tes pertama (smoke test, 20 menit). Semua harus lolos
Gunakan jendela biasa untuk admin dan **jendela incognito** untuk customer.
1. Buka alamat situs. Beranda tampil, tombol **Log in** ada di kanan atas (tidak ada pemilih "DEMO").
2. **Admin:** Log in dengan email/password dari Bagian A. Buka nama Anda di header → halaman Akun → **ganti password admin** (password dari secret hanya dipakai membuat akun sekali).
3. **Admin → Trainers and pricing:** isi nama, email login, password sementara (8+), klik **Add trainer**. Klik **Edit**, lengkapi profil, area, gym, dan simpan. Atur harga.
4. **Admin → QRIS:** unggah gambar QRIS asli bisnis Anda, pastikan berstatus aktif.
5. **Customer (incognito):** Register, pilih trainer, lakukan booking sampai halaman bayar. QRIS Anda tampil. Unggah bukti, tunggu "Waiting for admin verification".
6. **Admin:** di bagian Payments klik **Approve**. Status customer menjadi CONFIRMED.
7. **Trainer:** log in dengan akun trainer tadi: booking dan notifikasi tampil; trainer menggantikan password sementara lewat halaman Akun.
8. **Kedaluwarsa:** Admin → System settings, ubah "Payment deadline" jadi 1 menit. Buat booking baru tanpa membayar, tunggu 2 menit, muat ulang: statusnya **EXPIRED**. Kembalikan deadline ke 30.
9. **Keamanan dasar:** coba salah password 5 kali: percobaan keenam harus ditolak dengan pesan "Too many attempts".

## H. Telegram (20 menit)
**H1. Buat bot** (di aplikasi Telegram): cari **@BotFather** (pastikan ada centang biru) → kirim `/newbot` → isi nama tampilan → isi username yang berakhiran `bot` (misalnya `pt_booking_jkt_bot`). BotFather memberi **token** (bentuk `123456:ABC...`). Simpan di password manager. **Siapa pun yang memegang token menguasai bot Anda.** Jika bocor, kirim `/revoke` ke BotFather.
**H2. Pasang secret:** di Cloudflare proyek `ptb-live` → Settings → Variables and Secrets → tambah (tipe **Secret**): `TELEGRAM_BOT_TOKEN` (token dari H1) dan `TELEGRAM_WEBHOOK_SECRET` (teks acak dari Bagian A). Lalu **deploy ulang**.
**H3. Daftarkan webhook:** log in sebagai admin lewat **alamat https situs Anda** → bagian **Telegram** di dashboard admin. Harus tampil "Bot token: valid (@nama_bot)". Klik **Register webhook for this site**. Harus tampil alamat webhook dan tidak ada "last Telegram error".
**H4. Hubungkan akun:** admin dan **setiap trainer** membuka dashboard masing-masing → bagian Telegram → **Connect Telegram** → **Open Telegram and press Start** → tekan **Start** di Telegram. Bot membalas "Connected" dan halaman berubah menjadi terhubung. Klik **Send test message** untuk memastikan.
**H5. Uji:** buat booking baru sebagai customer → trainer menerima pesan Telegram. Unggah bukti bayar → admin menerima pesan. Admin approve → trainer menerima pesan verifikasi.
Aturan penting: bot tidak bisa memulai percakapan, jadi setiap orang harus menekan Start sendiri. Hanya chat pribadi yang didukung (bukan grup). Kirim `/stop` ke bot untuk mematikan notifikasi. Customer tidak menerima Telegram. Jika Anda mengganti alamat situs (misalnya custom domain), klik **Register webhook** lagi dari alamat baru.

## I. Domain sendiri (opsional)
Proyek `ptb-live` → Settings → Domains & Routes → tambahkan domain Anda (domain harus dikelola di Cloudflare). Setelah aktif, buka admin dari domain baru dan klik **Register webhook** lagi.

## J. Checklist sebelum dibuka ke publik
- [ ] Password admin sudah diganti lewat halaman Akun dan disimpan di password manager.
- [ ] Semua trainer sudah mengganti password sementara.
- [ ] QRIS asli sudah diunggah dan diuji (jumlah transfer sesuai).
- [ ] Situs **demo lama** (`lushencounters`) masih memuat "Admin Demo" yang terbuka untuk siapa saja. Hapus proyek itu atau jangan sebarkan alamatnya.
- [ ] Kebijakan privasi dan persetujuan pengguna disiapkan (data nama dan email tersimpan; UU PDP; konfirmasi ke ahli hukum).
- [ ] Rencana cadangan: D1 menyediakan fitur pemulihan data (cek halaman dokumentasi D1 "Time Travel" untuk batas waktunya, belum saya verifikasi) dan ekspor manual lewat `npx wrangler d1 export`.
- [ ] Batas gratis Workers/D1 dicek di halaman harga Cloudflare sesuai perkiraan jumlah pengguna.
- [ ] Opsional: aturan rate-limiting Cloudflare untuk `/api/auth/*` sebagai lapisan kedua.

## K. Jika ada masalah
| Gejala | Kemungkinan penyebab dan solusi |
|---|---|
| Build gagal: nama proyek tidak cocok | Nama proyek Cloudflare harus sama persis dengan `name` di `wrangler.live.jsonc` (`ptb-live`). |
| Build gagal soal database / `database_id` | ID D1 belum diganti di `wrangler.live.jsonc` (Bagian C) atau salah salin. |
| Situs tampil tetapi semua data kosong / error "Internal error" | Skema database belum diisi (Bagian D). Cek tab Tables di D1. |
| Login admin selalu gagal | Secret `ADMIN_EMAIL`/`ADMIN_PASSWORD` belum diisi atau diisi di "Build variables"; isi sebagai Secret lalu deploy ulang. Setelah login sukses pertama, mengubah secret tidak mengubah password. |
| "Too many attempts" | Batas keamanan login. Tunggu waktu yang tertera (maks 15 menit). |
| Telegram: "Bot token: rejected" | Token salah/dicabut. Salin ulang dari BotFather, perbarui secret, deploy ulang. |
| Telegram: webhook "last error ... 403" | `TELEGRAM_WEBHOOK_SECRET` berubah setelah webhook didaftarkan. Klik **Register webhook** lagi. |
| Tombol Connect Telegram menampilkan "not set up" | Dua secret Telegram belum terisi atau belum deploy ulang. |
| Tidak ada pesan masuk di Telegram | Orang tersebut belum menekan **Start**, atau sudah mengirim `/stop`. Hubungkan ulang dari dashboard. Cek juga "Waiting updates" di panel admin. |
| Halaman `/trainers/xxx` kosong saat dibuka langsung | Pastikan deploy memakai `wrangler.live.jsonc` (ada `not_found_handling: single-page-application`). |

## L. Membatalkan
Hapus proyek `ptb-live` di Cloudflare untuk menghentikan versi live. Demo lama tidak terpengaruh. Database D1 tetap ada sampai Anda menghapusnya sendiri.

## M. Yang belum teruji
Semua langkah di dashboard Cloudflare, Telegram sungguhan (uji memakai server tiruan), tampilan di browser dan ponsel, dan beban pengguna. Nama menu Cloudflare/Telegram dapat berbeda dari yang tertulis; ikuti tampilan terbaru. Jika ada langkah yang gagal, kirim tangkapan layar atau log build.
