const daftar = document.getElementById('daftar');
const filterEl = document.getElementById('filter');
const notif = document.getElementById('notif');

const FILTER = [
  { id: 'menunggu',  label: 'Menunggu',  cocok: (s) => s === 'menunggu' },
  { id: 'disetujui', label: 'Disetujui', cocok: (s) => s === 'disetujui' },
  { id: 'riwayat',   label: 'Riwayat',   cocok: (s) => ['selesai', 'ditolak', 'batal'].includes(s) },
  { id: 'semua',     label: 'Semua',     cocok: () => true },
];

let semuaData = [];
let filterAktif = 'menunggu';

function renderFilter() {
  filterEl.innerHTML = FILTER.map((f) => {
    const jumlah = semuaData.filter((p) => f.cocok(p.status)).length;
    return `<button type="button" class="chip ${f.id === filterAktif ? 'active' : ''}" data-filter="${f.id}">
      ${f.label} <span class="chip-jumlah">${jumlah}</span></button>`;
  }).join('');
}

function kartuAdmin(p) {
  const m = p.mobil || {};
  const c = p.pelanggan || {};
  const hari = hitungHari(p.tgl_pinjam, p.tgl_kembali);

  let aksi = '';
  if (p.status === 'menunggu') {
    aksi = `
      <button class="btn btn-sm btn-success" data-aksi="disetujui" data-id="${esc(p.id_pinjaman)}">Setujui</button>
      <button class="btn btn-sm btn-danger" data-aksi="ditolak" data-id="${esc(p.id_pinjaman)}">Tolak</button>`;
  } else if (p.status === 'disetujui') {
    aksi = `
      <button class="btn btn-sm btn-success" data-aksi="selesai" data-id="${esc(p.id_pinjaman)}">Tandai Selesai (Mobil Kembali)</button>
      <button class="btn btn-sm btn-danger" data-aksi="batal" data-id="${esc(p.id_pinjaman)}">Batalkan</button>`;
  }

  return `
    <article class="panel">
      <div class="pinjam-judul">
        <h3>#${esc(p.id_pinjaman)} &middot; ${esc(m.merk)} ${esc(m.mobil)}</h3>
        ${badgeStatus(p.status)}
      </div>
      <p class="muted">Diajukan ${esc(waktuIndo(p.created_at))}</p>

      <div class="admin-grid">
        <div>
          <h4>Data Peminjam</h4>
          <table class="tabel">
            <tr><td>Nama</td><td>${esc(c.nama || '-')}</td></tr>
            <tr><td>NIK</td><td>${esc(c.nik || '-')}</td></tr>
            <tr><td>TTL</td><td>${esc(c.ttl || '-')}</td></tr>
            <tr><td>Alamat</td><td>${esc(c.alamat || '-')}</td></tr>
            <tr><td>No. HP</td><td>${esc(c.no_hp || '-')}</td></tr>
            <tr><td>Email</td><td>${esc(c.email || '-')}</td></tr>
          </table>
        </div>
        <div>
          <h4>Detail Sewa</h4>
          <table class="tabel">
            <tr><td>Mobil</td><td>${esc(m.merk)} ${esc(m.mobil)} (${esc(m.tahun)})</td></tr>
            <tr><td>Status mobil</td><td>${m.status === 'tersedia' ? 'Tersedia' : 'Sedang disewa'}</td></tr>
            <tr><td>Tanggal pinjam</td><td>${esc(tglIndo(p.tgl_pinjam))}</td></tr>
            <tr><td>Tanggal kembali</td><td>${esc(tglIndo(p.tgl_kembali))}</td></tr>
            <tr><td>Lama sewa</td><td>${hari} hari</td></tr>
            <tr class="total"><td>Total harga</td><td>${rupiah(p.total_harga)}</td></tr>
          </table>
        </div>
      </div>
      ${aksi ? `<div class="aksi">${aksi}</div>` : ''}
    </article>`;
}

function renderDaftar() {
  const f = FILTER.find((x) => x.id === filterAktif);
  const tampil = semuaData.filter((p) => f.cocok(p.status));
  daftar.innerHTML = tampil.length
    ? tampil.map(kartuAdmin).join('')
    : '<div class="panel"><p class="muted">Tidak ada data.</p></div>';
}

async function muat() {
  const { data, error } = await db
    .from('peminjaman')
    .select('*, pelanggan(*), mobil(*)')
    .order('created_at', { ascending: false })
    .limit(500);

  if (error) {
    console.error(error);
    daftar.innerHTML = '<p class="muted">Gagal memuat data. Pastikan database.sql sudah dijalankan.</p>';
    return;
  }
  semuaData = data;
  renderFilter();
  renderDaftar();
}

filterEl.addEventListener('click', (e) => {
  const chip = e.target.closest('[data-filter]');
  if (!chip) return;
  filterAktif = chip.dataset.filter;
  renderFilter();
  renderDaftar();
});

const KONFIRMASI = {
  disetujui: 'Setujui peminjaman ini? Mobil akan ditandai sedang disewa.',
  ditolak: 'Tolak pengajuan ini?',
  selesai: 'Tandai selesai? Mobil akan kembali tersedia.',
  batal: 'Batalkan peminjaman ini? Mobil akan kembali tersedia.',
};

daftar.addEventListener('click', async (e) => {
  const tombol = e.target.closest('[data-aksi]');
  if (!tombol) return;

  const status = tombol.dataset.aksi;
  if (!confirm(KONFIRMASI[status])) return;

  notif.hidden = true;
  tombol.disabled = true;

  const { error } = await db.rpc('ubah_status_peminjaman', {
    p_id: Number(tombol.dataset.id),
    p_status: status,
  });

  if (error) {
    console.error(error);
    tampilPesan(notif, String(error.message).includes('sedang disewa')
      ? 'Tidak bisa disetujui: mobil ini sedang disewa. Tolak pengajuan ini atau selesaikan sewa yang berjalan.'
      : 'Gagal mengubah status. Silakan coba lagi.');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  await muat();
});

(async () => {
  const admin = await wajibAdmin();
  if (admin) await muat();
})();
