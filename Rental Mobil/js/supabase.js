// Membuat koneksi ke Supabase memakai pengaturan di config.js
// (library supabase-js dimuat lewat CDN di setiap file HTML)

// Buang "/rest/v1" atau garis miring di akhir URL kalau tidak sengaja ikut tersalin
const urlBersih = String(SUPABASE_URL).trim().replace(/\/rest\/v1\/?$/, '').replace(/\/+$/, '');
const belumDiisi = urlBersih.includes('YOUR-PROJECT-ID') || String(SUPABASE_KEY).includes('YOUR-');

if (!window.supabase) {
  console.error('Library Supabase gagal dimuat. Pastikan komputer terhubung ke internet.');
}

const db = window.supabase.createClient(urlBersih, String(SUPABASE_KEY).trim());

if (belumDiisi) {
  console.error('Supabase belum dikonfigurasi. Isi SUPABASE_URL dan SUPABASE_KEY di js/config.js.');
  const banner = document.createElement('div');
  banner.className = 'notif error';
  banner.style.cssText = 'margin:0;border-radius:0;text-align:center';
  banner.textContent = 'Supabase belum dikonfigurasi. Isi SUPABASE_URL dan SUPABASE_KEY di file js/config.js.';
  document.body.prepend(banner);
}
