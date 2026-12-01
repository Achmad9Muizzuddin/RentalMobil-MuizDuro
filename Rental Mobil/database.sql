-- =====================================================
-- DATABASE RENTAL MOBIL (Supabase / PostgreSQL)  -  VERSI LOGIN + PERSETUJUAN ADMIN
-- Cara pakai: Supabase Dashboard > SQL Editor > New query
-- > paste seluruh isi file ini > Run
--
-- File ini AMAN dijalankan ulang, dan AMAN dijalankan di database lama
-- (tabel & data yang sudah ada tidak dihapus, hanya ditambah/diubah).
-- =====================================================

create extension if not exists pgcrypto;

-- ---------- 1. TABEL ----------

-- Role akun (user / admin). Satu baris per akun login (auth.users).
create table if not exists profiles (
  id         uuid primary key references auth.users(id) on delete cascade,
  email      text,
  role       text not null default 'user' check (role in ('user', 'admin')),
  created_at timestamptz default now()
);

-- Data peminjam. id_pelanggan = id akun login (auth.uid()).
create table if not exists pelanggan (
  id_pelanggan uuid primary key default gen_random_uuid(),
  nama         text not null,
  alamat       text not null,
  nik          varchar(16) not null,
  ttl          text not null,          -- tempat, tanggal lahir (contoh: Malang, 12-05-2000)
  no_hp        varchar(20) not null,
  email        text,
  created_at   timestamptz default now()
);

create table if not exists mobil (
  id_mobil    bigint generated always as identity primary key,
  mobil       text not null,           -- nama/tipe mobil, contoh: Avanza
  merk        text not null,           -- contoh: Toyota
  tahun       int  not null,
  harga_sewa  numeric(12,2) not null check (harga_sewa >= 0),  -- per hari
  status      text not null default 'tersedia'
              check (status in ('tersedia', 'disewa')),
  gambar      text                     -- URL gambar
);

create table if not exists peminjaman (
  id_pinjaman  bigint generated always as identity primary key,
  id_pelanggan uuid   not null references pelanggan(id_pelanggan) on delete cascade,
  id_mobil     bigint not null references mobil(id_mobil),
  tgl_pinjam   date not null,
  tgl_kembali  date not null,
  total_harga  numeric(14,2),          -- dihitung otomatis oleh trigger
  status       text not null default 'menunggu',
  created_at   timestamptz default now(),
  constraint cek_tanggal check (tgl_kembali >= tgl_pinjam)
);

create table if not exists kritik_dan_saran (
  id_kritik    bigint generated always as identity primary key,
  id_pelanggan uuid references pelanggan(id_pelanggan) on delete set null, -- boleh kosong (pengunjung umum)
  isi_pesan    text not null,
  tanggal      date not null default current_date
);

create index if not exists idx_peminjaman_pelanggan on peminjaman(id_pelanggan);
create index if not exists idx_peminjaman_mobil     on peminjaman(id_mobil);
create index if not exists idx_kritik_pelanggan     on kritik_dan_saran(id_pelanggan);

-- ---------- 2. STATUS PEMINJAMAN BARU ----------
-- menunggu  : baru diajukan user, menunggu keputusan admin
-- disetujui : admin menyetujui (mobil berubah jadi 'disewa')
-- ditolak   : admin menolak
-- selesai   : mobil sudah dikembalikan
-- batal     : dibatalkan (oleh user saat masih menunggu, atau oleh admin)
--
-- Untuk database lama: status 'dipesan'/'berjalan' dianggap 'disetujui'.

alter table peminjaman drop constraint if exists peminjaman_status_check;
update peminjaman set status = 'disetujui' where status in ('dipesan', 'berjalan');
alter table peminjaman
  add constraint peminjaman_status_check
  check (status in ('menunggu', 'disetujui', 'ditolak', 'selesai', 'batal'));
alter table peminjaman alter column status set default 'menunggu';

-- ---------- 3. FUNGSI & TRIGGER ----------

-- Cek apakah yang sedang login adalah admin
create or replace function is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'admin');
$$;

-- Setiap akun baru otomatis dapat role 'user'
create or replace function handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, role)
  values (new.id, new.email, 'user')
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- Akun yang sudah ada sebelum file ini dijalankan
insert into profiles (id, email)
select id, email from auth.users
on conflict (id) do nothing;

-- Saat pengajuan dibuat: cek mobil tersedia, hitung total harga,
-- dan paksa status awal 'menunggu'. Mobil BELUM dikunci (baru dikunci saat admin setuju).
create or replace function proses_peminjaman()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_harga  numeric;
  v_status text;
  v_hari   int;
begin
  select harga_sewa, status into v_harga, v_status
  from mobil where id_mobil = new.id_mobil;

  if v_status is null then
    raise exception 'Mobil tidak ditemukan';
  end if;

  if v_status <> 'tersedia' then
    raise exception 'Mobil sedang disewa';
  end if;

  if exists (
    select 1 from peminjaman
    where id_pelanggan = new.id_pelanggan
      and id_mobil = new.id_mobil
      and status = 'menunggu'
  ) then
    raise exception 'Pengajuan untuk mobil ini masih menunggu persetujuan';
  end if;

  v_hari := greatest(new.tgl_kembali - new.tgl_pinjam, 1);
  new.total_harga := v_hari * v_harga;
  new.status := 'menunggu';
  return new;
end;
$$;

drop trigger if exists trg_proses_peminjaman on peminjaman;
create trigger trg_proses_peminjaman
before insert on peminjaman
for each row execute function proses_peminjaman();

-- Trigger lama (mobil kembali tersedia) diganti oleh fungsi ubah_status_peminjaman di bawah
drop trigger if exists trg_kembalikan_mobil on peminjaman;
drop function if exists kembalikan_mobil();

-- Satu-satunya jalan untuk mengubah status peminjaman:
--   admin : menunggu  -> disetujui | ditolak
--           disetujui -> selesai   | batal
--   user  : menunggu  -> batal (hanya pengajuan miliknya sendiri)
create or replace function ubah_status_peminjaman(p_id bigint, p_status text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_p            peminjaman%rowtype;
  v_mobil_status text;
begin
  if auth.uid() is null then
    raise exception 'Silakan login terlebih dahulu';
  end if;

  select * into v_p from peminjaman where id_pinjaman = p_id for update;
  if not found then
    raise exception 'Peminjaman tidak ditemukan';
  end if;

  if is_admin() then
    if v_p.status = 'menunggu' and p_status in ('disetujui', 'ditolak') then
      null;
    elsif v_p.status = 'disetujui' and p_status in ('selesai', 'batal') then
      null;
    else
      raise exception 'Perubahan status tidak valid';
    end if;
  else
    if v_p.id_pelanggan = auth.uid() and v_p.status = 'menunggu' and p_status = 'batal' then
      null;
    else
      raise exception 'Anda tidak berhak mengubah status ini';
    end if;
  end if;

  if p_status = 'disetujui' then
    select status into v_mobil_status from mobil where id_mobil = v_p.id_mobil for update;
    if v_mobil_status <> 'tersedia' then
      raise exception 'Mobil sedang disewa';
    end if;
    update mobil set status = 'disewa' where id_mobil = v_p.id_mobil;
  elsif p_status in ('selesai', 'batal') and v_p.status = 'disetujui' then
    update mobil set status = 'tersedia' where id_mobil = v_p.id_mobil;
  end if;

  update peminjaman set status = p_status where id_pinjaman = p_id;
end;
$$;

revoke all on function ubah_status_peminjaman(bigint, text) from public, anon;
grant execute on function ubah_status_peminjaman(bigint, text) to authenticated;

-- ---------- 4. ROW LEVEL SECURITY ----------
--  - mobil           : semua orang boleh membaca
--  - profiles        : baca milik sendiri (admin: semua). Role TIDAK bisa diubah dari website.
--  - pelanggan       : user kelola data miliknya sendiri; admin boleh membaca semua
--  - peminjaman      : user buat & lihat miliknya; admin lihat semua.
--                      Ubah status hanya lewat fungsi ubah_status_peminjaman()
--  - kritik_dan_saran: boleh ditambah & dibaca (seperti sebelumnya)

alter table profiles         enable row level security;
alter table pelanggan        enable row level security;
alter table mobil            enable row level security;
alter table peminjaman       enable row level security;
alter table kritik_dan_saran enable row level security;

drop policy if exists "mobil_baca_publik"     on mobil;
drop policy if exists "pelanggan_tambah"      on pelanggan;
drop policy if exists "peminjaman_tambah"     on peminjaman;
drop policy if exists "kritik_tambah"         on kritik_dan_saran;
drop policy if exists "kritik_baca_publik"    on kritik_dan_saran;
drop policy if exists "profiles_baca"         on profiles;
drop policy if exists "pelanggan_baca"        on pelanggan;
drop policy if exists "pelanggan_tambah_sendiri" on pelanggan;
drop policy if exists "pelanggan_ubah_sendiri"   on pelanggan;
drop policy if exists "peminjaman_baca"       on peminjaman;
drop policy if exists "peminjaman_tambah_sendiri" on peminjaman;

create policy "mobil_baca_publik" on mobil
  for select to anon, authenticated using (true);

create policy "profiles_baca" on profiles
  for select to authenticated using (id = auth.uid() or is_admin());

create policy "pelanggan_baca" on pelanggan
  for select to authenticated using (id_pelanggan = auth.uid() or is_admin());

create policy "pelanggan_tambah_sendiri" on pelanggan
  for insert to authenticated with check (id_pelanggan = auth.uid());

create policy "pelanggan_ubah_sendiri" on pelanggan
  for update to authenticated
  using (id_pelanggan = auth.uid())
  with check (id_pelanggan = auth.uid());

create policy "peminjaman_baca" on peminjaman
  for select to authenticated using (id_pelanggan = auth.uid() or is_admin());

create policy "peminjaman_tambah_sendiri" on peminjaman
  for insert to authenticated
  with check (id_pelanggan = auth.uid() and not is_admin());

create policy "kritik_tambah" on kritik_dan_saran
  for insert to anon, authenticated with check (true);

create policy "kritik_baca_publik" on kritik_dan_saran
  for select to anon, authenticated using (true);

-- Hak akses Data API (beberapa project Supabase baru tidak memberi hak ini otomatis
-- untuk tabel baru, akibatnya website gagal membaca/menulis walau policy sudah benar)
grant usage on schema public to anon, authenticated;
grant select on mobil to anon, authenticated;
grant select on profiles to authenticated;
grant select, insert, update on pelanggan to authenticated;
grant select, insert on peminjaman to authenticated;
grant select, insert on kritik_dan_saran to anon, authenticated;
grant execute on function is_admin() to anon, authenticated;

-- ---------- 5. AKUN DEMO ----------
--   Admin : admin@demo.com / admin123
--   User  : user@demo.com  / user123
-- Dibuat langsung di Supabase Auth (sudah terkonfirmasi, bisa langsung login).
-- Hapus bagian ini sebelum website dipakai sungguhan!

do $$
declare
  akun record;
  v_id uuid;
begin
  for akun in
    select * from (values
      ('admin@demo.com', 'admin123', 'admin'),
      ('user@demo.com',  'user123',  'user')
    ) as t(email, password, role)
  loop
    begin
    select id into v_id from auth.users where email = akun.email;

    if v_id is null then
      v_id := gen_random_uuid();

      insert into auth.users (
        instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
        raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
        confirmation_token, recovery_token, email_change_token_new, email_change
      ) values (
        '00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated',
        akun.email, crypt(akun.password, gen_salt('bf')), now(),
        '{"provider":"email","providers":["email"]}', '{}', now(), now(),
        '', '', '', ''
      );

      insert into auth.identities (
        id, user_id, provider_id, identity_data, provider,
        last_sign_in_at, created_at, updated_at
      ) values (
        gen_random_uuid(), v_id, v_id::text,
        jsonb_build_object('sub', v_id::text, 'email', akun.email, 'email_verified', true),
        'email', now(), now(), now()
      );
    end if;

    insert into profiles (id, email, role)
    values (v_id, akun.email, akun.role)
    on conflict (id) do update set role = excluded.role;
    exception when others then
      -- Kalau gagal, bagian database lain TETAP tersimpan.
      -- Solusi: buat akunnya manual di Authentication > Users (centang Auto Confirm User),
      -- lalu jalankan file ini sekali lagi agar role-nya terpasang.
      raise notice 'Akun demo % gagal dibuat: %', akun.email, sqlerrm;
    end;
  end loop;
end $$;

-- ---------- 6. DATA CONTOH MOBIL ----------
-- Hanya diisi kalau tabel mobil masih kosong.
-- Ganti URL gambar dengan gambar milikmu sendiri
-- (bisa upload ke Supabase Storage lalu salin URL publiknya).

insert into mobil (mobil, merk, tahun, harga_sewa, status, gambar)
select * from (values
  ('Avanza',   'Toyota',     2021, 350000, 'tersedia', '../../gambar/avanza 1.jpg'),
  ('Xenia',    'Daihatsu',   2020, 320000, 'tersedia', '../../gambar/xenia 1.jpg'),
  ('Brio',     'Honda',      2022, 300000, 'tersedia', '../../gambar/brio 1.jpg'),
  ('Innova',   'Toyota',     2021, 500000, 'tersedia', '../../gambar/innova 1.jpg'),
  ('Ertiga',   'Suzuki',     2022, 380000, 'tersedia', '../../gambar/ertiga 2.jpg'),
  ('Pajero',   'Mitsubishi', 2020, 800000, 'tersedia', '../../gambar/pajero 1.jpg')
) as v(mobil, merk, tahun, harga_sewa, status, gambar)
where not exists (select 1 from mobil);

notify pgrst, 'reload schema';
