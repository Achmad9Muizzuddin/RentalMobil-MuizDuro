const idMobil = new URLSearchParams(location.search).get('id');
const ringkasan = document.getElementById('ringkasan');
const dataDiri = document.getElementById('data-diri');
const formPeminjam = document.getElementById('form-peminjam');
const notif = document.getElementById('notif');
const estimasi = document.getElementById('estimasi');
const inputPinjam = document.getElementById('tgl_pinjam');
const inputKembali = document.getElementById('tgl_kembali');

let mobil = null;

async function init() {
  if (!idMobil) {
    ringkasan.innerHTML = '<p>Belum ada mobil dipilih. <a href="mobil.html">Pilih mobil dulu</a>.</p>';
    return;
  }

  // 1. Wajib login
  const user = await wajibLogin();
  if (!user) return;

  if ((await ambilRole(user)) === 'admin') {
    ringkasan.innerHTML = '<p>Akun admin tidak dapat menyewa mobil. Gunakan akun user.</p>';
    return;
  }

  // 2. Wajib mengisi data diri
  const pelanggan = await ambilPelanggan(user.id);
  if (!dataLengkap(pelanggan)) {
    location.href = `pengaturan.html?next=${encodeURIComponent(`form.html?id=${idMobil}`)}`;
    return;
  }

  // 3. Data mobil
  const { data, error } = await db.from('mobil').select('*').eq('id_mobil', idMobil).maybeSingle();

  if (error || !data) {
    ringkasan.innerHTML = '<p>Mobil tidak ditemukan. <a href="mobil.html">Kembali ke daftar mobil</a>.</p>';
    return;
  }

  if (data.status !== 'tersedia') {
    ringkasan.innerHTML = '<p>Maaf, mobil ini sedang disewa. <a href="mobil.html">Pilih mobil lain</a>.</p>';
    return;
  }

  mobil = data;
  ringkasan.innerHTML = `
    <div class="mini-mobil">
      ${imgMobil(mobil.gambar, mobil.mobil)}
      <div>
        <h3>${esc(mobil.merk)} ${esc(mobil.mobil)}</h3>
        <p class="muted">Tahun ${esc(mobil.tahun)}</p>
        <p class="price">${rupiah(mobil.harga_sewa)} <small>/ hari</small></p>
      </div>
    </div>`;

  dataDiri.innerHTML = `
    <div class="pinjam-judul">
      <h3>Data Peminjam</h3>
      <a class="btn btn-sm btn-outline" href="pengaturan.html?next=${encodeURIComponent(`form.html?id=${mobil.id_mobil}`)}">Ubah Data</a>
    </div>
    <table class="tabel">
      <tr><td>Nama</td><td>${esc(pelanggan.nama)}</td></tr>
      <tr><td>NIK</td><td>${esc(pelanggan.nik)}</td></tr>
      <tr><td>No. HP</td><td>${esc(pelanggan.no_hp)}</td></tr>
    </table>`;
  dataDiri.hidden = false;

  // Isi ulang tanggal kalau user kembali dari halaman konfirmasi ("Ubah Tanggal")
  const tersimpan = JSON.parse(sessionStorage.getItem('peminjaman') || 'null');
  if (tersimpan && String(tersimpan.id_mobil) === String(mobil.id_mobil)) {
    inputPinjam.value = tersimpan.tgl_pinjam;
    inputKembali.value = tersimpan.tgl_kembali;
    hitungEstimasi();
  }

  inputPinjam.min = hariIni();
  inputKembali.min = inputPinjam.value || hariIni();
  formPeminjam.hidden = false;
}

function hitungEstimasi() {
  if (!mobil || !inputPinjam.value || !inputKembali.value || inputKembali.value < inputPinjam.value) {
    estimasi.textContent = '';
    return;
  }
  const hari = hitungHari(inputPinjam.value, inputKembali.value);
  estimasi.textContent = `Estimasi: ${hari} hari × ${rupiah(mobil.harga_sewa)} = ${rupiah(hari * mobil.harga_sewa)}`;
}

inputPinjam.addEventListener('change', () => {
  inputKembali.min = inputPinjam.value || hariIni();
  hitungEstimasi();
});
inputKembali.addEventListener('change', hitungEstimasi);

formPeminjam.addEventListener('submit', (e) => {
  e.preventDefault();
  notif.hidden = true;

  const tglPinjam = inputPinjam.value;
  const tglKembali = inputKembali.value;

  if (tglPinjam < hariIni()) return tampilPesan(notif, 'Tanggal pinjam tidak boleh sebelum hari ini.');
  if (tglKembali < tglPinjam) return tampilPesan(notif, 'Tanggal kembali tidak boleh sebelum tanggal pinjam.');

  // Disimpan sementara; dikirim ke admin setelah user menekan "Kirim Pengajuan"
  sessionStorage.setItem('peminjaman', JSON.stringify({
    id_mobil: mobil.id_mobil,
    tgl_pinjam: tglPinjam,
    tgl_kembali: tglKembali,
  }));

  location.href = 'peminjaman.html';
});

init();
