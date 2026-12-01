# Website Rental Mobil (HTML + CSS + JS + Supabase)

Tanpa Node/npm dan tanpa proses build. Library Supabase dimuat lewat CDN,
jadi komputer perlu terhubung ke internet.

## Alur Aplikasi

1. **User** login (atau daftar akun baru).
2. User **wajib mengisi data diri** di *Pengaturan Data* (nama, NIK, alamat, TTL, No. HP).
3. User memilih mobil dan tanggal sewa, lalu menekan **Kirim Pengajuan ke Admin**.
   Data diri + detail sewa masuk ke dashboard admin dengan status **Menunggu**.
4. **Admin** membuka *Dashboard Admin*, memeriksa data, lalu **Setujui** atau **Tolak**.
   - Disetujui -> mobil berubah menjadi *Disewa*.
   - Setelah mobil kembali, admin klik **Tandai Selesai** -> mobil *Tersedia* lagi.
5. User memantau status di *Riwayat Sewa* (dan bisa membatalkan selama masih Menunggu).

Status peminjaman: `menunggu` -> `disetujui` / `ditolak` -> `selesai` / `batal`.

## Akun Demo

| Role  | Email           | Password   |
|-------|-----------------|------------|
| User  | user@demo.com   | user123    |
| Admin | admin@demo.com  | admin123   |

Akun demo dibuat otomatis oleh `database.sql` (bagian 5). Hapus bagian itu dan
hapus akunnya dari Supabase (Authentication > Users) sebelum dipakai sungguhan.
Akun demo user sengaja dibuat tanpa data diri, supaya langkah "setting data" bisa dicoba.

## Struktur

```
rental-mobil/
├── index.html        Beranda
├── mobil.html        Daftar Mobil
├── login.html        Masuk / Daftar + info akun demo
├── pengaturan.html   [user] Data diri peminjam
├── form.html         [user] Pilih tanggal sewa
├── peminjaman.html   [user] Ringkasan + Kirim Pengajuan
├── riwayat.html      [user] Status pengajuan
├── admin.html        [admin] Setujui / tolak pengajuan
├── kontak.html       Kritik & Saran + Kontak Kami
├── css/style.css
├── js/
│   ├── config.js     <-- ISI URL & KEY SUPABASE DI SINI
│   ├── supabase.js   Koneksi Supabase
│   ├── main.js       Navbar, footer, fungsi bantu, fungsi login (wajibLogin, wajibAdmin)
│   └── home.js, mobil.js, login.js, pengaturan.js, form.js,
│       peminjaman.js, riwayat.js, admin.js, kontak.js
└── database.sql      Jalankan di Supabase SQL Editor
```

## Cara Menjalankan

1. Jalankan **`database.sql`** di Supabase: **SQL Editor > New query > paste > Run**.
   File ini aman dijalankan di database lama maupun baru (data yang ada tidak dihapus;
   status lama `dipesan`/`berjalan` otomatis menjadi `disetujui`).
2. Buka `js/config.js`, isi:
   - `SUPABASE_URL` = Project URL (**Project Settings > Data API**), tanpa `/rest/v1/`
   - `SUPABASE_KEY` = Publishable key atau anon key (**Project Settings > API Keys**)
3. (Disarankan) Supabase Dashboard > **Authentication > Providers > Email**:
   matikan **Confirm email** agar pendaftaran user baru langsung bisa login.
   Kalau dibiarkan aktif, user baru harus klik link konfirmasi di emailnya dulu
   (akun demo tidak terpengaruh).
4. Buka `index.html` memakai **Live Server** di VS Code (lebih stabil untuk sesi login
   dibanding klik dua kali file).

## Menjadikan Akun Lain sebagai Admin

Daftar akun lewat website, lalu jalankan di SQL Editor:

```sql
update profiles set role = 'admin' where email = 'emailkamu@contoh.com';
```

Role tidak bisa diubah dari website, hanya lewat SQL Editor / dashboard Supabase.

## Catatan Keamanan

- Publishable/anon key memang publik. Keamanan dijaga oleh Row Level Security di `database.sql`:
  user hanya bisa melihat/mengubah data miliknya; hanya admin yang bisa membaca semua
  data peminjam dan menyetujui/menolak.
- Perubahan status peminjaman hanya lewat fungsi database `ubah_status_peminjaman`,
  yang memeriksa role di server (bukan hanya di JavaScript).
- Jangan pernah memakai secret key atau `service_role` di `config.js`.
- Untuk online, upload semua file ke hosting statis (Netlify, GitHub Pages, dll).

## Pemecahan Masalah

- **Login admin malah diminta mengisi data / menu admin tidak muncul**: website gagal membaca
  role dari tabel `profiles`. Jalankan `database.sql` lagi (aman diulang) dan lihat hasilnya di
  SQL Editor. Kalau ada pesan `Akun demo ... gagal dibuat`, buat akunnya manual di
  Authentication > Users (centang *Auto Confirm User*), lalu jalankan `database.sql` sekali lagi.
- Pesan error merah di bagian atas website berisi penyebab sebenarnya dari database.

## Foto Mobil

Foto diambil dari kolom `gambar` di tabel `mobil` (Supabase > Table Editor > mobil).
Isi dengan salah satu:

- **Link langsung ke file gambar** (berakhiran `.jpg`, `.png`, atau `.webp`). Link halaman Google Images,
  Pinterest, atau Google Drive tidak bisa dipakai.
- **Supabase Storage**: buat bucket *Public*, upload foto, lalu salin *Public URL*-nya.
- **File di komputer sendiri**: taruh di folder `img/` lalu isi kolom dengan `img/avanza.jpg`.

Data contoh memakai `placehold.co` (gambar kotak bertuliskan nama mobil, bukan foto asli) dan butuh internet.
Kalau foto kosong atau gagal dimuat, website menampilkan gambar mobil abu-abu sebagai cadangan.
