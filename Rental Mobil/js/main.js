// Fungsi bantu + navbar/footer yang dipakai semua halaman

function rupiah(angka) {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(angka);
}

// Mencegah HTML dari database tampil sebagai kode (keamanan XSS)
function esc(teks) {
  return String(teks ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

// Jumlah hari sewa (minimal 1 hari, sama seperti perhitungan total harga)
function hitungHari(tglPinjam, tglKembali) {
  const selisih = Math.round((new Date(tglKembali) - new Date(tglPinjam)) / 86400000);
  return Math.max(selisih, 1);
}

// Tanggal hari ini (zona waktu lokal) format YYYY-MM-DD
function hariIni() {
  const sekarang = new Date();
  return new Date(sekarang.getTime() - sekarang.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
}

// 2026-05-12 -> 12 Mei 2026
function tglIndo(tgl) {
  if (!tgl) return '-';
  return new Date(`${tgl}T00:00:00`).toLocaleDateString('id-ID', {
    day: 'numeric', month: 'long', year: 'numeric',
  });
}

// Waktu pengajuan (timestamp dari database)
function waktuIndo(ts) {
  if (!ts) return '-';
  return new Date(ts).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
}

// Menampilkan pesan sukses/error di elemen tertentu
function tampilPesan(el, teks, tipe = 'error') {
  el.className = `notif ${tipe}`;
  el.textContent = teks;
  el.hidden = false;
}

// Label status peminjaman
const STATUS_PINJAM = {
  menunggu:  { label: 'Menunggu persetujuan', kelas: 'wait' },
  disetujui: { label: 'Disetujui',            kelas: 'ok' },
  ditolak:   { label: 'Ditolak',              kelas: 'no' },
  selesai:   { label: 'Selesai',              kelas: 'gray' },
  batal:     { label: 'Dibatalkan',           kelas: 'gray' },
};

function badgeStatus(status) {
  const s = STATUS_PINJAM[status] || { label: status, kelas: 'gray' };
  return `<span class="badge ${s.kelas}">${esc(s.label)}</span>`;
}

// ---------- Gambar mobil ----------
// Gambar cadangan (dibuat di browser, tidak butuh internet) kalau foto kosong / gagal dimuat
var GAMBAR_CADANGAN = 'data:image/svg+xml;utf8,' + encodeURIComponent(
  "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 600 400'>" +
  "<rect width='600' height='400' fill='#E4E9E6'/>" +
  "<path d='M185 205l28-48h174l38 48z' fill='#B8C2BD'/>" +
  "<rect x='120' y='205' width='360' height='62' rx='18' fill='#B8C2BD'/>" +
  "<circle cx='195' cy='270' r='32' fill='#8E9A95'/><circle cx='195' cy='270' r='12' fill='#E4E9E6'/>" +
  "<circle cx='405' cy='270' r='32' fill='#8E9A95'/><circle cx='405' cy='270' r='12' fill='#E4E9E6'/>" +
  "<text x='300' y='350' text-anchor='middle' font-family='sans-serif' font-size='22' fill='#7C8984'>Foto belum tersedia</text>" +
  "</svg>"
);

// Tag <img> mobil: pakai gambar cadangan kalau URL kosong atau gagal dimuat
function imgMobil(url, alt, kelas = '') {
  const src = url && String(url).trim() ? String(url).trim() : GAMBAR_CADANGAN;
  return `<img ${kelas ? `class="${kelas}" ` : ''}src="${esc(src)}" alt="${esc(alt)}" loading="lazy" referrerpolicy="no-referrer" onerror="this.onerror=null;this.src=GAMBAR_CADANGAN">`;
}

// Kartu mobil (dipakai di Beranda dan Daftar Mobil)
function kartuMobil(m) {
  const tersedia = m.status === 'tersedia';
  return `
    <article class="card">
      ${imgMobil(m.gambar, `${m.merk} ${m.mobil}`)}
      <div class="card-body">
        <span class="badge ${tersedia ? 'ok' : 'no'}">${tersedia ? 'Tersedia' : 'Disewa'}</span>
        <h3>${esc(m.merk)} ${esc(m.mobil)}</h3>
        <p class="muted">Tahun ${esc(m.tahun)}</p>
        <p class="price">${rupiah(m.harga_sewa)} <small>/ hari</small></p>
        ${
          tersedia
            ? `<a class="btn" href="form.html?id=${encodeURIComponent(m.id_mobil)}">Pilih Mobil</a>`
            : `<button class="btn" disabled>Tidak Tersedia</button>`
        }
      </div>
    </article>`;
}

// ---------- Autentikasi ----------

// User yang sedang login (atau null)
async function ambilUser() {
  const { data } = await db.auth.getSession();
  return data.session ? data.session.user : null;
}

// Banner merah kalau database belum siap (supaya penyebabnya kelihatan, bukan diam-diam)
let bannerDbTampil = false;
function bannerDb(error) {
  console.error(error);
  if (bannerDbTampil) return;
  bannerDbTampil = true;
  const b = document.createElement('div');
  b.className = 'notif error';
  b.style.cssText = 'margin:0;border-radius:0;text-align:center';
  b.textContent = `Database belum siap: ${error.message}. Jalankan ulang database.sql di Supabase SQL Editor.`;
  document.body.prepend(b);
}

// 'admin' atau 'user'
async function ambilRole(user) {
  const { data, error } = await db.from('profiles').select('role').eq('id', user.id).maybeSingle();
  if (error) bannerDb(error);
  return data ? data.role : 'user';
}

// Data diri peminjam (null kalau belum pernah diisi)
async function ambilPelanggan(userId) {
  const { data, error } = await db.from('pelanggan').select('*').eq('id_pelanggan', userId).maybeSingle();
  if (error) bannerDb(error);
  return data;
}

function dataLengkap(p) {
  return !!(p && p.nama && p.nik && p.alamat && p.ttl && p.no_hp);
}

// Hanya izinkan redirect ke halaman .html di folder yang sama (cegah open redirect)
function tujuanAman(next) {
  return /^[a-z0-9_-]+\.html(\?[^\s]*)?$/i.test(next || '') ? next : null;
}

// Pakai di awal halaman yang wajib login. Mengembalikan user, atau null (lalu diarahkan ke login).
async function wajibLogin() {
  const user = await ambilUser();
  if (user) return user;
  const file = location.pathname.split('/').pop() || 'index.html';
  location.href = `login.html?next=${encodeURIComponent(file + location.search)}`;
  return null;
}

// Pakai di halaman khusus admin
async function wajibAdmin() {
  const user = await wajibLogin();
  if (!user) return null;
  const role = await ambilRole(user);
  if (role !== 'admin') {
    const wadah = document.querySelector('main .container');
    wadah.innerHTML = `
      <div class="panel">
        <h2>Akses ditolak</h2>
        <p class="muted" style="margin-bottom:16px">Halaman ini hanya untuk admin.</p>
        <a class="btn" href="index.html">Kembali ke Beranda</a>
      </div>`;
    return null;
  }
  return user;
}

async function keluar() {
  await db.auth.signOut();
  sessionStorage.removeItem('peminjaman');
  location.href = 'index.html';
}

// ---------- Navbar & Footer ----------
const MENU = [
  { href: 'index.html', label: 'Beranda' },
  { href: 'mobil.html', label: 'Daftar Mobil' },
  { href: 'kontak.html', label: 'Kritik & Kontak' },
];

async function renderMenuAkun(file) {
  const el = document.getElementById('nav-auth');
  if (!el) return;

  const user = await ambilUser();
  if (!user) {
    el.innerHTML = '<a class="btn btn-sm" href="login.html">Masuk</a>';
    return;
  }

  const role = await ambilRole(user);
  let nama = 'Admin';
  let tautan = [{ href: 'admin.html', label: 'Dashboard Admin' }];

  if (role !== 'admin') {
    const p = await ambilPelanggan(user.id);
    nama = (p && p.nama) || user.email;
    tautan = [
      { href: 'riwayat.html', label: 'Riwayat Sewa' },
      { href: 'pengaturan.html', label: 'Pengaturan Data' },
    ];
  }

  el.innerHTML = `
    ${tautan.map((m) => `<a href="${m.href}" class="${m.href === file ? 'active' : ''}">${m.label}</a>`).join('')}
    <span class="nav-user" title="${esc(user.email)}">${esc(nama)}${role === 'admin' ? ' <span class="badge ok">admin</span>' : ''}</span>
    <button type="button" class="btn btn-sm btn-outline" id="btn-keluar">Keluar</button>`;

  document.getElementById('btn-keluar').addEventListener('click', keluar);
}

function renderLayout() {
  const file = location.pathname.split('/').pop() || 'index.html';

  const navbar = document.getElementById('navbar');
  if (navbar) {
    navbar.className = 'navbar';
    navbar.innerHTML = `
      <div class="container nav-inner">
        <a class="logo" href="index.html"><img class="logo-mark" src="gambar/logo.svg" alt="" width="36" height="36">RentalMobil</a>
        <nav>
          ${MENU.map(
            (m) => `<a href="${m.href}" class="${m.href === file ? 'active' : ''}">${m.label}</a>`
          ).join('')}
          <span class="nav-auth" id="nav-auth"></span>
        </nav>
      </div>`;
    renderMenuAkun(file);
  }

  const footer = document.getElementById('footer');
  if (footer) {
    footer.className = 'footer';
    footer.innerHTML = `<div class="container">&copy; ${new Date().getFullYear()} RentalMobil. Semua hak dilindungi.</div>`;
  }
}

renderLayout();
