# Money Tracker & Reimbursement App

Aplikasi **desktop Windows** dan **web lokal** untuk pencatatan keuangan pribadi, buku tabungan multi-rekening, perencanaan anggaran bulanan, dan manajemen reimbursement kantor lengkap dengan bukti struk serta export laporan Excel/PDF.

Seluruh data tersimpan **100% lokal di komputer masing-masing pengguna** menggunakan SQLite (tanpa server eksternal, tanpa akun cloud, dan tetap berjalan offline).

![Dashboard Money Tracker](assets/screenshots/dashboard.png)

> *Seluruh angka pada tangkapan layar di dokumen ini merupakan data demo.*

---

## Untuk Pengguna (Aplikasi Desktop Windows)

### 1. Cara Download & Install

Pilih salah satu cara berikut:

#### Opsi A — Unduh Langsung (Rekomendasi)
1. Buka halaman rilis terbaru: **[Releases Latest](https://github.com/4theenth/money-tracker-reimbursment/releases/latest)**
2. Unduh file **`Money-Tracker-Setup-<versi>.exe`**
3. Jalankan installer dan ikuti panduan pemasangan hingga selesai.

#### Opsi B — Command 1 Baris di PowerShell
Buka **PowerShell** lalu jalankan:

```powershell
irm https://raw.githubusercontent.com/4theenth/money-tracker-reimbursment/main/scripts/install.ps1 | iex
```

Skrip ini otomatis mengunduh rilis terbaru dari GitHub Releases, memverifikasi checksum `SHA256SUMS.txt`, lalu menjalankan installer.

#### Opsi C — GitHub CLI (`gh`)
```powershell
gh release download --repo 4theenth/money-tracker-reimbursment --pattern "Money-Tracker-Setup-*.exe"
```

> **Catatan Windows SmartScreen:**  
> Karena installer ini belum ditandatangani dengan sertifikat *code signing* berbayar, Windows dapat menampilkan peringatan *"Windows protected your PC"* pada instalasi pertama. Klik **More info → Run anyway** untuk melanjutkan. Anda juga dapat memverifikasi integritas file terhadap `SHA256SUMS.txt` di halaman GitHub Releases.

### 2. Pembaruan (Update) Tanpa Kehilangan Data

- Aplikasi otomatis mengecek rilis baru dari GitHub saat online (atau cek manual melalui menu **Pengaturan → Bantuan & Pembaruan → Cek Pembaruan** di sidebar kiri).
- Database lokal dan foto struk disimpan terpisah di **`%APPDATA%\Money Tracker`**, bukan di folder instalasi program.
- Saat memasang installer versi lebih baru di atas versi lama:
  - Program tergantikan secara otomatis;
  - Data transaksi, kategori, anggaran, profil perusahaan, dan foto struk **tetap aman tidak terhapus**;
  - Struktur database diperbarui otomatis oleh sistem migrasi bawaan (disertai cadangan otomatis pra-migrasi di `%APPDATA%\Money Tracker\backups\`).

### 3. Cadangkan, Pulihkan, & Impor Data dari Versi Web

- **Cadangkan Data:** Buka menu **Pengaturan → Data & Cadangan → Cadangkan Data (.zip)** di sidebar kiri untuk menyimpan file `.zip` berisi snapshot konsisten database SQLite (`VACUUM INTO`) dan seluruh foto struk/logo.
- **Cadangan Otomatis Harian:** Aplikasi otomatis membuat maksimal 1 cadangan harian di `%APPDATA%\Money Tracker\backups\` (menyimpan 7 cadangan harian terakhir).
- **Pulihkan Data:** Buka menu **Pengaturan → Data & Cadangan → Pulihkan Data / Impor Web** lalu pilih file `.zip` cadangan. Sebelum menimpa, aplikasi otomatis membuat cadangan pengaman (`pre-restore-*.zip`) dari data saat ini.
- **Impor dari Versi Web Lama:** Buat satu file `.zip` yang berisi `prisma/dev.db` dan folder `public/uploads/` dari proyek web lama, lalu impor melalui **Pengaturan → Data & Cadangan → Pulihkan Data / Impor Web**.

---

## Fitur Utama

- **Dashboard & Arus Kas:** Total kekayaan, saldo tunai vs tabungan per rekening, grafik arus kas 6 bulan terakhir, ringkasan klaim tertunda, dan progres anggaran bulan berjalan.
- **Manajemen Transaksi:** Pemasukan, pengeluaran, transfer tabungan, sumber dana multi-rekening, *Quick Add*, pencarian & filter rentang tanggal.
- **Buku Tabungan, Saldo Awal, & Multi-Rekening:** Atur saldo awal per rekening beserta tanggal mulai opsional (tanpa memengaruhi grafik arus kas maupun anggaran), breakdown saldo per rekening (Tunai/Dompet, Bank BCA, Bank BRI, atau rekening custom), mutasi berjalan, cetak tema terang, serta export Excel & PDF.
- **Perencanaan Anggaran Bulanan:** Target pendapatan & alokasi per kategori, indikator status (`OK` / `ALERT` / `OVER`), salin target dari bulan sebelumnya.
- **Reimbursement Kantor:** Keterkaitan otomatis dengan transaksi pengeluaran dan pemasukan penggantian saat ditandai dibayar, upload foto struk (otomatis dioptimasi JPEG), profil banyak perusahaan + logo (PNG), serta export laporan Excel & PDF dengan gambar struk inline.
- **Kategori & Emoji Manager:** Kategori custom dengan proteksi kategori sistem inti (`Tabungan`, `Penarikan Tabungan`, `Reimbursement Kantor`, `Reimbursement Diterima`) dan kustomisasi daftar emoji tersimpan di database.
- **Pengaturan Desktop & Panduan Per Fitur (`ⓘ`):** Cadangan/pemulihan `.zip`, kontrol zoom, cek pembaruan GitHub Releases, serta pop-up panduan berpanah saat pertama kali membuka tiap fitur yang dapat diputar ulang kapan saja melalui ikon **`ⓘ`**.
- **Tema Terang / Gelap / Ikuti Sistem:** Mendukung mode cetak terang otomatis.

### Cuplikan Tampilan Aplikasi

#### Manajemen Transaksi
Catat pemasukan, pengeluaran, maupun transfer antar rekening lengkap dengan filter tipe, kategori, dan pencarian cepat.

![Halaman Transaksi Money Tracker](assets/screenshots/transaksi.png)

#### Tracking Tabungan Multi-Rekening
Pantau akumulasi saldo dan jumlah transaksi di tiap lokasi penyimpanan (seperti Bank BCA, Bank BRI, Dana Darurat, atau rekening custom) serta akses langsung ke Buku Tabungan.

![Halaman Tabungan Money Tracker](assets/screenshots/tabungan.png)

#### Perencanaan Anggaran Bulanan (Budget Planning)
Tetapkan target pendapatan dan batas belanja per kategori dengan indikator serapan otomatis (`OK` / `ALERT` / `OVER`) serta salin target dari bulan sebelumnya.

![Halaman Perencanaan Anggaran Money Tracker](assets/screenshots/budget.png)

#### Reimbursement Kantor
Kelola pengeluaran operasional kantor yang perlu diganti, pantau status *Menunggu Dibayar* vs *Sudah Dibayar*, breakdown per kategori, profil perusahaan, hingga export laporan Excel & PDF beserta foto struk.

![Halaman Reimbursement Kantor Money Tracker](assets/screenshots/reimbursement.png)

#### Pengaturan Desktop (Data, Cadangan, Tampilan, & Pembaruan)
Seluruh kontrol desktop — cadangkan `.zip`, pulihkan atau impor data web lama, lokasi folder lokal, tema, skala zoom, dan cek pembaruan — terpusat di menu **Pengaturan** pada sidebar kiri.

![Halaman Pengaturan Desktop Money Tracker](assets/screenshots/pengaturan.png)

#### Panduan Awal Per Fitur & Pengingat `ⓘ`
Setiap fitur dilengkapi pop-up panduan ringkas berpanah ke tombol terkait saat pertama kali dibuka, dan dapat ditampilkan ulang kapan saja lewat tombol **`ⓘ`**.

![Pop-up Panduan Fitur Berpanah Money Tracker](assets/screenshots/panduan-fitur.png)

---

## Untuk Developer (Mode Web & Build Desktop)

### Tech Stack
- **Framework:** Next.js 16 (App Router, `output: "standalone"`), React 19, TypeScript 5
- **Database:** SQLite via Prisma 5.22 (`lib/db-migrate.ts` untuk auto-migrasi startup)
- **Desktop:** Electron 39 + `electron-builder` (NSIS Windows)
- **Styling & UI:** Tailwind CSS v4, Radix UI, Lucide Icons, Recharts
- **Export & Media:** ExcelJS, PDFKit, Sharp
- **Testing:** Vitest

### Prasyarat
- **Node.js:** 20.x atau lebih tinggi
- **npm** dan **Git**

### Setup & Menjalankan Mode Web Lokal

```bash
git clone https://github.com/4theenth/money-tracker-reimbursment.git
cd money-tracker-reimbursment
npm install
npx prisma generate
npm run dev
```

Buka **http://localhost:3000**. Saat server pertama kali dijalankan, `lib/db-migrate.ts` otomatis menerapkan migrasi di `prisma/migrations/` dan mengisi kategori bawaan jika database kosong. Untuk mematikan auto-migrasi saat pengembangan lokal, atur `APP_AUTO_MIGRATE=0`.

### Alur Perubahan Skema Database (Wajib Migrasi SQL)

Setiap ada perubahan pada `prisma/schema.prisma`, **jangan gunakan `prisma db push`** agar seluruh pengguna desktop mendapatkan pembaruan skema yang aman saat update:

```bash
npx prisma migrate dev --create-only --name nama_perubahan
```

Periksa `prisma/migrations/<timestamp>_nama_perubahan/migration.sql` yang dihasilkan (pastikan tidak menghapus tabel internal `_app_migrations`), jalankan `npx prisma generate`, lalu jalankan ulang server aplikasi agar migrasi diterapkan otomatis.

### Pengujian, Lint, & Build

```bash
# Unit test (Vitest)
npm test

# Lint & Typecheck
npm run lint
npx tsc --noEmit

# Build produksi web (hemat memori dengan 1 worker)
$env:CIRCLE_NODE_TOTAL='2'; npm run build
```

### Build Aplikasi Desktop Windows Lokal

```powershell
# Menjalankan Electron secara lokal terhadap build standalone
$env:CIRCLE_NODE_TOTAL='2'; npm run build
npm run prepare-standalone
npm run desktop:dev

# Membangun installer Windows NSIS (.exe) ke folder release/
$env:CIRCLE_NODE_TOTAL='2'; npm run desktop:build
```

### Cara Merilis Versi Baru ke GitHub Releases

1. Naikkan nomor versi di `package.json` (misalnya `0.1.0` → `1.0.0`) lalu merge ke `main`.
2. Buat dan push tag versi:
   ```bash
   git checkout main && git pull
   git tag v1.0.0
   git push origin v1.0.0
   ```
3. Workflow `.github/workflows/release.yml` akan otomatis menjalankan pengujian, mem-build `Money-Tracker-Setup-1.0.0.exe`, membuat `SHA256SUMS.txt`, dan menerbitkannya ke **GitHub Releases**.

---

## Struktur Proyek

```
money-tracker-web/
├── app/                      # Next.js App Router (halaman & API routes)
├── assets/screenshots/       # Tangkapan layar aplikasi untuk dokumentasi README
├── components/               # Komponen React & UI reusable
├── contexts/                 # React Context (notifikasi & konfirmasi)
├── desktop/                  # Pembungkus desktop Electron (main, server, backup, zip, updater)
├── lib/                      # Logika domain (accounts, passbook, budget, reimbursements, db-migrate, paths)
├── prisma/                   # Skema Prisma & riwayat migrasi SQL
├── scripts/                  # prepare-standalone.mjs, electron-after-pack.cjs, install.ps1
├── tests/                    # Unit & integration tests (Vitest)
├── proxy.ts                  # Pengamanan token sesi lokal khusus mode desktop
├── electron-builder.yml      # Konfigurasi paket NSIS Windows
└── .github/workflows/        # ci.yml (PR check) & release.yml (build & rilis Windows)
```

---

## License

Private / Personal Project — I Gede Dhananjaya
