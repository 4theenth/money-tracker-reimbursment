export type FeatureGuideId =
  | 'dashboard'
  | 'transaksi'
  | 'kategori'
  | 'tabungan'
  | 'buku-tabungan'
  | 'budget'
  | 'reimbursement'
  | 'pengaturan'
  | 'pengaturan-saldo-awal'
  | 'pengaturan-data'
  | 'pengaturan-tampilan'
  | 'pengaturan-bantuan'

export type GuidePlacement = 'top' | 'bottom' | 'left' | 'right'

export interface FeatureGuideStep {
  target: string
  title: string
  description: string
  placement?: GuidePlacement
}

export const FEATURE_GUIDES: Record<FeatureGuideId, FeatureGuideStep[]> = {
  dashboard: [
    {
      target: 'dashboard-wealth',
      title: 'Ringkasan Kekayaan',
      description:
        'Kartu ini menggabungkan saldo tunai di dompet dengan seluruh rekening tabungan Anda secara otomatis.',
      placement: 'bottom',
    },
    {
      target: 'dashboard-opening-btn',
      title: 'Atur Saldo Awal Rekening',
      description:
        'Baru mulai mencatat? Masukkan saldo awal dompet dan rekening bank Anda di sini agar total kekayaan langsung akurat tanpa mengubah grafik arus kas.',
      placement: 'bottom',
    },
    {
      target: 'dashboard-quick-add',
      title: 'Catat Transaksi Cepat',
      description:
        'Klik tombol ini kapan saja untuk mencatat pemasukan, pengeluaran, tabungan, atau klaim reimbursement baru.',
      placement: 'top',
    },
  ],
  transaksi: [
    {
      target: 'transaksi-add-btn',
      title: 'Tambah Transaksi Baru',
      description:
        'Catat pemasukan, pengeluaran, setoran tabungan, atau pengeluaran kantor dan pilih rekening sumber dananya di sini.',
      placement: 'bottom',
    },
    {
      target: 'transaksi-filters',
      title: 'Filter & Pencarian',
      description:
        'Saring riwayat transaksi berdasarkan tipe, kategori, atau kata kunci keterangan untuk mencari catatan dengan cepat.',
      placement: 'bottom',
    },
  ],
  kategori: [
    {
      target: 'kategori-add-btn',
      title: 'Buat Kategori Custom',
      description:
        'Tambahkan kategori pemasukan atau pengeluaran sesuai kebutuhan Anda. Kategori bertanda "Sistem" dikunci agar kalkulasi saldo tetap akurat.',
      placement: 'bottom',
    },
    {
      target: 'kategori-emoji-btn',
      title: 'Kelola Daftar Emoji',
      description:
        'Buka Emoji Manager untuk menambah atau mereset koleksi ikon emoji yang tersedia saat membuat kategori.',
      placement: 'bottom',
    },
  ],
  tabungan: [
    {
      target: 'tabungan-opening-btn',
      title: 'Atur Saldo Awal',
      description:
        'Tetapkan saldo awal dompet dan tiap rekening bank beserta tanggal mulainya. Saldo awal tidak memengaruhi grafik arus kas maupun anggaran bulanan.',
      placement: 'bottom',
    },
    {
      target: 'tabungan-add-btn',
      title: 'Setor & Tarik Tabungan',
      description:
        'Untuk menambah atau menarik tabungan, catat transaksi dengan kategori "Tabungan" atau "Penarikan Tabungan" lalu pilih rekening tujuannya.',
      placement: 'bottom',
    },
    {
      target: 'tabungan-breakdown',
      title: 'Saldo per Rekening',
      description:
        'Bagian ini memantau saldo berjalan di setiap rekening bank atau lokasi penyimpanan non-tunai secara terpisah.',
      placement: 'top',
    },
  ],
  'buku-tabungan': [
    {
      target: 'passbook-filters',
      title: 'Pilih Rekening & Periode',
      description:
        'Tampilkan mutasi gabungan semua akun, khusus rekening bank, atau satu rekening tertentu pada bulan dan tahun pilihan Anda.',
      placement: 'bottom',
    },
    {
      target: 'passbook-export-actions',
      title: 'Export & Cetak Mutasi',
      description:
        'Unduh mutasi buku tabungan ke Excel atau PDF, atau cetak langsung (otomatis memakai tampilan terang agar hemat tinta).',
      placement: 'bottom',
    },
  ],
  budget: [
    {
      target: 'budget-set-target-btn',
      title: 'Atur Target Anggaran',
      description:
        'Tetapkan target pemasukan dan batas belanja bulanan per kategori. Realisasi akan dibandingkan otomatis dengan transaksi Anda.',
      placement: 'bottom',
    },
    {
      target: 'budget-copy-prev-btn',
      title: 'Salin Target Bulan Lalu',
      description:
        'Hemat waktu di awal bulan dengan menyalin seluruh alokasi target anggaran dari periode bulan sebelumnya dalam 1 klik.',
      placement: 'bottom',
    },
  ],
  reimbursement: [
    {
      target: 'reimb-add-btn',
      title: 'Catat Pengeluaran Kantor',
      description:
        'Tambahkan klaim reimbursement beserta sumber dana dan foto nota. Saat ditandai sudah dibayar, pemasukan penggantian otomatis dicatat ke transaksi.',
      placement: 'bottom',
    },
    {
      target: 'reimb-company-btn',
      title: 'Profil & Logo Perusahaan',
      description:
        'Atur nama dan logo perusahaan di sini agar kop laporan export PDF dan Excel tampil rapi dan profesional.',
      placement: 'bottom',
    },
    {
      target: 'reimb-export-btn',
      title: 'Export Laporan Klaim',
      description:
        'Buat laporan reimbursement format Excel atau PDF lengkap dengan ringkasan per kategori, foto nota inline, dan kolom tanda tangan.',
      placement: 'bottom',
    },
  ],
  pengaturan: [
    {
      target: 'settings-backup-btn',
      title: 'Cadangkan & Pulihkan Data',
      description:
        'Seluruh data tersimpan lokal di laptop ini. Gunakan tombol Cadangkan Data (.zip) untuk backup rutin atau Pulihkan untuk pindah perangkat / impor data web lama.',
      placement: 'bottom',
    },
    {
      target: 'settings-zoom-controls',
      title: 'Atur Skala & Tema Tampilan',
      description:
        'Sesuaikan ukuran tampilan (zoom) dan tema terang/gelap agar nyaman dibaca di ukuran layar laptop atau monitor Anda.',
      placement: 'bottom',
    },
    {
      target: 'settings-update-btn',
      title: 'Cek Pembaruan Aplikasi',
      description:
        'Periksa versi terbaru Money Tracker dari GitHub Releases. Data keuangan Anda tetap aman saat memperbarui aplikasi.',
      placement: 'top',
    },
  ],
  'pengaturan-saldo-awal': [
    {
      target: 'opening-balance-save-btn',
      title: 'Saldo Awal per Rekening',
      description:
        'Masukkan nominal saldo awal untuk Tunai / Dompet dan tiap rekening bank (plus tanggal mulai opsional). Saldo ini otomatis menjadi titik awal di Dashboard, Tabungan, dan Buku Tabungan tanpa mencemari grafik Arus Kas atau Anggaran.',
      placement: 'top',
    },
  ],
  'pengaturan-data': [
    {
      target: 'settings-backup-btn',
      title: 'Cadangkan Data (.zip)',
      description:
        'Membuat salinan utuh database SQLite (VACUUM INTO) beserta seluruh foto struk dan logo ke satu file .zip yang aman disimpan ke flashdisk atau cloud.',
      placement: 'bottom',
    },
    {
      target: 'settings-restore-btn',
      title: 'Pulihkan Data / Impor Web',
      description:
        'Memulihkan file .zip cadangan desktop atau mengimpor arsip versi web lama (prisma/dev.db + public/uploads). Cadangan pengaman otomatis dibuat sebelum menimpa data.',
      placement: 'bottom',
    },
  ],
  'pengaturan-tampilan': [
    {
      target: 'settings-zoom-controls',
      title: 'Skala Tampilan (Zoom)',
      description:
        'Perbesar atau perkecil seluruh antarmuka (shortcut: Ctrl++, Ctrl+-, Ctrl+0) dan muat ulang jendela (Ctrl+R) bila diperlukan.',
      placement: 'bottom',
    },
    {
      target: 'settings-reset-guides-btn',
      title: 'Reset Panduan Fitur',
      description:
        'Aktifkan kembali tutorial singkat otomatis di setiap halaman fitur jika Anda ingin melihat ulang panduan awal.',
      placement: 'top',
    },
  ],
  'pengaturan-bantuan': [
    {
      target: 'settings-update-btn',
      title: 'Cek Pembaruan dari GitHub',
      description:
        'Memeriksa rilis terbaru di GitHub Releases. Jika ada versi baru, Anda bisa mengunduh installernya tanpa menghapus data lokal.',
      placement: 'bottom',
    },
    {
      target: 'settings-logs-btn',
      title: 'Folder Log Teknis',
      description:
        'Membuka catatan teknis server lokal di komputer Anda—berguna apabila menemui kendala dan perlu melaporkannya.',
      placement: 'bottom',
    },
  ],
}

const GUIDE_STORAGE_PREFIX = 'money-tracker:guide-seen:'

export function getGuideStorageKey(id: FeatureGuideId): string {
  return `${GUIDE_STORAGE_PREFIX}${id}`
}

export function isFeatureGuideSeen(id: FeatureGuideId): boolean {
  if (typeof window === 'undefined') return true
  try {
    return localStorage.getItem(getGuideStorageKey(id)) === '1'
  } catch {
    return true
  }
}

export function markFeatureGuideSeen(id: FeatureGuideId): void {
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem(getGuideStorageKey(id), '1')
  } catch {
    // Ignore blocked storage
  }
}

export function resetAllFeatureGuides(): void {
  if (typeof window === 'undefined') return
  try {
    for (const id of Object.keys(FEATURE_GUIDES) as FeatureGuideId[]) {
      localStorage.removeItem(getGuideStorageKey(id))
    }
  } catch {
    // Ignore blocked storage
  }
}
