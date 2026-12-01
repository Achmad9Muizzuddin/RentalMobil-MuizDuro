async function muatMobilPopuler() {
  const el = document.getElementById('mobil-populer');

  const { data, error } = await db
    .from('mobil')
    .select('*')
    .eq('status', 'tersedia')
    .order('id_mobil')
    .limit(3);

  if (error) {
    el.innerHTML = '<p class="muted">Gagal memuat data mobil. Periksa pengaturan di js/config.js.</p>';
    console.error(error);
    return;
  }

  if (!data.length) {
    el.innerHTML = '<p class="muted">Belum ada mobil yang tersedia.</p>';
    return;
  }

  el.innerHTML = data.map(kartuMobil).join('');
}

muatMobilPopuler();
