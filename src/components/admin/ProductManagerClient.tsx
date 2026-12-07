'use client'

import React, { useCallback, useEffect, useMemo, useState } from 'react'
import Swal from 'sweetalert2'
import { createClient } from '@/lib/supabase/client'
import { compressImageToWebpUnder1MB } from '@/lib/image-compress'
import {
  ImageCropModal,
  type CroppedImageResult,
} from '@/components/admin/ImageCropModal'
import {
  PRODUCT_BUCKET,
  type StockStatusFilter,
} from '@/lib/product-constants'
import {
  createProductAction,
  deleteProductAction,
  getProductsAction,
  updateProductAction,
  type ProductRow,
} from '@/app/(admin)/admin/product-actions'

interface ProductManagerClientProps {
  initialProducts: ProductRow[]
  isSuperadmin: boolean
}

interface BufferedImage {
  bytes: Uint8Array
  name: string
  type: string
  size: number
}

const MAX_DIRECT_UPLOAD_BYTES = 1024 * 1024 // 1 MB
const FALLBACK_POLL_MS = 20_000
const PAGE_SIZE = 6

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

function isProductAvailable(product: ProductRow): boolean {
  return Boolean(product.is_available) && Number(product.stock ?? 0) > 0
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
    name: file.name || 'product.jpg',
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

export function ProductManagerClient({
  initialProducts,
  isSuperadmin,
}: ProductManagerClientProps) {
  const [isMounted, setIsMounted] = useState(false)
  const [products, setProducts] = useState<ProductRow[]>(initialProducts)
  const [stockFilter, setStockFilter] = useState<StockStatusFilter>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [currentPage, setCurrentPage] = useState(1)

  const [modalOpen, setModalOpen] = useState(false)
  const [editingProduct, setEditingProduct] = useState<ProductRow | null>(null)

  const [name, setName] = useState('')
  const [price, setPrice] = useState('')
  const [category, setCategory] = useState('')
  const [stock, setStock] = useState('1')
  const [isAvailable, setIsAvailable] = useState(true)
  const [description, setDescription] = useState('')
  const [isActive, setIsActive] = useState(true)
  const [imageUrl, setImageUrl] = useState<string | null>(null)
  const [bufferedImage, setBufferedImage] = useState<BufferedImage | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [statusNote, setStatusNote] = useState<string | null>(null)

  const [cropModalOpen, setCropModalOpen] = useState(false)
  const [rawCropPreviewUrl, setRawCropPreviewUrl] = useState<string | null>(null)
  const [rawCropFileName, setRawCropFileName] = useState<string>('product.jpg')

  const [submitting, setSubmitting] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)

  useEffect(() => {
    setIsMounted(true)
  }, [])

  const categorySuggestions = useMemo(() => {
    const map = new Map<string, string>()
    for (const item of products) {
      const val = (item.category ?? '').trim()
      if (val && !map.has(val.toLowerCase())) {
        map.set(val.toLowerCase(), val)
      }
    }
    return Array.from(map.values())
  }, [products])

  const totalProducts = products.length
  const availableCount = products.filter((p) => isProductAvailable(p)).length
  const unavailableCount = totalProducts - availableCount

  const normalizedQuery = searchQuery.trim().toLowerCase()

  const filteredProducts = products.filter((product) => {
    const matchesStock =
      stockFilter === 'all'
        ? true
        : stockFilter === 'available'
        ? isProductAvailable(product)
        : !isProductAvailable(product)

    const matchesQuery = normalizedQuery
      ? product.name.toLowerCase().includes(normalizedQuery) ||
        (product.category ?? '').toLowerCase().includes(normalizedQuery)
      : true

    return matchesStock && matchesQuery
  })

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / PAGE_SIZE))
  const safePage = Math.min(currentPage, totalPages)
  const startIndex = (safePage - 1) * PAGE_SIZE
  const paginatedProducts = filteredProducts.slice(
    startIndex,
    startIndex + PAGE_SIZE
  )

  useEffect(() => {
    setCurrentPage(1)
  }, [stockFilter, searchQuery])

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages)
    }
  }, [currentPage, totalPages])

  const refreshProducts = useCallback(async (showSpinner = false) => {
    if (showSpinner) setSyncing(true)
    try {
      const res = await getProductsAction()
      if (res.ok) {
        setProducts(res.data)
      }
    } finally {
      if (showSpinner) setSyncing(false)
    }
  }, [])

  useEffect(() => {
    const supabase = createClient()

    const channel = supabase
      .channel('products-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'products' },
        (payload) => {
          if (payload.eventType === 'INSERT' && payload.new) {
            const inserted = payload.new as ProductRow
            setProducts((prev) =>
              prev.some((item) => item.id === inserted.id)
                ? prev.map((item) =>
                    item.id === inserted.id ? { ...item, ...inserted } : item
                  )
                : [inserted, ...prev]
            )
          }

          if (payload.eventType === 'UPDATE' && payload.new) {
            const updated = payload.new as ProductRow
            setProducts((prev) =>
              prev.map((item) =>
                item.id === updated.id ? { ...item, ...updated } : item
              )
            )
          }

          if (payload.eventType === 'DELETE' && payload.old) {
            const deletedId = (payload.old as { id?: string }).id
            if (deletedId) {
              setProducts((prev) => prev.filter((item) => item.id !== deletedId))
            }
          }
        }
      )
      .subscribe()

    const pollId = window.setInterval(() => {
      void refreshProducts(false)
    }, FALLBACK_POLL_MS)

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void refreshProducts(false)
      }
    }

    document.addEventListener('visibilitychange', handleVisibility)

    return () => {
      window.clearInterval(pollId)
      document.removeEventListener('visibilitychange', handleVisibility)
      void supabase.removeChannel(channel)
    }
  }, [refreshProducts])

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
    setEditingProduct(null)
    setName('')
    setPrice('')
    setCategory('')
    setStock('1')
    setIsAvailable(true)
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

  function openEditModal(product: ProductRow) {
    revokeBlobPreview(previewUrl)
    safeRevokeCropSource(rawCropPreviewUrl)
    setCropModalOpen(false)
    setRawCropPreviewUrl(null)
    const currentStock = Math.max(0, Number(product.stock ?? 0))
    setEditingProduct(product)
    setName(product.name)
    setPrice(String(product.price))
    setCategory(product.category ?? '')
    setStock(String(currentStock))
    setIsAvailable(currentStock > 0 ? Boolean(product.is_available) : false)
    setDescription(product.description ?? '')
    setIsActive(product.is_active)
    setImageUrl(product.image_url)
    setBufferedImage(null)
    setPreviewUrl(product.image_url)
    setStatusNote(null)
    setModalOpen(true)
  }

  function openCropFromCurrentPreview() {
    if (!previewUrl) return
    const baseName =
      bufferedImage?.name ||
      (editingProduct?.name ? `${editingProduct.name}.jpg` : 'product.jpg')
    setRawCropFileName(baseName)
    setRawCropPreviewUrl(previewUrl)
    setCropModalOpen(true)
    setStatusNote('Atur posisi & garis grid potongan sebelum disimpan.')
  }

  function handleStockChange(value: string) {
    setStock(value)
    const parsed = Number(value)
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setIsAvailable(false)
    } else if (!isAvailable) {
      setIsAvailable(true)
    }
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
    const filePath = `items/${uniqueName}`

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

      const parsedStock = Math.max(0, Math.floor(Number(stock) || 0))
      const finalAvailable = parsedStock > 0 ? isAvailable : false

      const payload = {
        name,
        price: Number(price),
        category: category.trim() || null,
        description,
        stock: parsedStock,
        isAvailable: finalAvailable,
        imageUrl: finalImageUrl,
        isActive,
      }

      const res = editingProduct
        ? await updateProductAction({ id: editingProduct.id, ...payload })
        : await createProductAction(payload)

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
        setProducts((prev) =>
          editingProduct
            ? prev.map((item) => (item.id === savedRow.id ? savedRow : item))
            : [savedRow, ...prev.filter((item) => item.id !== savedRow.id)]
        )
      } else {
        await refreshProducts(false)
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
        title: 'Gagal Memproses Gambar / Produk',
        text: err instanceof Error ? err.message : 'Gagal menyimpan produk.',
        background: '#0f172a',
        color: '#f8fafc',
        confirmButtonColor: '#00BAA8',
      })
    } finally {
      setSubmitting(false)
    }
  }

  async function handleDelete(product: ProductRow) {
    const confirm = await Swal.fire({
      icon: 'warning',
      title: 'Hapus Produk?',
      html: `Produk <strong>${product.name}</strong> dan gambarnya di Storage akan dihapus.`,
      showCancelButton: true,
      confirmButtonText: 'Ya, Hapus',
      cancelButtonText: 'Batal',
      background: '#0f172a',
      color: '#f8fafc',
      confirmButtonColor: '#e11d48',
      cancelButtonColor: '#334155',
    })

    if (!confirm.isConfirmed) return

    setDeletingId(product.id)
    try {
      const res = await deleteProductAction(product.id)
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

      setProducts((prev) => prev.filter((item) => item.id !== product.id))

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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 shrink-0">
        <div>
          <span className="text-xs font-mono text-teal-400 uppercase tracking-wider">
            {isSuperadmin ? 'Role: superadmin' : 'Role: admin'}
          </span>
          <h1 className="text-xl sm:text-2xl font-bold text-white mt-0.5">
            Manajemen Produk
          </h1>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          suppressHydrationWarning
          className="w-full sm:w-auto bg-teal-500 hover:bg-teal-400 text-slate-950 font-semibold px-4 py-2.5 rounded-xl text-sm transition-colors cursor-pointer text-center shrink-0"
        >
          + Tambah Produk Baru
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 shrink-0">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 sm:p-4">
          <p className="text-xs text-slate-500 font-medium">Total Produk</p>
          <p className="text-xl sm:text-2xl font-bold text-white mt-1">
            {totalProducts}
          </p>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 sm:p-4">
          <p className="text-xs text-slate-500 font-medium">Stock Tersedia</p>
          <p className="text-xl sm:text-2xl font-bold text-emerald-400 mt-1">
            {availableCount}
          </p>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 sm:p-4">
          <p className="text-xs text-slate-500 font-medium">
            Stock Tidak Tersedia
          </p>
          <p className="text-xl sm:text-2xl font-bold text-rose-400 mt-1">
            {unavailableCount}
          </p>
        </div>
      </div>

      <div className="flex-1 min-h-0 bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden flex flex-col">
        <div className="p-3.5 sm:p-4 border-b border-slate-800 space-y-3 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <h2 className="text-base font-semibold text-white truncate">
                Daftar Inventaris
              </h2>
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-mono bg-teal-500/10 text-teal-300 border border-teal-500/20 shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-teal-400 animate-pulse" />
                Realtime
              </span>
            </div>

            <button
              type="button"
              onClick={() => void refreshProducts(true)}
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
                onClick={() => setStockFilter('all')}
                suppressHydrationWarning
                className={`px-2 py-2 sm:px-3 rounded-lg font-medium text-center transition-colors cursor-pointer leading-tight ${
                  stockFilter === 'all'
                    ? 'bg-teal-500 text-slate-950 font-semibold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Semua ({totalProducts})
              </button>
              <button
                type="button"
                onClick={() => setStockFilter('available')}
                suppressHydrationWarning
                className={`px-2 py-2 sm:px-3 rounded-lg font-medium text-center transition-colors cursor-pointer leading-tight ${
                  stockFilter === 'available'
                    ? 'bg-emerald-500 text-slate-950 font-semibold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Tersedia ({availableCount})
              </button>
              <button
                type="button"
                onClick={() => setStockFilter('unavailable')}
                suppressHydrationWarning
                className={`px-2 py-2 sm:px-3 rounded-lg font-medium text-center transition-colors cursor-pointer leading-tight ${
                  stockFilter === 'unavailable'
                    ? 'bg-rose-500 text-white font-semibold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Habis ({unavailableCount})
              </button>
            </div>

            <div className="flex items-center gap-2 w-full lg:w-72">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama atau kategori..."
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
            {paginatedProducts.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-500">
                {normalizedQuery
                  ? `Tidak ada produk dengan kata kunci "${searchQuery}".`
                  : 'Tidak ada produk sesuai filter stok yang dipilih.'}
              </div>
            ) : (
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-3.5 sm:gap-4">
                {paginatedProducts.map((product) => {
                  const available = isProductAvailable(product)
                  return (
                    <div
                      key={product.id}
                      className="bg-slate-950/80 hover:bg-slate-950 border border-slate-800 rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-4 transition-colors"
                    >
                      <div className="flex flex-col sm:flex-row items-start gap-3.5 sm:gap-4">
                        {product.image_url ? (
                          <img
                            src={product.image_url}
                            alt={product.name}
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
                              {product.name}
                            </h3>
                            {available ? (
                              <span className="shrink-0 inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                                Stock Tersedia
                              </span>
                            ) : (
                              <span className="shrink-0 inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-500/15 text-rose-400 border border-rose-500/30">
                                Stock Tidak Tersedia
                              </span>
                            )}
                          </div>

                          {product.category && (
                            <div className="mt-1.5">
                              <span className="inline-block px-2 py-0.5 rounded-md text-[11px] font-mono bg-teal-500/10 text-teal-300 border border-teal-500/20">
                                {product.category}
                              </span>
                            </div>
                          )}

                          <p className="text-sm text-slate-300 line-clamp-3 mt-1.5 leading-relaxed">
                            {product.description || 'Tidak ada deskripsi'}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-800/80">
                        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
                          <span className="font-mono text-sm sm:text-base text-teal-400 font-bold">
                            Rp {product.price.toLocaleString('id-ID')}
                          </span>
                          <span className="font-mono text-xs sm:text-sm text-slate-200 bg-slate-900 border border-slate-800 px-2.5 py-1 rounded-lg">
                            Stok: <strong>{Number(product.stock ?? 0)}</strong>
                          </span>
                          <span
                            className="text-xs sm:text-sm text-slate-400 font-mono"
                            suppressHydrationWarning
                          >
                            {formatDateSafe(product.created_at, isMounted)}
                          </span>
                        </div>

                        <div className="flex items-center gap-2 ml-auto">
                          <button
                            type="button"
                            onClick={() => openEditModal(product)}
                            suppressHydrationWarning
                            className="px-4 py-2 rounded-xl text-sm font-semibold bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 transition-colors cursor-pointer"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            disabled={deletingId === product.id}
                            onClick={() => void handleDelete(product)}
                            suppressHydrationWarning
                            className="px-4 py-2 rounded-xl text-sm font-semibold bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 transition-colors cursor-pointer disabled:opacity-40"
                          >
                            {deletingId === product.id
                              ? 'Menghapus...'
                              : 'Delete'}
                          </button>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {filteredProducts.length > 0 && (
            <div className="mt-3.5 pt-3.5 border-t border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-400 shrink-0">
              <span className="font-mono">
                Menampilkan {startIndex + 1}–
                {Math.min(startIndex + PAGE_SIZE, filteredProducts.length)} dari{' '}
                {filteredProducts.length} produk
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
                {editingProduct ? 'Edit Produk' : 'Tambah Produk Baru'}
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
                  Nama Produk *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Contoh: Hoodie Vintage Oversize"
                  suppressHydrationWarning
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-teal-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Harga (Rp) *
                  </label>
                  <input
                    type="number"
                    required
                    min={0}
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    placeholder="150000"
                    suppressHydrationWarning
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-teal-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Stok *
                  </label>
                  <input
                    type="number"
                    required
                    min={0}
                    value={stock}
                    onChange={(e) => handleStockChange(e.target.value)}
                    suppressHydrationWarning
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-teal-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Kategori
                </label>
                <input
                  type="text"
                  list="product-category-suggestions"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  placeholder="Contoh: Apparel, Elektronik, Aksesoris"
                  suppressHydrationWarning
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-teal-500"
                />
                <datalist id="product-category-suggestions">
                  {categorySuggestions.map((cat) => (
                    <option key={cat} value={cat} />
                  ))}
                </datalist>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Deskripsi
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Detail singkat produk..."
                  suppressHydrationWarning
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-teal-500"
                />
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs text-slate-300">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isAvailable}
                    disabled={(Number(stock) || 0) <= 0}
                    onChange={(e) => setIsAvailable(e.target.checked)}
                    className="rounded border-slate-700 bg-slate-950 text-teal-500 focus:ring-teal-500"
                  />
                  <span>Tersedia (Available)</span>
                </label>

                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="rounded border-slate-700 bg-slate-950 text-teal-500 focus:ring-teal-500"
                  />
                  <span>Aktif Ditampilkan</span>
                </label>
              </div>

              <div className="space-y-2.5 pt-1">
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-xs font-medium text-slate-300">
                    Gambar Produk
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

                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => void handleFileChange(e)}
                  suppressHydrationWarning
                  className="block w-full text-xs text-slate-400 file:mr-3 file:py-2 file:px-3.5 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-slate-800 file:text-slate-200 hover:file:bg-slate-700 cursor-pointer"
                />

                {previewUrl && (
                  <img
                    src={previewUrl}
                    alt="Preview produk"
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
                    : editingProduct
                    ? 'Simpan Perubahan'
                    : 'Simpan Produk'}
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