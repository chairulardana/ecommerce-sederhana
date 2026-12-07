import { createClient } from '@/lib/supabase/server'
import {
  ProductCatalogGrid,
  type CatalogProductItem,
} from '@/components/public/ProductCatalogGrid'

export const dynamic = 'force-dynamic'

async function getProducts(): Promise<CatalogProductItem[]> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('products')
    .select(
      'id, name, price, description, category, stock, is_available, image_url, is_active'
    )
    .eq('is_active', true)
    .order('created_at', { ascending: false })

  if (error) {
    console.error('Gagal fetch products:', error.message)
    return []
  }

  return (data ?? []) as CatalogProductItem[]
}

export default async function KatalogProdukPage() {
  const products = await getProducts()
  return <ProductCatalogGrid products={products} />
}