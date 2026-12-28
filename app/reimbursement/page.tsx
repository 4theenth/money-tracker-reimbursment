'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { useNotification } from '@/contexts/NotificationContext'
import { formatCurrency, formatDate, formatLocalDate } from '@/lib/utils'
import ImageUpload from '@/components/ImageUpload'
import ExportModal from '@/components/ExportModal'
import CompanyManagementModal from '@/components/CompanyManagementModal'
import DateRangePicker from '@/components/DateRangePicker'
import SavingsLocationField from '@/components/SavingsLocationField'
import Select from '@/components/ui/Select'
import DatePickerInput from '@/components/ui/DatePickerInput'
import FeatureGuideButton from '@/components/FeatureGuide'

interface ReimbursementCategory {
  id: number
  name: string
  icon: string | null
  isActive: boolean
}

interface Category {
  id: number
  name: string
  type: string
  icon: string | null
  color: string | null
}

interface Transaction {
  id: number
  date: string
  categoryId: number
  description: string
  expense: number
  category: Category
}

interface Reimbursement {
  id: number
  transactionId: number
  officeCategoryId: number
  receiptPhoto: string | null
  notes: string | null
  status: string
  paidDate: string | null
  createdAt: string
  transaction: Transaction
  officeCategory: ReimbursementCategory
}

export default function ReimbursementPage() {
  const { showSuccess, showError, confirm } = useNotification()
  const [reimbursements, setReimbursements] = useState<Reimbursement[]>([])
  const [loading, setLoading] = useState(true)
  
  // Date range filters (NEW)
  const now = new Date()
  const [startDate, setStartDate] = useState(new Date(now.getFullYear(), now.getMonth(), 1))
  const [endDate, setEndDate] = useState(new Date(now.getFullYear(), now.getMonth() + 1, 0))
  const [statusFilter, setStatusFilter] = useState('')
  
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [isExportModalOpen, setIsExportModalOpen] = useState(false)
  const [isCompanyModalOpen, setIsCompanyModalOpen] = useState(false)
  const [formData, setFormData] = useState({
    date: formatLocalDate(new Date()),
    officeCategoryId: '',
    description: '',
    amount: '',
    notes: '',
    receiptPhoto: '',
    savingsLocation: 'Tunai / Dompet',
  })
  const [reimbursementCategories, setReimbursementCategories] = useState<ReimbursementCategory[]>([])

  useEffect(() => {
    fetchReimbursements()
    fetchReimbursementCategories()
  }, [startDate, endDate, statusFilter])

  const fetchReimbursementCategories = async () => {
    try {
      const res = await fetch('/api/reimbursement-categories')
      const data = await res.json()
      setReimbursementCategories(data)
    } catch (error) {
      console.error('Failed to fetch categories:', error)
    }
  }

  const fetchReimbursements = async () => {
    try {
      setLoading(true)
      const params = new URLSearchParams()
      
      // Use local date string
      params.append('startDate', formatLocalDate(startDate))
      params.append('endDate', formatLocalDate(endDate))
      
      if (statusFilter) params.append('status', statusFilter)

      const res = await fetch(`/api/reimbursements?${params}`)
      const data = await res.json()
      setReimbursements(data)
    } catch (error) {
      console.error('Error fetching reimbursements:', error)
      showError('Gagal memuat data reimbursement')
    } finally {
      setLoading(false)
    }
  }

  const handleMarkAsClaimed = (reimbursement: Reimbursement) => {
    const isPaid = reimbursement.status === 'paid'
    
    confirm({
      title: isPaid ? 'Tandai Belum Dibayar' : 'Tandai Sudah Dibayar',
      message: isPaid 
        ? `Tandai "${reimbursement.transaction.description}" sebagai belum dibayar? Pemasukan penggantiannya akan dihapus dari transaksi.`
        : `Tandai "${reimbursement.transaction.description}" sebagai sudah dibayar? Pemasukan ${formatCurrency(reimbursement.transaction.expense)} akan dicatat otomatis ke transaksi.`,
      confirmLabel: isPaid ? 'Ya, Belum Dibayar' : 'Ya, Sudah Dibayar',
      cancelLabel: 'Batal',
      confirmVariant: isPaid ? 'primary' : 'success',
      onConfirm: async () => {
        try {
          const res = await fetch(`/api/reimbursements/${reimbursement.id}/status`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status: isPaid ? 'pending' : 'paid' }),
          })

          if (!res.ok) {
            showError('Gagal update status')
            return
          }

          showSuccess(isPaid ? 'Status belum dibayar, pemasukan penggantian dihapus' : 'Sudah dibayar, pemasukan penggantian dicatat')
          fetchReimbursements()
        } catch (error) {
          console.error('Error updating status:', error)
          showError('Gagal update status')
        }
      },
    })
  }

  const handleDelete = (reimbursement: Reimbursement) => {
    confirm({
      title: 'Hapus Reimbursement',
      message: `Yakin ingin menghapus reimbursement "${reimbursement.transaction.description}"? Pengeluarannya tetap ada di transaksi${reimbursement.status === 'paid' ? ', tetapi pemasukan penggantiannya ikut dihapus' : ''}.`,
      confirmLabel: 'Hapus',
      cancelLabel: 'Batal',
      confirmVariant: 'danger',
      onConfirm: async () => {
        try {
          const res = await fetch(`/api/reimbursements/${reimbursement.id}`, {
            method: 'DELETE',
          })

          if (!res.ok) {
            showError('Gagal menghapus reimbursement')
            return
          }

          showSuccess('Reimbursement berhasil dihapus!')
          fetchReimbursements()
        } catch (error) {
          console.error('Error deleting reimbursement:', error)
          showError('Gagal menghapus reimbursement')
        }
      },
    })
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)

    try {
      // Validate
      if (!formData.officeCategoryId || !formData.description || !formData.amount) {
        showError('Mohon lengkapi semua field yang wajib')
        setLoading(false)
        return
      }

      const amount = parseFloat(formData.amount)
      if (isNaN(amount) || amount <= 0) {
        showError('Jumlah harus berupa angka positif')
        setLoading(false)
        return
      }

      // Create reimbursement (akan auto-create transaction di backend)
      const res = await fetch('/api/reimbursements', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          date: formData.date,
          officeCategoryId: parseInt(formData.officeCategoryId),
          description: formData.description,
          amount,
          notes: formData.notes,
          receiptPhoto: formData.receiptPhoto || null,
          savingsLocation: formData.savingsLocation || 'Tunai / Dompet',
        })
      })

      if (!res.ok) {
        const error = await res.json()
        throw new Error(error.error || 'Failed to create reimbursement')
      }

      showSuccess('Reimbursement berhasil ditambahkan!')
      setIsFormOpen(false)
      setFormData({
        date: formatLocalDate(new Date()),
        officeCategoryId: '',
        description: '',
        amount: '',
        notes: '',
        receiptPhoto: '',
        savingsLocation: 'Tunai / Dompet',
      })
      fetchReimbursements()
    } catch (error: any) {
      showError(error.message || 'Gagal menambahkan reimbursement')
    } finally {
      setLoading(false)
    }
  }

  const handleExport = async (config: any, format: 'excel' | 'pdf') => {
    try {
      setIsExportModalOpen(false)
      showSuccess(`Generating ${format.toUpperCase()} report...`)
      
      const apiEndpoint = format === 'excel' ? '/api/export/excel' : '/api/export/pdf'
      const fileExtension = format === 'excel' ? 'xlsx' : 'pdf'
      
      // Call export API
      const res = await fetch(apiEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(config)
      })

      if (!res.ok) {
        const error = await res.json()
        throw new Error(error.error || 'Export failed')
      }

      // Download file
      const blob = await res.blob()
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      const periodStr = config.selectedMonth || (config.startDate && config.endDate ? `${config.startDate}_to_${config.endDate}` : 'export')
      a.download = `Reimbursement_${periodStr}.${fileExtension}`
      document.body.appendChild(a)
      a.click()
      window.URL.revokeObjectURL(url)
      document.body.removeChild(a)

      showSuccess(`✅ ${format.toUpperCase()} berhasil di-export!`)
    } catch (error: any) {
      console.error('Export error:', error)
      showError(error.message || 'Gagal export laporan')
    }
  }

  // Calculate summary
  const totalPending = reimbursements
    .filter(r => r.status === 'pending')
    .reduce((sum, r) => sum + r.transaction.expense, 0)

  const totalPaid = reimbursements
    .filter(r => r.status === 'paid')
    .reduce((sum, r) => sum + r.transaction.expense, 0)

  const totalAll = reimbursements.reduce((sum, r) => sum + r.transaction.expense, 0)

  // Group by category
  const byCategory = reimbursements.reduce((acc, r) => {
    const catName = r.officeCategory.name
    if (!acc[catName]) {
      acc[catName] = { total: 0, count: 0, icon: r.officeCategory.icon }
    }
    acc[catName].total += r.transaction.expense
    acc[catName].count += 1
    return acc
  }, {} as Record<string, { total: number; count: number; icon: string | null }>)

  const pendingReimbursements = reimbursements.filter(r => r.status === 'pending')
  const paidReimbursements = reimbursements.filter(r => r.status === 'paid')

  return (
    <div className="p-4 md:p-8">
      <div className="max-w-7xl mx-auto">
        
        {/* Header */}
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 mb-6">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-3xl font-bold text-gray-800 dark:text-white">
                🏢 Reimbursement Kantor
              </h1>
              <FeatureGuideButton featureId="reimbursement" />
            </div>
            <p className="text-gray-600 dark:text-gray-300 mt-1">
              Kelola pengeluaran kantor yang perlu direimburs
            </p>
          </div>
          
          <div className="flex flex-wrap gap-2">
            <button
              data-guide="reimb-add-btn"
              onClick={() => setIsFormOpen(true)}
              className="bg-brand-primary hover:bg-brand-primary-hover text-white px-6 py-3 rounded-lg font-semibold shadow-sm transition-colors"
            >
              ➕ Tambah Reimbursement
            </button>
            <button
              data-guide="reimb-company-btn"
              onClick={() => setIsCompanyModalOpen(true)}
              className="bg-brand-secondary hover:bg-brand-secondary-hover text-white px-6 py-3 rounded-lg font-semibold shadow-sm transition-colors"
            >
              🏢 Kelola Perusahaan
            </button>
            <Link
              href="/kategori"
              className="bg-brand-secondary hover:bg-brand-secondary-hover text-white px-6 py-3 rounded-lg font-semibold shadow-sm transition-colors text-center"
            >
              📂 Kelola Kategori
            </Link>
            <button
              data-guide="reimb-export-btn"
              onClick={() => setIsExportModalOpen(true)}
              className="bg-action-save hover:bg-action-save-hover text-white px-6 py-3 rounded-lg font-semibold shadow-sm transition-colors"
            >
              📄 Export Laporan
            </button>
          </div>
        </div>

        {/* Filters */}
        <div className="bg-white dark:bg-gray-800 rounded-lg shadow-sm p-4 mb-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            
            {/* Date Range Picker (replaces Month & Year) */}
            <div className="md:col-span-2">
              <DateRangePicker
                startDate={startDate}
                endDate={endDate}
                onStartDateChange={setStartDate}
                onEndDateChange={setEndDate}
                onQuickFilter={(start, end) => {
                  setStartDate(start)
                  setEndDate(end)
                }}
              />
            </div>

            {/* Status Filter */}
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                Status
              </label>
              <Select
                value={statusFilter}
                onChange={(value) => setStatusFilter(value)}
                placeholder="Semua Status"
                options={[
                  { value: '', label: 'Semua Status' },
                  { value: 'pending', label: 'Menunggu Dibayar', icon: '⏳' },
                  { value: 'paid', label: 'Sudah Dibayar', icon: '✅' },
                ]}
              />
            </div>
          </div>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
          <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm opacity-90">Menunggu Dibayar</p>
                <p className="text-2xl font-bold mt-1 text-caution">{formatCurrency(totalPending)}</p>
                <p className="text-xs opacity-75 mt-1">{pendingReimbursements.length} item</p>
              </div>
              <div className="text-4xl">⏳</div>
            </div>
          </div>

          <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm opacity-90">Sudah Dibayar</p>
                <p className="text-2xl font-bold mt-1 text-income">{formatCurrency(totalPaid)}</p>
                <p className="text-xs opacity-75 mt-1">{paidReimbursements.length} item</p>
              </div>
              <div className="text-4xl">✅</div>
            </div>
          </div>

          <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm opacity-90">Total Periode</p>
                <p className="text-2xl font-bold mt-1">{formatCurrency(totalAll)}</p>
                <p className="text-xs opacity-75 mt-1">{reimbursements.length} item</p>
              </div>
              <div className="text-4xl">💰</div>
            </div>
          </div>
        </div>

        {/* Will continue with breakdown and list in next part */}

        {/* Breakdown by Category */}
        <div className="bg-white dark:bg-gray-800 rounded-lg shadow-sm p-6 mb-6">
          <h2 className="text-xl font-bold text-gray-800 dark:text-white mb-4">
            📊 Breakdown per Kategori
          </h2>
          
          {Object.keys(byCategory).length === 0 ? (
            <p className="text-center text-gray-500 dark:text-gray-400 py-8">Belum ada data</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {Object.entries(byCategory).map(([name, data]) => (
                <div
                  key={name}
                  className="bg-brand-secondary/10 dark:bg-brand-secondary/20 rounded-lg p-4 border border-brand-secondary/30"
                >
                  <div className="flex items-center gap-2 mb-2">
                    <span className="text-2xl">{data.icon || '📦'}</span>
                    <span className="font-semibold text-gray-800 dark:text-white text-sm min-w-0 [overflow-wrap:anywhere]">
                      {name}
                    </span>
                  </div>
                  <p className="text-lg font-bold text-accent">
                    {formatCurrency(data.total)}
                  </p>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    {data.count} transaksi
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Reimbursement List */}
        <div className="bg-white dark:bg-gray-800 rounded-lg shadow-sm p-6">
          <h2 className="text-xl font-bold text-gray-800 dark:text-white mb-4">
            📋 Daftar Reimbursement
          </h2>

          {loading ? (
            <p className="text-center py-8 text-gray-500 dark:text-gray-400">Loading...</p>
          ) : reimbursements.length === 0 ? (
            <div className="text-center py-12">
              <p className="text-6xl mb-4">📭</p>
              <p className="text-gray-500 dark:text-gray-400">
                Belum ada reimbursement untuk periode ini
              </p>
              <p className="text-sm text-gray-500 dark:text-gray-400 mt-2">
                Buat transaksi dengan kategori "Reimbursement Kantor" untuk mulai tracking
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {reimbursements.map((reimb) => (
                <div
                  key={reimb.id}
                  className={`border rounded-lg p-4 ${
                    reimb.status === 'paid'
                      ? 'bg-status-success-light border-status-success'
                      : 'bg-status-warning-light border-status-warning'
                  }`}
                >
                  <div className="flex items-start justify-between gap-4">
                    {/* Left: Details */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-2">
                        <span className="text-2xl">{reimb.officeCategory.icon || '📦'}</span>
                        <div className="min-w-0">
                          <p className="font-semibold text-gray-800 dark:text-white [overflow-wrap:anywhere]">
                            {reimb.transaction.description}
                          </p>
                          <p className="text-xs text-gray-500 dark:text-gray-400 [overflow-wrap:anywhere]">
                            {reimb.officeCategory.name} • {formatDate(reimb.transaction.date)}
                          </p>
                        </div>
                      </div>

                      {reimb.notes && (
                        <p className="text-sm text-gray-600 dark:text-gray-300 mt-2 ml-10">
                          💬 {reimb.notes}
                        </p>
                      )}

                      {reimb.receiptPhoto && (
                        <div className="ml-10 mt-2">
                          <a
                            href={reimb.receiptPhoto}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-sm text-accent hover:underline inline-flex items-center gap-1"
                          >
                            📎 Lihat Bukti Nota
                          </a>
                        </div>
                      )}
                    </div>

                    {/* Right: Amount & Actions */}
                    <div className="text-right">
                      <p className="text-xl font-bold text-accent mb-2">
                        {formatCurrency(reimb.transaction.expense)}
                      </p>
                      
                      <div className="flex items-center gap-2 mb-2">
                        {reimb.status === 'pending' ? (
                          <span className="text-xs bg-caution-solid text-white px-2 py-1 rounded">
                            🔴 Belum Lunas
                          </span>
                        ) : (
                          <>
                            <span className="text-xs bg-income-solid text-white px-2 py-1 rounded">
                              ✅ Lunas
                            </span>
                            {reimb.paidDate && (
                              <span className="text-xs text-gray-500 dark:text-gray-400">
                                {formatDate(reimb.paidDate)}
                              </span>
                            )}
                          </>
                        )}
                      </div>

                      <div className="flex gap-2">
                        <button
                          onClick={() => handleMarkAsClaimed(reimb)}
                          className={`text-xs px-3 py-1 rounded ${
                            reimb.status === 'paid'
                              ? 'bg-action-edit hover:bg-action-edit-hover text-white'
                              : 'bg-action-save hover:bg-action-save-hover text-white'
                          }`}
                        >
                          {reimb.status === 'paid' ? '↺ Tandai Belum Lunas' : '✓ Tandai Lunas'}
                        </button>
                        
                        <button
                          onClick={() => handleDelete(reimb)}
                          className="text-xs bg-action-delete hover:bg-action-delete-hover text-white px-3 py-1 rounded"
                        >
                          🗑️ Hapus
                        </button>
                      </div>

                      {reimb.paidDate && (
                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                          Dibayar: {formatDate(reimb.paidDate)}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Form Modal */}
      {isFormOpen && (
        <div
          className="fixed inset-0 backdrop-blur-sm bg-white/30 dark:bg-black/30 flex items-center justify-center z-50 p-4 animate-fadeIn"
          onClick={() => setIsFormOpen(false)}
        >
          <div
            className="bg-white dark:bg-gray-800 rounded-lg shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto animate-slideInRight"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-6">
              <h2 className="text-2xl font-bold text-gray-800 dark:text-white mb-6">
                ➕ Tambah Reimbursement
              </h2>

              <form onSubmit={handleSubmit} className="space-y-4">
                <p className="text-xs text-gray-500 dark:text-gray-400 -mt-2 mb-3">
                  Kolom dengan tanda <span className="text-status-danger font-bold">*</span> wajib diisi
                </p>

                {/* Date */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Tanggal <span className="text-status-danger font-bold">*</span>
                  </label>
                  <DatePickerInput
                    value={formData.date}
                    onChange={(value) => setFormData({ ...formData, date: value })}
                    required
                  />
                </div>

                {/* Office Category */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Kategori Kantor <span className="text-status-danger font-bold">*</span>
                  </label>
                  <Select
                    value={formData.officeCategoryId}
                    onChange={(value) => setFormData({ ...formData, officeCategoryId: value })}
                    required
                    placeholder="Pilih Kategori..."
                    searchPlaceholder="Cari kategori kantor..."
                    options={reimbursementCategories.map((cat) => ({
                      value: cat.id.toString(),
                      label: cat.name,
                      icon: cat.icon,
                    }))}
                  />
                </div>

                {/* Sumber Dana / Rekening Pembayaran */}
                <SavingsLocationField
                  value={formData.savingsLocation || 'Tunai / Dompet'}
                  onChange={(value) => setFormData({ ...formData, savingsLocation: value })}
                  type="expense"
                  isSaving={false}
                  required={false}
                />

                {/* Description */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Deskripsi <span className="text-status-danger font-bold">*</span>
                  </label>
                  <input
                    type="text"
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    placeholder="Contoh: Pembelian ATK untuk meeting"
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-accent dark:bg-gray-700 dark:text-white"
                    required
                  />
                </div>

                {/* Amount */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Jumlah (Rp) <span className="text-status-danger font-bold">*</span>
                  </label>
                  <input
                    type="number"
                    value={formData.amount}
                    onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
                    placeholder="0"
                    min="0"
                    step="1000"
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-accent dark:bg-gray-700 dark:text-white"
                    required
                  />
                </div>

                {/* Receipt Photo Upload */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Foto Nota <span className="text-xs text-gray-500 dark:text-gray-400 font-normal">(Opsional)</span>
                  </label>
                  <ImageUpload
                    currentImage={formData.receiptPhoto}
                    onUploadSuccess={(url) => setFormData({ ...formData, receiptPhoto: url })}
                    onUploadError={(error) => showError(error)}
                  />
                </div>

                {/* Notes */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Keterangan Tambahan <span className="text-xs text-gray-500 dark:text-gray-400 font-normal">(Opsional)</span>
                  </label>
                  <textarea
                    value={formData.notes}
                    onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                    placeholder="Catatan tambahan..."
                    rows={3}
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-accent dark:bg-gray-700 dark:text-white"
                  />
                </div>

                {/* Buttons */}
                <div className="flex gap-3 pt-4">
                  <button
                    type="submit"
                    disabled={loading}
                    className="flex-1 bg-action-save hover:bg-action-save-hover disabled:bg-action-cancel text-white px-6 py-3 rounded-lg font-semibold transition-colors"
                  >
                    {loading ? 'Menyimpan...' : '💾 Simpan'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsFormOpen(false)}
                    className="px-6 py-3 bg-action-cancel hover:bg-action-cancel-hover text-white rounded-lg font-semibold transition-colors"
                  >
                    Batal
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Export Modal */}
      <ExportModal
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
        onExport={handleExport}
        onManageCompanies={() => setIsCompanyModalOpen(true)}
        startDate={startDate}
        endDate={endDate}
      />

      {/* Company Management Modal */}
      <CompanyManagementModal
        isOpen={isCompanyModalOpen}
        onClose={() => setIsCompanyModalOpen(false)}
      />
    </div>
  )
}
