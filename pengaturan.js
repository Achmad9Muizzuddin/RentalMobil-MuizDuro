const form = document.getElementById('form-data');
const notif = document.getElementById('notif');
const next = tujuanAman(new URLSearchParams(location.search).get('next'));
let user = null;

async function init() {
  user = await wajibLogin();
  if (!user) return;

  if ((await ambilRole(user)) === 'admin') {
    location.href = 'admin.html';
    return;
  }

  document.getElementById('email').value = user.email;

  if (next) {
    tampilPesan(notif, 'Lengkapi data dirimu dulu agar bisa mengajukan peminjaman.', 'sukses');
  }

  const p = await ambilPelanggan(user.id);
  if (p) {
    ['nama', 'nik', 'alamat', 'ttl', 'no_hp'].forEach((k) => {
      form.elements[k].value = p[k] || '';
    });
  }
  form.hidden = false;
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  notif.hidden = true;

  const f = Object.fromEntries(new FormData(form).entries());
  const nik = f.nik.trim();
  const hp = f.no_hp.trim();

  if (!/^\d{16}$/.test(nik)) return tampilPesan(notif, 'NIK harus 16 digit angka.');
  if (!/^[0-9+\-\s]{8,20}$/.test(hp)) return tampilPesan(notif, 'Nomor HP tidak valid.');

  const tombol = form.querySelector('button[type="submit"]');
  tombol.disabled = true;
  tombol.textContent = 'Menyimpan...';

  const { error } = await db.from('pelanggan').upsert({
    id_pelanggan: user.id,
    nama: f.nama.trim(),
    alamat: f.alamat.trim(),
    nik,
    ttl: f.ttl.trim(),
    no_hp: hp,
    email: user.email,
  }, { onConflict: 'id_pelanggan' });

  tombol.disabled = false;
  tombol.textContent = 'Simpan Data';

  if (error) {
    console.error(error);
    return tampilPesan(notif, `Gagal menyimpan data: ${error.message}`);
  }

  tampilPesan(notif, 'Data berhasil disimpan.', 'sukses');
  window.scrollTo({ top: 0, behavior: 'smooth' });
  if (next) setTimeout(() => { location.href = next; }, 800);
});

init();
