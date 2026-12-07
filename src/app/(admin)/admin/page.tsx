import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import {
  getDeviceSessionId,
  SESSION_MAX_AGE_MS,
} from '@/lib/auth/session-guard'
import { SessionHeartbeat } from '@/components/admin/SessionHeartbeat'
import { AdminThemeSync } from '@/components/admin/AdminThemeSync'
import { AdminSidebar } from '@/components/admin/AdminSidebar'
import { ProductManagerClient } from '@/components/admin/ProductManagerClient'
import type { ProductRow } from '@/lib/product-constants'

async function getAllProducts(): Promise<ProductRow[]> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('products')
    .select('*')
    .order('created_at', { ascending: false })

  if (error) {
    console.error('Error fetching admin products:', error.message)
    return []
  }

  return (data ?? []) as ProductRow[]
}

export default async function AdminDashboardPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/admin/login')
  }

  const { data: account } = await supabase
    .from('admin_accounts')
    .select('role, full_name, email, is_active, active_session_id, updated_at')
    .eq('id', user.id)
    .single()

  const deviceSessionId = await getDeviceSessionId()
  const sessionStartTime = account?.updated_at
    ? new Date(account.updated_at).getTime()
    : 0
  const isExpired =
    sessionStartTime > 0 && Date.now() - sessionStartTime >= SESSION_MAX_AGE_MS

  if (
    !account ||
    !account.is_active ||
    !deviceSessionId ||
    isExpired ||
    account.active_session_id !== deviceSessionId
  ) {
    redirect('/admin/login')
  }

  const displayName = account.full_name?.trim() || account.email
  const isSuperadmin = account.role === 'superadmin'
  const products = await getAllProducts()

  return (
    <div className="min-h-dvh lg:h-dvh lg:overflow-hidden bg-slate-950 text-slate-100 lg:flex">
      <SessionHeartbeat />
      <AdminThemeSync />

      <AdminSidebar
        role={account.role}
        displayName={displayName}
        email={account.email}
      />

      <main className="flex-1 min-w-0 min-h-0 p-3.5 sm:p-5 lg:p-6 flex flex-col lg:overflow-hidden">
        <ProductManagerClient
          initialProducts={products}
          isSuperadmin={isSuperadmin}
        />
      </main>
    </div>
  )
}