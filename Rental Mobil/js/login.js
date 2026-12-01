const notif = document.getElementById('notif');
const formMasuk = document.getElementById('form-masuk');
const formDaftar = document.getElementById('form-daftar');
const next = tujuanAman(new URLSearchParams(location.search).get('next'));

const AKUN_DEMO = {
  user: { email: 'user@demo.com', password: 'user123' },
  admin: { email: 'admin@demo.com', password: 'admin123' },
};

// ---------- Tab Masuk / Daftar ----------
document.querySelectorAll('.tab').forEach((tab) => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t === tab));
    formMasuk.hidden = tab.dataset.tab !== 'masuk';
    formDaftar.hidden = tab.dataset.tab !== 'daftar';
    notif.hidden = true;
  });
});

// ---------- Akun demo ----------
document.querySelectorAll('[data-demo]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const akun = AKUN_DEMO[btn.dataset.demo];
    document.querySelector('.tab[data-tab="masuk"]').click();
    document.getElementById('masuk-email').value = akun.email;
    document.getElementById('masuk-password').value = akun.password;
    document.getElementById('masuk-password').focus();
  });
});

function terjemahError(pesan) {
  const p = String(pesan);
  if (p.includes('Invalid login credentials')) return 'Email atau password salah.';
  if (p.includes('Email not confirmed')) return 'Email belum dikonfirmasi. Cek kotak masuk emailmu.';
  if (p.includes('already registered')) return 'Email sudah terdaftar. Silakan masuk.';
  if (p.includes('at least 6')) return 'Password minimal 6 karakter.';
  if (p.includes('rate limit')) return 'Terlalu banyak percobaan. Coba lagi beberapa saat lagi.';
  return 'Terjadi kesalahan. Silakan coba lagi.';
}

// Setelah login: admin ke dashboard, user ke tujuan (wajib isi data diri dulu)
async function setelahLogin(user) {
  const role = await ambilRole(user);
  if (role === 'admin') {
    location.href = 'admin.html';
    return;
  }
  const tujuan = next || 'mobil.html';
  const pelanggan = await ambilPelanggan(user.id);
  location.href = dataLengkap(pelanggan)
    ? tujuan
    : `pengaturan.html?next=${encodeURIComponent(tujuan)}`;
}

// ---------- Masuk ----------
formMasuk.addEventListener('submit', async (e) => {
  e.preventDefault();
  notif.hidden = true;
  const tombol = formMasuk.querySelector('button[type="submit"]');
  tombol.disabled = true;
  tombol.textContent = 'Memproses...';

  const { data, error } = await db.auth.signInWithPassword({
    email: document.getElementById('masuk-email').value.trim(),
    password: document.getElementById('masuk-password').value,
  });

  if (error) {
    console.error(error);
    tampilPesan(notif, terjemahError(error.message));
    tombol.disabled = false;
    tombol.textContent = 'Masuk';
    return;
  }
  await setelahLogin(data.user);
});

// ---------- Daftar ----------
formDaftar.addEventListener('submit', async (e) => {
  e.preventDefault();
  notif.hidden = true;

  const email = document.getElementById('daftar-email').value.trim();
  const password = document.getElementById('daftar-password').value;
  if (password.length < 6) return tampilPesan(notif, 'Password minimal 6 karakter.');
  if (password !== document.getElementById('daftar-password2').value) {
    return tampilPesan(notif, 'Ulangi password tidak sama.');
  }

  const tombol = formDaftar.querySelector('button[type="submit"]');
  tombol.disabled = true;
  tombol.textContent = 'Memproses...';

  const { data, error } = await db.auth.signUp({ email, password });

  tombol.disabled = false;
  tombol.textContent = 'Buat Akun';

  if (error) {
    console.error(error);
    return tampilPesan(notif, terjemahError(error.message));
  }

  if (data.session) {
    await setelahLogin(data.user);
  } else {
    // Pengaturan Supabase mewajibkan konfirmasi email
    formDaftar.reset();
    tampilPesan(notif, 'Akun dibuat. Cek emailmu untuk konfirmasi, lalu masuk.', 'sukses');
  }
});

// Sudah login? langsung arahkan.
(async () => {
  const user = await ambilUser();
  if (user) await setelahLogin(user);
})();
