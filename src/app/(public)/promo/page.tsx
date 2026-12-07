import { createClient } from '@/lib/supabase/server'
import {
  PromoCatalogGrid,
  type CatalogPromoItem,
} from '@/components/public/PromoCatalogClient'

export const dynamic = 'force-dynamic'

async function getPromos(): Promise<CatalogPromoItem[]> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('promos')
    .select('id, title, discount_text, description, image_url, is_active')
    .eq('is_active', true)
    .order('created_at', { ascending: false })

  if (error) {
    console.error('Gagal fetch promos:', error.message)
    return []
  }

  return (data ?? []) as CatalogPromoItem[]
}

export default async function PromoPage() {
  const promos = await getPromos()
  return <PromoCatalogGrid promos={promos} />
}