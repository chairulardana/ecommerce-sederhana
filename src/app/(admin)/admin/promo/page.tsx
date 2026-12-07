import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import {
  getDeviceSessionId,
  SESSION_MAX_AGE_MS,
} from '@/lib/auth/session-guard'
import { SessionHeartbeat } from '@/components/admin/SessionHeartbeat'
import { AdminThemeSync } from '@/components/admin/AdminThemeSync'
import { AdminSidebar } from '@/components/admin/AdminSidebar'
import { PromoManagerClient } from '@/components/admin/PromoManager'
import { getPromosAction } from '@/app/(admin)/admin/promo-actions'

export const dynamic = 'force-dynamic'

export default async function AdminPromoPage() {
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
  const promosRes = await getPromosAction()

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
        <PromoManagerClient
          initialPromos={promosRes.data}
          isSuperadmin={isSuperadmin}
        />
      </main>
    </div>
  )
}