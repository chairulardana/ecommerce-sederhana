'use client'

import React, { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'

const PROMO_BUCKET = 'promo-images'

async function toWebpFile(
  file: File,
  maxWidth = 1200,
  quality = 0.8
): Promise<File> {
  if (typeof window === 'undefined') return file

  const bitmap = await createImageBitmap(file)
  const scale = bitmap.width > maxWidth ? maxWidth / bitmap.width : 1
  const width = Math.round(bitmap.width * scale)
  const height = Math.round(bitmap.height * scale)

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height

  const ctx = canvas.getContext('2d')
  if (!ctx) {
    bitmap.close()
    return file
  }

  ctx.drawImage(bitmap, 0, 0, width, height)
  bitmap.close()

  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, 'image/webp', quality)
  })

  if (!blob) return file

  const baseName = file.name.replace(/\.[^/.]+$/, '') || 'promo'
  return new File([blob], `${baseName}.webp`, { type: 'image/webp' })
}

export function AddPromoForm() {
  const router = useRouter()
  const supabase = createClient()

  const [title, setTitle] = useState('')
  const [discountText, setDiscountText] = useState('')
  const [description, setDescription] = useState('')
  const [imageUrl, setImageUrl] = useState('')
  const [imageFile, setImageFile] = useState<File | null>(null)
  const [isActive, setIsActive] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [message, setMessage] = useState<{
    type: 'success' | 'error'
    text: string
  } | null>(null)

  async function uploadPromoImage(): Promise<string | null> {
    if (!imageFile) {
      return imageUrl.trim() ? imageUrl.trim() : null
    }

    const webpFile = await toWebpFile(imageFile, 1200, 0.8)
    const fileName = `${Date.now()}-${Math.random()
      .toString(36)
      .slice(2, 8)}.webp`
    const filePath = `promos/${fileName}`

    const { error: uploadError } = await supabase.storage
      .from(PROMO_BUCKET)
      .upload(filePath, webpFile, {
        contentType: 'image/webp',
        cacheControl: '3600',
        upsert: false,
      })

    if (uploadError) {
      throw new Error(`Upload gambar gagal: ${uploadError.message}`)
    }

    const { data } = supabase.storage.from(PROMO_BUCKET).getPublicUrl(filePath)
    return data.publicUrl
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setMessage(null)

    if (!title.trim()) {
      setMessage({ type: 'error', text: 'Judul promo wajib diisi.' })
      return
    }

    setSubmitting(true)
    try {
      const uploadedUrl = await uploadPromoImage()

      const { error } = await supabase.from('promos').insert({
        title: title.trim(),
        discount_text: discountText.trim() || null,
        description: description.trim() || null,
        image_url: uploadedUrl,
        is_active: isActive,
      })

      if (error) {
        throw new Error(error.message)
      }

      setTitle('')
      setDiscountText('')
      setDescription('')
      setImageUrl('')
      setImageFile(null)
      setIsActive(true)
      setMessage({ type: 'success', text: 'Promo berhasil ditambahkan.' })
      router.refresh()
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal menambahkan promo.'
      setMessage({ type: 'error', text: msg })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-slate-900 border border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4 max-w-2xl"
    >
      <div className="space-y-1">
        <h2 className="text-base sm:text-lg font-bold text-white">
          Tambah Promo Baru
        </h2>
        <p className="text-xs text-slate-400">
          Gambar otomatis dikompres ke WebP sebelum diunggah.
        </p>
      </div>

      {message && (
        <div
          className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-medium border ${
            message.type === 'success'
              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
              : 'bg-rose-500/15 text-rose-300 border-rose-500/40'
          }`}
        >
          {message.text}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-slate-300">
            Judul Promo *
          </label>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Contoh: Diskon Akhir Bulan"
            className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-teal-500"
          />
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-slate-300">
            Label Diskon / Potongan
          </label>
          <input
            type="text"
            value={discountText}
            onChange={(e) => setDiscountText(e.target.value)}
            placeholder="Contoh: Diskon 20%"
            className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-teal-500"
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <label className="block text-xs font-semibold text-slate-300">
          Deskripsi Promo
        </label>
        <textarea
          rows={3}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Detail promo..."
          className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-teal-500 resize-none"
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-slate-300">
            Gambar Promo (Auto WebP)
          </label>
          <input
            type="file"
            accept="image/*"
            onChange={(e) => setImageFile(e.target.files?.[0] ?? null)}
            className="w-full text-xs text-slate-300 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border file:border-slate-700 file:text-xs file:font-semibold file:bg-slate-800 file:text-teal-300 hover:file:bg-slate-700 cursor-pointer"
          />
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-slate-300">
            Atau URL Gambar (Opsional)
          </label>
          <input
            type="url"
            value={imageUrl}
            onChange={(e) => setImageUrl(e.target.value)}
            placeholder="https://..."
            className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-teal-500"
          />
        </div>
      </div>

      <label className="inline-flex items-center gap-2.5 cursor-pointer select-none pt-1">
        <input
          type="checkbox"
          checked={isActive}
          onChange={(e) => setIsActive(e.target.checked)}
          className="w-4 h-4 rounded accent-teal-500 cursor-pointer"
        />
        <span className="text-xs sm:text-sm text-slate-200">
          Aktifkan promo
        </span>
      </label>

      <div className="pt-2">
        <button
          type="submit"
          disabled={submitting}
          className="px-5 py-2.5 rounded-xl text-sm font-semibold bg-teal-500 hover:bg-teal-400 text-slate-950 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {submitting ? 'Menyimpan...' : 'Simpan Promo'}
        </button>
      </div>
    </form>
  )
}