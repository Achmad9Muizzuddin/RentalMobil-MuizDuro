async function muatDaftarMobil() {
  const el = document.getElementById('daftar-mobil');

  const { data, error } = await db
    .from('mobil')
    .select('*')
    .order('merk')
    .order('mobil');

  if (error) {
    el.innerHTML = '<p class="muted">Gagal memuat data mobil. Periksa pengaturan di js/config.js.</p>';
    console.error(error);
    return;
  }

  if (!data.length) {
    el.innerHTML = '<p class="muted">Belum ada data mobil.</p>';
    return;
  }

  el.innerHTML = data.map(kartuMobil).join('');
}

muatDaftarMobil();
