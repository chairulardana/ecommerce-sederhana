'use client'

import React, { useCallback, useEffect, useState } from 'react'
import Swal from 'sweetalert2'
import { createClient } from '@/lib/supabase/client'
import { compressImageToWebpUnder1MB } from '@/lib/image-compress'
import { PRODUCT_BUCKET } from '@/lib/product-constants'
import {
  ImageCropModal,
  type CroppedImageResult,
} from '@/components/admin/ImageCropModal'
import {
  createPromoAction,
  deletePromoAction,
  getPromosAction,
  updatePromoAction,
  type PromoRow,
} from '@/app/(admin)/admin/promo-actions'

interface PromoManagerClientProps {
  initialPromos: PromoRow[]
  isSuperadmin?: boolean
}

interface BufferedImage {
  bytes: Uint8Array
  name: string
  type: string
  size: number
}

type PromoStatusFilter = 'all' | 'active' | 'inactive'

const MAX_DIRECT_UPLOAD_BYTES = 1024 * 1024 // 1 MB
const FALLBACK_POLL_MS = 20_000
const PAGE_SIZE = 4

function formatDateSafe(dateStr: string, isMounted: boolean) {
  if (!isMounted) {
    return dateStr.slice(0, 10)
  }
  const parsed = new Date(dateStr)
  if (Number.isNaN(parsed.getTime())) {
    return dateStr
  }
  return parsed.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

function formatKb(bytes: number) {
  return `${Math.round(bytes / 1024)} KB`
}

function createPreviewFromBuffer(buffered: BufferedImage): string {
  const blob = new Blob([buffered.bytes.slice().buffer], {
    type: buffered.type || 'image/jpeg',
  })
  return URL.createObjectURL(blob)
}

async function bufferFileInMemory(file: File): Promise<BufferedImage> {
  const arrayBuffer = await file.arrayBuffer()
  const bytes = new Uint8Array(arrayBuffer)
  if (bytes.byteLength === 0) {
    throw new Error('File gambar kosong atau tidak terbaca dari galeri.')
  }

  let mimeType = file.type
  if (!mimeType) {
    const lower = file.name.toLowerCase()
    if (lower.endsWith('.png')) mimeType = 'image/png'
    else if (lower.endsWith('.webp')) mimeType = 'image/webp'
    else if (lower.endsWith('.gif')) mimeType = 'image/gif'
    else mimeType = 'image/jpeg'
  }

  return {
    bytes,
    name: file.name || 'promo.jpg',
    type: mimeType,
    size: bytes.byteLength,
  }
}

function extensionFromMime(mimeType: string): string {
  if (mimeType === 'image/png') return 'png'
  if (mimeType === 'image/webp') return 'webp'
  if (mimeType === 'image/gif') return 'gif'
  return 'jpg'
}

export function PromoManagerClient({
  initialPromos,
  isSuperadmin = false,
}: PromoManagerClientProps) {
  const [isMounted, setIsMounted] = useState(false)
  const [promos, setPromos] = useState<PromoRow[]>(initialPromos)
  const [statusFilter, setStatusFilter] = useState<PromoStatusFilter>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [currentPage, setCurrentPage] = useState(1)

  const [modalOpen, setModalOpen] = useState(false)
  const [editingPromo, setEditingPromo] = useState<PromoRow | null>(null)

  const [title, setTitle] = useState('')
  const [discountText, setDiscountText] = useState('')
  const [description, setDescription] = useState('')
  const [isActive, setIsActive] = useState(true)
  const [imageUrl, setImageUrl] = useState<string | null>(null)
  const [bufferedImage, setBufferedImage] = useState<BufferedImage | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [statusNote, setStatusNote] = useState<string | null>(null)

  const [cropModalOpen, setCropModalOpen] = useState(false)
  const [rawCropPreviewUrl, setRawCropPreviewUrl] = useState<string | null>(null)
  const [rawCropFileName, setRawCropFileName] = useState<string>('promo.jpg')

  const [submitting, setSubmitting] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)

  useEffect(() => {
    setIsMounted(true)
  }, [])

  const totalPromos = promos.length
  const activeCount = promos.filter((p) => Boolean(p.is_active)).length
  const inactiveCount = totalPromos - activeCount

  const normalizedQuery = searchQuery.trim().toLowerCase()

  const filteredPromos = promos.filter((promo) => {
    const matchesStatus =
      statusFilter === 'all'
        ? true
        : statusFilter === 'active'
        ? Boolean(promo.is_active)
        : !Boolean(promo.is_active)

    const matchesTitle = normalizedQuery
      ? promo.title.toLowerCase().includes(normalizedQuery)
      : true

    return matchesStatus && matchesTitle
  })

  const totalPages = Math.max(1, Math.ceil(filteredPromos.length / PAGE_SIZE))
  const safePage = Math.min(currentPage, totalPages)
  const startIndex = (safePage - 1) * PAGE_SIZE
  const paginatedPromos = filteredPromos.slice(
    startIndex,
    startIndex + PAGE_SIZE
  )

  useEffect(() => {
    setCurrentPage(1)
  }, [statusFilter, searchQuery])

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages)
    }
  }, [currentPage, totalPages])

  const refreshPromos = useCallback(async (showSpinner = false) => {
    if (showSpinner) setSyncing(true)
    try {
      const res = await getPromosAction()
      if (res.ok) {
        setPromos(res.data)
      }
    } finally {
      if (showSpinner) setSyncing(false)
    }
  }, [])

  useEffect(() => {
    const supabase = createClient()

    const channel = supabase
      .channel('promos-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'promos' },
        (payload) => {
          if (payload.eventType === 'INSERT' && payload.new) {
            const inserted = payload.new as PromoRow
            setPromos((prev) =>
              prev.some((item) => item.id === inserted.id)
                ? prev.map((item) =>
                    item.id === inserted.id ? { ...item, ...inserted } : item
                  )
                : [inserted, ...prev]
            )
          }

          if (payload.eventType === 'UPDATE' && payload.new) {
            const updated = payload.new as PromoRow
            setPromos((prev) =>
              prev.map((item) =>
                item.id === updated.id ? { ...item, ...updated } : item
              )
            )
          }

          if (payload.eventType === 'DELETE' && payload.old) {
            const deletedId = (payload.old as { id?: string }).id
            if (deletedId) {
              setPromos((prev) => prev.filter((item) => item.id !== deletedId))
            }
          }
        }
      )
      .subscribe()

    const pollId = window.setInterval(() => {
      void refreshPromos(false)
    }, FALLBACK_POLL_MS)

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void refreshPromos(false)
      }
    }

    document.addEventListener('visibilitychange', handleVisibility)

    return () => {
      window.clearInterval(pollId)
      document.removeEventListener('visibilitychange', handleVisibility)
      void supabase.removeChannel(channel)
    }
  }, [refreshPromos])

  useEffect(() => {
    return () => {
      if (previewUrl && previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(previewUrl)
      }
      if (
        rawCropPreviewUrl &&
        rawCropPreviewUrl.startsWith('blob:') &&
        rawCropPreviewUrl !== previewUrl
      ) {
        URL.revokeObjectURL(rawCropPreviewUrl)
      }
    }
  }, [previewUrl, rawCropPreviewUrl])

  function revokeBlobPreview(url: string | null) {
    if (url && url.startsWith('blob:')) {
      URL.revokeObjectURL(url)
    }
  }

  function safeRevokeCropSource(url: string | null) {
    if (url && url.startsWith('blob:') && url !== previewUrl) {
      URL.revokeObjectURL(url)
    }
  }

  function resetForm() {
    revokeBlobPreview(previewUrl)
    safeRevokeCropSource(rawCropPreviewUrl)
    setCropModalOpen(false)
    setRawCropPreviewUrl(null)
    setEditingPromo(null)
    setTitle('')
    setDiscountText('')
    setDescription('')
    setIsActive(true)
    setImageUrl(null)
    setBufferedImage(null)
    setPreviewUrl(null)
    setStatusNote(null)
  }

  function openCreateModal() {
    resetForm()
    setModalOpen(true)
  }

  function openEditModal(promo: PromoRow) {
    revokeBlobPreview(previewUrl)
    safeRevokeCropSource(rawCropPreviewUrl)
    setCropModalOpen(false)
    setRawCropPreviewUrl(null)
    setEditingPromo(promo)
    setTitle(promo.title)
    setDiscountText(promo.discount_text ?? '')
    setDescription(promo.description ?? '')
    setIsActive(Boolean(promo.is_active))
    setImageUrl(promo.image_url)
    setBufferedImage(null)
    setPreviewUrl(promo.image_url)
    setStatusNote(null)
    setModalOpen(true)
  }

  function openCropFromCurrentPreview() {
    if (!previewUrl) return
    const baseName =
      bufferedImage?.name ||
      (editingPromo?.title ? `${editingPromo.title}.jpg` : 'promo.jpg')
    setRawCropFileName(baseName)
    setRawCropPreviewUrl(previewUrl)
    setCropModalOpen(true)
    setStatusNote('Atur posisi & garis grid potongan sebelum disimpan.')
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    e.target.value = ''

    setStatusNote('Membaca file gambar ke memori...')

    try {
      const buffered = await bufferFileInMemory(file)
      const rawPreview = createPreviewFromBuffer(buffered)

      safeRevokeCropSource(rawCropPreviewUrl)
      setRawCropFileName(buffered.name)
      setRawCropPreviewUrl(rawPreview)
      setCropModalOpen(true)
      setStatusNote('Atur posisi & garis grid potongan sebelum disimpan.')
    } catch (err) {
      setStatusNote(null)
      await Swal.fire({
        icon: 'error',
        title: 'Gagal Membaca Gambar',
        text:
          err instanceof Error
            ? err.message
            : 'File gambar tidak dapat dibaca dari perangkat.',
        background: '#0f172a',
        color: '#f8fafc',
        confirmButtonColor: '#00BAA8',
      })
    }
  }

  function handleCropConfirm(cropped: CroppedImageResult) {
    revokeBlobPreview(previewUrl)
    safeRevokeCropSource(rawCropPreviewUrl)
    setRawCropPreviewUrl(null)
    setCropModalOpen(false)

    setBufferedImage({
      bytes: cropped.bytes,
      name: cropped.name,
      type: cropped.type,
      size: cropped.size,
    })
    setPreviewUrl(cropped.previewUrl)

    if (cropped.size < MAX_DIRECT_UPLOAD_BYTES) {
      setStatusNote(
        `Hasil crop siap upload langsung (${formatKb(cropped.size)}, < 1 MB).`
      )
    } else {
      setStatusNote(
        `Hasil crop ${formatKb(
          cropped.size
        )} — akan dikompres ke WebP (< 1 MB) saat disimpan.`
      )
    }
  }

  async function uploadImageToSupabase(
    payloadBytes: Uint8Array | Blob | File,
    contentType: string,
    ext: string
  ): Promise<string> {
    const supabase = createClient()
    const uniqueName = `${Date.now()}-${Math.random()
      .toString(36)
      .slice(2, 8)}.${ext}`
    const filePath = `promos/${uniqueName}`

    const { error: uploadError } = await supabase.storage
      .from(PRODUCT_BUCKET)
      .upload(filePath, payloadBytes, {
        contentType,
        cacheControl: '3600',
        upsert: false,
      })

    if (uploadError) {
      throw new Error(`Upload ke Storage gagal: ${uploadError.message}`)
    }

    const { data } = supabase.storage.from(PRODUCT_BUCKET).getPublicUrl(filePath)
    return data.publicUrl
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (submitting) return

    setSubmitting(true)
    try {
      let finalImageUrl = imageUrl

      if (bufferedImage) {
        const isStandardUnder1Mb =
          bufferedImage.size < MAX_DIRECT_UPLOAD_BYTES &&
          ['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(
            bufferedImage.type
          )

        if (isStandardUnder1Mb) {
          setStatusNote(`Mengupload gambar (${formatKb(bufferedImage.size)})...`)
          finalImageUrl = await uploadImageToSupabase(
            bufferedImage.bytes,
            bufferedImage.type,
            extensionFromMime(bufferedImage.type)
          )
        } else {
          setStatusNote('Mengompres gambar ke WebP (< 1 MB)...')
          const rawFile = new File(
            [bufferedImage.bytes.slice().buffer],
            bufferedImage.name,
            { type: bufferedImage.type }
          )
          const compressed = await compressImageToWebpUnder1MB(rawFile)
          setStatusNote(
            `Mengupload WebP (${formatKb(compressed.compressedSize)})...`
          )
          finalImageUrl = await uploadImageToSupabase(
            compressed.file,
            'image/webp',
            'webp'
          )
        }
      }

      const payload = {
        title,
        discountText,
        description,
        imageUrl: finalImageUrl,
        isActive,
      }

      const res = editingPromo
        ? await updatePromoAction({ id: editingPromo.id, ...payload })
        : await createPromoAction(payload)

      if (!res.ok) {
        await Swal.fire({
          icon: 'error',
          title: 'Gagal Menyimpan',
          text: res.message || 'Terjadi kesalahan.',
          background: '#0f172a',
          color: '#f8fafc',
          confirmButtonColor: '#00BAA8',
        })
        return
      }

      if (res.data) {
        const savedRow = res.data
        setPromos((prev) =>
          editingPromo
            ? prev.map((item) => (item.id === savedRow.id ? savedRow : item))
            : [savedRow, ...prev.filter((item) => item.id !== savedRow.id)]
        )
      } else {
        await refreshPromos(false)
      }

      setModalOpen(false)
      resetForm()

      await Swal.fire({
        icon: 'success',
        title: 'Berhasil',
        text: res.message,
        timer: 1100,
        showConfirmButton: false,
        background: '#0f172a',
        color: '#f8fafc',
      })
    } catch (err) {
      await Swal.fire({
        icon: 'error',
        title: 'Gagal Memproses Gambar / Promo',
        text: err instanceof Error ? err.message : 'Gagal menyimpan promo.',
        background: '#0f172a',
        color: '#f8fafc',
        confirmButtonColor: '#00BAA8',
      })
    } finally {
      setSubmitting(false)
    }
  }

  async function handleDelete(promo: PromoRow) {
    const confirm = await Swal.fire({
      icon: 'warning',
      title: 'Hapus Promo?',
      html: `Promo <strong>${promo.title}</strong> akan dihapus permanen.`,
      showCancelButton: true,
      confirmButtonText: 'Ya, Hapus',
      cancelButtonText: 'Batal',
      background: '#0f172a',
      color: '#f8fafc',
      confirmButtonColor: '#e11d48',
      cancelButtonColor: '#334155',
    })

    if (!confirm.isConfirmed) return

    setDeletingId(promo.id)
    try {
      const res = await deletePromoAction(promo.id)
      if (!res.ok) {
        await Swal.fire({
          icon: 'error',
          title: 'Gagal Menghapus',
          text: res.message || 'Terjadi kesalahan.',
          background: '#0f172a',
          color: '#f8fafc',
          confirmButtonColor: '#00BAA8',
        })
        return
      }

      setPromos((prev) => prev.filter((item) => item.id !== promo.id))

      await Swal.fire({
        icon: 'success',
        title: 'Terhapus',
        text: res.message,
        timer: 1100,
        showConfirmButton: false,
        background: '#0f172a',
        color: '#f8fafc',
      })
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <div className="h-full min-h-0 flex flex-col gap-4 sm:gap-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
        <div>
          <span className="text-xs font-mono text-teal-400 uppercase tracking-wider">
            {isSuperadmin ? 'Role: superadmin' : 'Role: admin'}
          </span>
          <h1 className="text-xl sm:text-2xl font-bold text-white mt-0.5">
            Manajemen Promo
          </h1>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          suppressHydrationWarning
          className="w-full sm:w-auto bg-teal-500 hover:bg-teal-400 text-slate-950 font-semibold px-4 py-2.5 rounded-xl text-sm transition-colors cursor-pointer text-center shrink-0"
        >
          + Tambah Promo Baru
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 shrink-0">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 sm:p-4">
          <p className="text-xs text-slate-500 font-medium">Total Promo</p>
          <p className="text-xl sm:text-2xl font-bold text-white mt-1">
            {totalPromos}
          </p>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 sm:p-4">
          <p className="text-xs text-slate-500 font-medium">Promo Aktif</p>
          <p className="text-xl sm:text-2xl font-bold text-emerald-400 mt-1">
            {activeCount}
          </p>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 sm:p-4">
          <p className="text-xs text-slate-500 font-medium">Promo Nonaktif</p>
          <p className="text-xl sm:text-2xl font-bold text-rose-400 mt-1">
            {inactiveCount}
          </p>
        </div>
      </div>

      <div className="flex-1 min-h-0 bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden flex flex-col">
        <div className="p-3.5 sm:p-4 border-b border-slate-800 space-y-3 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <h2 className="text-base font-semibold text-white truncate">
                Daftar Promo
              </h2>
            </div>

            <button
              type="button"
              onClick={() => void refreshPromos(true)}
              disabled={syncing}
              suppressHydrationWarning
              className="px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors cursor-pointer disabled:opacity-50 shrink-0"
            >
              {syncing ? 'Menyinkronkan...' : 'Sync Sekarang'}
            </button>
          </div>

          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-950 p-1 border border-slate-800 text-xs w-full lg:w-auto">
              <button
                type="button"
                onClick={() => setStatusFilter('all')}
                suppressHydrationWarning
                className={`px-2 py-2 sm:px-3 rounded-lg font-medium text-center transition-colors cursor-pointer leading-tight ${
                  statusFilter === 'all'
                    ? 'bg-teal-500 text-slate-950 font-semibold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Semua ({totalPromos})
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('active')}
                suppressHydrationWarning
                className={`px-2 py-2 sm:px-3 rounded-lg font-medium text-center transition-colors cursor-pointer leading-tight ${
                  statusFilter === 'active'
                    ? 'bg-emerald-500 text-slate-950 font-semibold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Aktif ({activeCount})
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('inactive')}
                suppressHydrationWarning
                className={`px-2 py-2 sm:px-3 rounded-lg font-medium text-center transition-colors cursor-pointer leading-tight ${
                  statusFilter === 'inactive'
                    ? 'bg-rose-500 text-white font-semibold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Nonaktif ({inactiveCount})
              </button>
            </div>

            <div className="flex items-center gap-2 w-full lg:w-72">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari judul promo..."
                suppressHydrationWarning
                className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-teal-500"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  suppressHydrationWarning
                  className="px-3 py-2 rounded-xl text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 cursor-pointer shrink-0"
                >
                  Reset
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="flex-1 min-h-0 p-3.5 sm:p-4 flex flex-col">
          <div className="flex-1 min-h-0 max-h-[58dvh] md:max-h-none overflow-y-auto overscroll-contain pr-0.5 sm:pr-1.5">
            {paginatedPromos.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-500">
                {normalizedQuery
                  ? `Tidak ada promo dengan judul "${searchQuery}".`
                  : 'Tidak ada promo sesuai filter status yang dipilih.'}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-4">
                {paginatedPromos.map((promo) => (
                  <div
                    key={promo.id}
                    className="bg-slate-950/80 hover:bg-slate-950 border border-slate-800 rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-4 transition-colors"
                  >
                    <div className="flex flex-col sm:flex-row items-start gap-3.5 sm:gap-4">
                      {promo.image_url ? (
                        <img
                          src={promo.image_url}
                          alt={promo.title}
                          className="w-full sm:w-28 md:w-32 h-40 sm:h-28 rounded-xl object-cover border border-slate-800 shrink-0"
                        />
                      ) : (
                        <div className="w-full sm:w-28 md:w-32 h-40 sm:h-28 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center text-xs font-mono text-slate-500 shrink-0">
                          NO IMG
                        </div>
                      )}

                      <div className="min-w-0 flex-1 w-full">
                        <div className="flex items-start justify-between gap-2.5">
                          <h3 className="font-bold text-base sm:text-lg text-white break-words">
                            {promo.title}
                          </h3>
                          {promo.is_active ? (
                            <span className="shrink-0 inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                              Aktif
                            </span>
                          ) : (
                            <span className="shrink-0 inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-500/15 text-rose-400 border border-rose-500/30">
                              Nonaktif
                            </span>
                          )}
                        </div>

                        <p className="text-sm text-slate-300 line-clamp-3 mt-1.5 leading-relaxed">
                          {promo.description || 'Tidak ada deskripsi'}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-800/80">
                      <div className="flex items-center gap-3">
                        <span className="font-mono text-sm sm:text-base text-teal-400 font-bold">
                          {promo.discount_text || 'Promo Spesial'}
                        </span>
                        <span
                          className="text-xs sm:text-sm text-slate-400 font-mono"
                          suppressHydrationWarning
                        >
                          {formatDateSafe(promo.created_at, isMounted)}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openEditModal(promo)}
                          suppressHydrationWarning
                          className="px-4 py-2 rounded-xl text-sm font-semibold bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 transition-colors cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          disabled={deletingId === promo.id}
                          onClick={() => void handleDelete(promo)}
                          suppressHydrationWarning
                          className="px-4 py-2 rounded-xl text-sm font-semibold bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 transition-colors cursor-pointer disabled:opacity-40"
                        >
                          {deletingId === promo.id ? 'Menghapus...' : 'Delete'}
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {filteredPromos.length > 0 && (
            <div className="mt-3.5 pt-3.5 border-t border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-400 shrink-0">
              <span className="font-mono">
                Menampilkan {startIndex + 1}–
                {Math.min(startIndex + PAGE_SIZE, filteredPromos.length)} dari{' '}
                {filteredPromos.length} promo (maks. {PAGE_SIZE} / halaman)
              </span>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  suppressHydrationWarning
                  className="px-3 py-1.5 rounded-lg font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 disabled:opacity-40 cursor-pointer"
                >
                  Sebelumnya
                </button>

                {Array.from({ length: totalPages }, (_, idx) => idx + 1).map(
                  (pageNum) => (
                    <button
                      key={pageNum}
                      type="button"
                      onClick={() => setCurrentPage(pageNum)}
                      suppressHydrationWarning
                      className={`w-8 h-8 rounded-lg font-mono font-semibold transition-colors cursor-pointer ${
                        safePage === pageNum
                          ? 'bg-teal-500 text-slate-950'
                          : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700'
                      }`}
                    >
                      {pageNum}
                    </button>
                  )
                )}

                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() =>
                    setCurrentPage((p) => Math.min(totalPages, p + 1))
                  }
                  suppressHydrationWarning
                  className="px-3 py-1.5 rounded-lg font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 disabled:opacity-40 cursor-pointer"
                >
                  Berikutnya
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-xs">
          <div className="w-full max-w-lg bg-slate-900 border border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4 max-h-[90dvh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-lg font-bold text-white">
                {editingPromo ? 'Edit Promo' : 'Tambah Promo Baru'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setModalOpen(false)
                  resetForm()
                }}
                suppressHydrationWarning
                className="text-slate-400 hover:text-white px-2 py-1 rounded-lg cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Judul Promo *
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Contoh: Diskon Akhir Bulan 20%"
                  suppressHydrationWarning
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-teal-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Label Diskon / Potongan
                </label>
                <input
                  type="text"
                  value={discountText}
                  onChange={(e) => setDiscountText(e.target.value)}
                  placeholder="Contoh: Hemat Rp 25.000 atau Diskon 20%"
                  suppressHydrationWarning
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-teal-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Status Promo
                </label>
                <select
                  value={isActive ? 'active' : 'inactive'}
                  onChange={(e) => setIsActive(e.target.value === 'active')}
                  suppressHydrationWarning
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-teal-500"
                >
                  <option value="active">Aktif (Tampil di /promo)</option>
                  <option value="inactive">Nonaktif</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Deskripsi
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Detail promo, syarat & ketentuan..."
                  suppressHydrationWarning
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-teal-500"
                />
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-xs font-medium text-slate-300">
                    Foto Promo
                  </label>
                  {previewUrl && (
                    <button
                      type="button"
                      onClick={openCropFromCurrentPreview}
                      suppressHydrationWarning
                      className="text-xs font-medium text-teal-400 hover:text-teal-300 cursor-pointer"
                    >
                      Crop Ulang
                    </button>
                  )}
                </div>

                <p className="text-[11px] text-amber-300/90 bg-amber-500/10 border border-amber-500/20 rounded-lg px-2.5 py-1.5">
                  Khusus handphone, foto wajib di bawah 1 MB dan tersimpan di memori HP agar lancar saat dipilih dan diupload.
                </p>

                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/*"
                  onChange={(e) => void handleFileChange(e)}
                  suppressHydrationWarning
                  className="block w-full text-xs text-slate-400 file:mr-3 file:py-2 file:px-3.5 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-teal-500/15 file:text-teal-300 hover:file:bg-teal-500/25 cursor-pointer"
                />

                {previewUrl && (
                  <img
                    src={previewUrl}
                    alt="Preview promo"
                    className="w-28 h-28 rounded-xl object-cover border border-slate-800"
                  />
                )}

                {statusNote && (
                  <p className="text-xs text-teal-300/90 font-mono">
                    {statusNote}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => {
                    setModalOpen(false)
                    resetForm()
                  }}
                  suppressHydrationWarning
                  className="px-4 py-2.5 rounded-xl text-sm font-medium bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer disabled:opacity-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  suppressHydrationWarning
                  className="px-4 py-2.5 rounded-xl text-sm font-semibold bg-teal-500 hover:bg-teal-400 text-slate-950 cursor-pointer disabled:opacity-50"
                >
                  {submitting
                    ? 'Menyimpan...'
                    : editingPromo
                    ? 'Simpan Perubahan'
                    : 'Simpan Promo'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {cropModalOpen && rawCropPreviewUrl && (
        <ImageCropModal
          open={cropModalOpen}
          imageSrc={rawCropPreviewUrl}
          fileName={rawCropFileName}
          onCancel={() => {
            safeRevokeCropSource(rawCropPreviewUrl)
            setRawCropPreviewUrl(null)
            setCropModalOpen(false)
          }}
          onConfirm={handleCropConfirm}
        />
      )}
    </div>
  )
}