'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import {
  PRODUCT_BUCKET,
  type CreateProductInput as BaseCreateProductInput,
  type ProductRow as BaseProductRow,
  type UpdateProductInput as BaseUpdateProductInput,
} from '@/lib/product-constants'

export type ProductRow = BaseProductRow & {
  category?: string | null
}

export type CreateProductInput = BaseCreateProductInput & {
  category?: string | null
}

export type UpdateProductInput = BaseUpdateProductInput & {
  category?: string | null
}

function normalizeCategory(rawCategory?: string | null): string | null {
  const trimmed = rawCategory?.trim()
  return trimmed ? trimmed : null
}

async function verifyAdminSession() {
  const supabase = await createClient()
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !user) {
    return {
      ok: false as const,
      message: 'Sesi tidak ditemukan. Silakan login ulang.',
      supabase,
    }
  }

  const { data: profile, error: profileError } = await supabase
    .from('admin_accounts')
    .select('id, role, is_active')
    .eq('id', user.id)
    .single()

  if (profileError || !profile) {
    return {
      ok: false as const,
      message: 'Profil admin tidak ditemukan.',
      supabase,
    }
  }

  if (!profile.is_active) {
    return {
      ok: false as const,
      message: 'Akun admin Anda sedang dinonaktifkan.',
      supabase,
    }
  }

  if (!['admin', 'superadmin'].includes(profile.role)) {
    return {
      ok: false as const,
      message: 'Akses ditolak.',
      supabase,
    }
  }

  return { ok: true as const, supabase, user }
}

function normalizeStockAndAvailability(rawStock: number, rawAvailable: boolean) {
  const stock = Number.isFinite(rawStock) ? Math.max(0, Math.floor(rawStock)) : 0
  const isAvailable = stock <= 0 ? false : Boolean(rawAvailable)
  return { stock, isAvailable }
}

function extractStoragePathFromPublicUrl(publicUrl: string | null): string | null {
  if (!publicUrl) return null
  try {
    const url = new URL(publicUrl)
    const marker = `/storage/v1/object/public/${PRODUCT_BUCKET}/`
    const idx = url.pathname.indexOf(marker)
    if (idx === -1) return null
    return decodeURIComponent(url.pathname.slice(idx + marker.length))
  } catch {
    return null
  }
}

export async function getProductsAction(): Promise<
  { ok: true; data: ProductRow[] } | { ok: false; message: string }
> {
  const auth = await verifyAdminSession()
  if (!auth.ok) {
    return { ok: false, message: auth.message }
  }

  const { data, error } = await auth.supabase
    .from('products')
    .select('*')
    .order('created_at', { ascending: false })

  if (error) {
    return { ok: false, message: `Gagal memuat produk: ${error.message}` }
  }

  return { ok: true, data: (data ?? []) as ProductRow[] }
}

export async function createProductAction(
  input: CreateProductInput
): Promise<
  { ok: true; message: string; data?: ProductRow } | { ok: false; message: string }
> {
  const auth = await verifyAdminSession()
  if (!auth.ok) {
    return { ok: false, message: auth.message }
  }

  const trimmedName = input.name.trim()
  if (!trimmedName) {
    return { ok: false, message: 'Nama produk wajib diisi.' }
  }

  const numericPrice = Number(input.price)
  if (!Number.isFinite(numericPrice) || numericPrice < 0) {
    return { ok: false, message: 'Harga produk tidak valid.' }
  }

  const { stock, isAvailable } = normalizeStockAndAvailability(
    Number(input.stock),
    input.isAvailable
  )

  const { data, error } = await auth.supabase
    .from('products')
    .insert({
      name: trimmedName,
      price: numericPrice,
      category: normalizeCategory(input.category),
      description: input.description?.trim() ? input.description.trim() : null,
      stock,
      is_available: isAvailable,
      image_url: input.imageUrl ?? null,
      is_active: Boolean(input.isActive),
    })
    .select('*')
    .single()

  if (error) {
    return { ok: false, message: `Gagal menambah produk: ${error.message}` }
  }

  revalidatePath('/admin')
  revalidatePath('/admin/products')
  revalidatePath('/')

  return {
    ok: true,
    message: 'Produk berhasil ditambahkan.',
    data: data as ProductRow,
  }
}

export async function updateProductAction(
  input: UpdateProductInput
): Promise<
  { ok: true; message: string; data?: ProductRow } | { ok: false; message: string }
> {
  const auth = await verifyAdminSession()
  if (!auth.ok) {
    return { ok: false, message: auth.message }
  }

  if (!input.id) {
    return { ok: false, message: 'ID produk tidak ditemukan.' }
  }

  const trimmedName = input.name.trim()
  if (!trimmedName) {
    return { ok: false, message: 'Nama produk wajib diisi.' }
  }

  const numericPrice = Number(input.price)
  if (!Number.isFinite(numericPrice) || numericPrice < 0) {
    return { ok: false, message: 'Harga produk tidak valid.' }
  }

  const { stock, isAvailable } = normalizeStockAndAvailability(
    Number(input.stock),
    input.isAvailable
  )

  const { data: existing, error: fetchError } = await auth.supabase
    .from('products')
    .select('id, image_url')
    .eq('id', input.id)
    .single()

  if (fetchError || !existing) {
    return { ok: false, message: 'Produk tidak ditemukan di database.' }
  }

  const nextImageUrl = input.imageUrl ?? null

  const { data, error } = await auth.supabase
    .from('products')
    .update({
      name: trimmedName,
      price: numericPrice,
      category: normalizeCategory(input.category),
      description: input.description?.trim() ? input.description.trim() : null,
      stock,
      is_available: isAvailable,
      image_url: nextImageUrl,
      is_active: Boolean(input.isActive),
    })
    .eq('id', input.id)
    .select('*')
    .single()

  if (error) {
    return { ok: false, message: `Gagal memperbarui produk: ${error.message}` }
  }

  if (existing.image_url && existing.image_url !== nextImageUrl) {
    const oldPath = extractStoragePathFromPublicUrl(existing.image_url)
    if (oldPath) {
      await auth.supabase.storage.from(PRODUCT_BUCKET).remove([oldPath])
    }
  }

  revalidatePath('/admin')
  revalidatePath('/admin/products')
  revalidatePath('/')

  return {
    ok: true,
    message: 'Produk berhasil diperbarui.',
    data: data as ProductRow,
  }
}

export async function deleteProductAction(
  id: string
): Promise<{ ok: true; message: string } | { ok: false; message: string }> {
  const auth = await verifyAdminSession()
  if (!auth.ok) {
    return { ok: false, message: auth.message }
  }

  if (!id) {
    return { ok: false, message: 'ID produk tidak valid.' }
  }

  const { data: existing, error: fetchError } = await auth.supabase
    .from('products')
    .select('id, image_url')
    .eq('id', id)
    .single()

  if (fetchError || !existing) {
    return { ok: false, message: 'Produk tidak ditemukan.' }
  }

  const { error: deleteError } = await auth.supabase
    .from('products')
    .delete()
    .eq('id', id)

  if (deleteError) {
    return { ok: false, message: `Gagal menghapus produk: ${deleteError.message}` }
  }

  if (existing.image_url) {
    const storagePath = extractStoragePathFromPublicUrl(existing.image_url)
    if (storagePath) {
      await auth.supabase.storage.from(PRODUCT_BUCKET).remove([storagePath])
    }
  }

  revalidatePath('/admin')
  revalidatePath('/admin/products')
  revalidatePath('/')

  return { ok: true, message: 'Produk berhasil dihapus.' }
}