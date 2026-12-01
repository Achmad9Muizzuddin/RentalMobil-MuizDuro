const daftar = document.getElementById('daftar');
const notif = document.getElementById('notif');

function kartuRiwayat(p) {
  const m = p.mobil || {};
  const catatan = {
    menunggu: 'Pengajuanmu sudah dikirim ke admin dan sedang menunggu persetujuan.',
    disetujui: 'Pengajuan disetujui. Silakan hubungi admin untuk pengambilan mobil.',
    ditolak: 'Maaf, pengajuan ini ditolak oleh admin.',
  }[p.status] || '';

  return `
    <article class="panel pinjam">
      ${imgMobil(m.gambar, m.mobil)}
      <div>
        <div class="pinjam-judul">
          <h3>${esc(m.merk)} ${esc(m.mobil)}</h3>
          ${badgeStatus(p.status)}
        </div>
        <p class="muted">Diajukan ${esc(waktuIndo(p.created_at))}</p>
        <table class="tabel">
          <tr><td>Tanggal pinjam</td><td>${esc(tglIndo(p.tgl_pinjam))}</td></tr>
          <tr><td>Tanggal kembali</td><td>${esc(tglIndo(p.tgl_kembali))}</td></tr>
          <tr class="total"><td>Total harga</td><td>${rupiah(p.total_harga)}</td></tr>
        </table>
        ${catatan ? `<p class="muted">${esc(catatan)}</p>` : ''}
        ${p.status === 'menunggu'
          ? `<div class="aksi"><button class="btn btn-sm btn-danger" data-batal="${esc(p.id_pinjaman)}">Batalkan Pengajuan</button></div>`
          : ''}
      </div>
    </article>`;
}

async function muat() {
  const user = await wajibLogin();
  if (!user) return;

  if ((await ambilRole(user)) === 'admin') {
    location.href = 'admin.html';
    return;
  }

  const { data, error } = await db
    .from('peminjaman')
    .select('*, mobil(*)')
    .eq('id_pelanggan', user.id)
    .order('created_at', { ascending: false });

  if (error) {
    console.error(error);
    daftar.innerHTML = '<p class="muted">Gagal memuat riwayat. Silakan muat ulang halaman.</p>';
    return;
  }

  if (!data.length) {
    daftar.innerHTML = '<div class="panel"><p>Belum ada peminjaman. <a href="mobil.html">Pilih mobil sekarang</a>.</p></div>';
    return;
  }

  daftar.innerHTML = data.map(kartuRiwayat).join('');
}

daftar.addEventListener('click', async (e) => {
  const tombol = e.target.closest('[data-batal]');
  if (!tombol) return;
  if (!confirm('Batalkan pengajuan ini?')) return;

  notif.hidden = true;
  tombol.disabled = true;

  const { error } = await db.rpc('ubah_status_peminjaman', {
    p_id: Number(tombol.dataset.batal),
    p_status: 'batal',
  });

  if (error) {
    console.error(error);
    tampilPesan(notif, 'Gagal membatalkan. Mungkin status sudah diubah admin.');
    tombol.disabled = false;
  }
  await muat();
});

muat();
