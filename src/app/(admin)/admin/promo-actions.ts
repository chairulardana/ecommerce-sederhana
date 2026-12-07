'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'

export interface PromoRow {
  id: string
  title: string
  description: string | null
  discount_text: string | null
  image_url: string | null
  is_active: boolean
  created_at: string
}

export type PromoActionResult<T = PromoRow | null> =
  | { ok: true; message: string; data: T }
  | { ok: false; message: string; data?: T }

export async function getPromosAction(): Promise<{
  ok: boolean
  data: PromoRow[]
  message?: string
}> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('promos')
    .select('id, title, description, discount_text, image_url, is_active, created_at')
    .order('created_at', { ascending: false })

  if (error) {
    return { ok: false, data: [], message: error.message }
  }

  return { ok: true, data: (data ?? []) as PromoRow[] }
}

export async function createPromoAction(input: {
  title: string
  discountText?: string | null
  description?: string | null
  imageUrl?: string | null
  isActive: boolean
}): Promise<PromoActionResult<PromoRow>> {
  const trimmedTitle = input.title.trim()
  if (!trimmedTitle) {
    return { ok: false, message: 'Judul promo wajib diisi.' }
  }

  const supabase = await createClient()
  const { data, error } = await supabase
    .from('promos')
    .insert({
      title: trimmedTitle,
      discount_text: input.discountText?.trim() || null,
      description: input.description?.trim() || null,
      image_url: input.imageUrl?.trim() || null,
      is_active: Boolean(input.isActive),
    })
    .select('id, title, description, discount_text, image_url, is_active, created_at')
    .single()

  if (error) {
    return { ok: false, message: error.message }
  }

  revalidatePath('/admin/promo')
  revalidatePath('/promo')

  return {
    ok: true,
    message: 'Promo baru berhasil ditambahkan.',
    data: data as PromoRow,
  }
}

export async function updatePromoAction(input: {
  id: string
  title: string
  discountText?: string | null
  description?: string | null
  imageUrl?: string | null
  isActive: boolean
}): Promise<PromoActionResult<PromoRow>> {
  const trimmedTitle = input.title.trim()
  if (!trimmedTitle) {
    return { ok: false, message: 'Judul promo wajib diisi.' }
  }

  const supabase = await createClient()
  const { data, error } = await supabase
    .from('promos')
    .update({
      title: trimmedTitle,
      discount_text: input.discountText?.trim() || null,
      description: input.description?.trim() || null,
      image_url: input.imageUrl?.trim() || null,
      is_active: Boolean(input.isActive),
    })
    .eq('id', input.id)
    .select('id, title, description, discount_text, image_url, is_active, created_at')
    .single()

  if (error) {
    return { ok: false, message: error.message }
  }

  revalidatePath('/admin/promo')
  revalidatePath('/promo')

  return {
    ok: true,
    message: 'Promo berhasil diperbarui.',
    data: data as PromoRow,
  }
}

export async function deletePromoAction(
  id: string
): Promise<PromoActionResult<null>> {
  const supabase = await createClient()
  const { error } = await supabase.from('promos').delete().eq('id', id)

  if (error) {
    return { ok: false, message: error.message }
  }

  revalidatePath('/admin/promo')
  revalidatePath('/promo')

  return {
    ok: true,
    message: 'Promo berhasil dihapus.',
    data: null,
  }
}