# Panduan Setup & Deploy Piket Zero (Rp0 / Gratis)

Panduan singkat langkah demi langkah untuk menjalankan **Piket Zero** online menggunakan layanan gratis: **GitHub**, **Supabase**, **Vercel**, dan **Google AI Studio (Gemini)**.

---

## 1. Buat Akun Gratis (bisa login pakai Google)
1. **GitHub** — [github.com](https://github.com)
2. **Supabase** — [supabase.com](https://supabase.com) (paket *Free*)
3. **Vercel** — [vercel.com](https://vercel.com) (paket *Hobby*)
4. **Google AI Studio** — [aistudio.google.com](https://aistudio.google.com) → menu **Get API key** → buat 1 API key (gratis, untuk OCR foto jadwal)

---

## 2. Siapkan Database Supabase
1. Di Supabase, klik **New project** → beri nama `piket-zero`, pilih region **Singapore (ap-southeast-1)**, simpan database password Anda.
2. Buka menu **SQL Editor** → jalankan isi file secara berurutan:
   - Pertama: [`supabase/migrations/0001_schema.sql`](supabase/migrations/0001_schema.sql)
   - Kedua: [`supabase/migrations/0002_security.sql`](supabase/migrations/0002_security.sql)
3. Buka **Project Settings → API**, catat 3 nilai ini:
   - `Project URL` → `NEXT_PUBLIC_SUPABASE_URL`
   - `anon public key` → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `service_role secret key` → `SUPABASE_SERVICE_ROLE_KEY` *(rahasia, jangan dibagikan!)*

---

## 3. Buat Akun Super Admin Pertama
1. Di Supabase, buka **Authentication → Users → Add user → Create new user**.
2. Isi:
   - Email: `superadmin@super.piketzero.local` *(format wajib agar login tanpa kode organisasi)*
   - Password: password Anda (min. 6 karakter)
   - Centang **Auto Confirm User** → **Create user**.
3. Salin **UUID** user tersebut, lalu jalankan di **SQL Editor**:
   ```sql
   insert into public.profiles (id, org_id, username, full_name, role, active)
   values ('PASTE_UUID_DI_SINI', null, 'superadmin', 'Super Admin', 'super_admin', true);
   ```

---

## 4. Upload Kode ke GitHub & Deploy ke Vercel
1. Buat repository baru di GitHub (misal `piket-zero`, boleh *Private*).
2. Upload seluruh isi folder `piket-zero` ke repo tersebut (via GitHub Desktop atau Git CLI).
3. Di Vercel, klik **Add New → Project** → pilih repo `piket-zero`.
4. Di bagian **Environment Variables**, tambahkan 4 variabel:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `GEMINI_API_KEY`
5. Klik **Deploy**. Setelah selesai, web Anda aktif di `https://piket-zero.vercel.app` (atau subdomain yang diberikan Vercel).

---

## 5. Pasang Pengingat Otomatis (Supaya Supabase Tidak Pause)
Supabase Free akan di-*pause* jika tidak ada aktivitas selama 7 hari. File `.github/workflows/keep-alive.yml` sudah disiapkan untuk ping otomatis setiap 3 hari.
1. Di repo GitHub Anda, buka **Settings → Secrets and variables → Actions → Variables**.
2. Buat Variable baru:
   - Name: `APP_URL`
   - Value: `https://nama-project-anda.vercel.app` (tanpa garis miring di akhir).

---

## 6. Cara Mulai Pakai
1. Buka URL Vercel → login sebagai **Super Admin** (kosongkan *Kode Organisasi*, username `superadmin`).
2. Buat organisasi pertama Anda (misal kode: `smkn6`, nama: `SMKN 6 Kota Tangerang Selatan`) beserta akun Admin-nya.
3. Keluar, lalu login pakai kode `smkn6` + akun Admin.
4. Buka menu **Anggota**:
   - Pilih tab **1. Daftar Siswa / Anggota** → unggah `DAFTAR_HADIR_JUM'AT_RELIGI.xlsx` (otomatis membuat 18 kelas & 635 siswa).
   - Pilih tab **2. Daftar Petugas (Resimen)** → unggah `Angkatan_Resimen_4,_5_&_6.xlsx` (otomatis mencocokkan 148 petugas, konfirmasi nama yang ragu).
5. Buka **Pengguna** → buat akun Sekretaris & Petugas.
6. Buka **Jadwal** → klik **Acak Jadwal** atau **Import dari Foto (AI)** → klik **Simpan Semua Jadwal**.
7. Untuk pasang di HP (PWA): buka di Chrome/Safari → pilih **Tambahkan ke Layar Utama**.
