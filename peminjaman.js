const konten = document.getElementById('konten');
const notif = document.getElementById('notif');

async function init() {
  const user = await wajibLogin();
  if (!user) return;

  if ((await ambilRole(user)) === 'admin') {
    konten.innerHTML = '<p>Akun admin tidak dapat menyewa mobil. Gunakan akun user.</p>';
    return;
  }

  const tersimpan = sessionStorage.getItem('peminjaman');
  if (!tersimpan) {
    konten.innerHTML = '<p>Belum ada data peminjaman. <a href="mobil.html">Pilih mobil dulu</a>.</p>';
    return;
  }
  const p = JSON.parse(tersimpan);

  const pelanggan = await ambilPelanggan(user.id);
  if (!dataLengkap(pelanggan)) {
    location.href = `pengaturan.html?next=${encodeURIComponent(`form.html?id=${p.id_mobil}`)}`;
    return;
  }

  const { data: mobil, error } = await db
    .from('mobil').select('*').eq('id_mobil', p.id_mobil).maybeSingle();

  if (error || !mobil) {
    konten.innerHTML = '<p>Mobil tidak ditemukan. <a href="mobil.html">Kembali ke daftar mobil</a>.</p>';
    return;
  }

  if (mobil.status !== 'tersedia') {
    konten.innerHTML = '<p>Maaf, mobil ini baru saja disewa orang lain. <a href="mobil.html">Pilih mobil lain</a>.</p>';
    return;
  }

  const hari = hitungHari(p.tgl_pinjam, p.tgl_kembali);
  const total = hari * mobil.harga_sewa;

  konten.innerHTML = `
    <div class="ringkasan-grid">
      ${imgMobil(mobil.gambar, mobil.mobil, 'foto-besar')}
      <div>
        <h2>${esc(mobil.merk)} ${esc(mobil.mobil)}</h2>
        <p class="muted">Tahun ${esc(mobil.tahun)}</p>
        <p class="price">${rupiah(mobil.harga_sewa)} <small>/ hari</small></p>
        <table class="tabel">
          <tr><td>Tanggal pinjam</td><td>${esc(tglIndo(p.tgl_pinjam))}</td></tr>
          <tr><td>Tanggal kembali</td><td>${esc(tglIndo(p.tgl_kembali))}</td></tr>
          <tr><td>Lama sewa</td><td>${hari} hari</td></tr>
          <tr class="total"><td>Total harga</td><td>${rupiah(total)}</td></tr>
        </table>
      </div>
    </div>

    <h3>Data Peminjam</h3>
    <table class="tabel">
      <tr><td>Nama</td><td>${esc(pelanggan.nama)}</td></tr>
      <tr><td>Alamat</td><td>${esc(pelanggan.alamat)}</td></tr>
      <tr><td>NIK</td><td>${esc(pelanggan.nik)}</td></tr>
      <tr><td>TTL</td><td>${esc(pelanggan.ttl)}</td></tr>
      <tr><td>No. HP</td><td>${esc(pelanggan.no_hp)}</td></tr>
      <tr><td>Email</td><td>${esc(pelanggan.email || user.email)}</td></tr>
    </table>

    <div class="notif info">
      Pengajuan ini akan dikirim ke admin. Mobil baru disewa setelah admin menyetujui.
    </div>

    <div class="aksi">
      <a class="btn btn-outline" href="form.html?id=${encodeURIComponent(mobil.id_mobil)}">Ubah Tanggal</a>
      <button class="btn" id="btn-konfirmasi">Kirim Pengajuan ke Admin</button>
    </div>`;

  document.getElementById('btn-konfirmasi').addEventListener('click', (e) => kirim(e.target, user, p, mobil, total, pelanggan));
}

async function kirim(tombol, user, p, mobil, total, pelanggan) {
  notif.hidden = true;
  tombol.disabled = true;
  tombol.textContent = 'Mengirim...';

  const { error } = await db.from('peminjaman').insert({
    id_pelanggan: user.id,
    id_mobil: p.id_mobil,
    tgl_pinjam: p.tgl_pinjam,
    tgl_kembali: p.tgl_kembali,
  });

  if (error) {
    console.error(error);
    const pesan = String(error.message);
    tampilPesan(notif,
      pesan.includes('sedang disewa') ? 'Maaf, mobil ini baru saja disewa orang lain.'
      : pesan.includes('masih menunggu') ? 'Kamu sudah mengajukan mobil ini dan masih menunggu persetujuan admin. Cek menu Riwayat Sewa.'
      : 'Gagal mengirim pengajuan. Silakan coba lagi.');
    tombol.disabled = false;
    tombol.textContent = 'Kirim Pengajuan ke Admin';
    return;
  }

  sessionStorage.removeItem('peminjaman');
  konten.innerHTML = `
    <div class="selesai">
      <div class="centang">✔</div>
      <h2>Pengajuan Terkirim!</h2>
      <p>Terima kasih, <strong>${esc(pelanggan.nama)}</strong>. Pengajuan sewa
      <strong>${esc(mobil.merk)} ${esc(mobil.mobil)}</strong> pada
      ${esc(tglIndo(p.tgl_pinjam))} s/d ${esc(tglIndo(p.tgl_kembali))} sudah dikirim ke admin.</p>
      <p class="price">Total: ${rupiah(total)}</p>
      <p>${badgeStatus('menunggu')}</p>
      <p class="muted">Pantau status persetujuan di menu Riwayat Sewa.</p>
      <a class="btn" href="riwayat.html">Lihat Riwayat Sewa</a>
    </div>`;
}

init();
