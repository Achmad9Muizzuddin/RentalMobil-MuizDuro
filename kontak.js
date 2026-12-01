const formKritik = document.getElementById('form-kritik');
const notif = document.getElementById('notif');

formKritik.addEventListener('submit', async (e) => {
  e.preventDefault();
  notif.hidden = true;

  const pesan = formKritik.isi_pesan.value.trim();
  if (pesan.length < 5) return tampilPesan(notif, 'Pesan terlalu pendek.');

  const tombol = formKritik.querySelector('button[type="submit"]');
  tombol.disabled = true;
  tombol.textContent = 'Mengirim...';

  const { error } = await db.from('kritik_dan_saran').insert({ isi_pesan: pesan });

  tombol.disabled = false;
  tombol.textContent = 'Kirim';

  if (error) {
    console.error(error);
    return tampilPesan(notif, 'Gagal mengirim pesan. Silakan coba lagi.');
  }

  formKritik.reset();
  tampilPesan(notif, 'Terima kasih! Kritik dan saran kamu sudah terkirim.', 'sukses');
});
