import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import {
  getDeviceSessionId,
  SESSION_MAX_AGE_MS,
} from '@/lib/auth/session-guard'
import { SessionHeartbeat } from '@/components/admin/SessionHeartbeat'
import { AdminThemeSync } from '@/components/admin/AdminThemeSync'
import { AdminSidebar } from '@/components/admin/AdminSidebar'
import { AddAdminModal } from '@/components/admin/AddAdminModal'
import {
  getAdminAccountsAction,
  type AdminAccountRow,
} from '@/app/(admin)/admin/actions'
import { AdminListClient } from '@/components/admin/AdminListClient'

export default async function ManageAdminsPage() {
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

  if (account.role !== 'superadmin') {
    redirect('/admin')
  }

  const listResult = await getAdminAccountsAction()
  const admins: AdminAccountRow[] = listResult.ok ? listResult.data : []
  const displayName = account.full_name?.trim() || account.email
  const activeCount = admins.filter((a) => a.is_active).length

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 lg:h-screen lg:overflow-hidden lg:flex">
      <SessionHeartbeat />
      <AdminThemeSync />

      <AdminSidebar
        role={account.role}
        displayName={displayName}
        email={account.email}
      />

      <main className="flex-1 min-w-0 min-h-0 p-4 sm:p-6 flex flex-col gap-5 sm:gap-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 shrink-0">
          <div>
            <span className="text-xs font-mono text-teal-400 uppercase tracking-wider">
              Superadmin Only
            </span>
            <h1 className="text-2xl font-bold text-white mt-0.5">
              Kelola Admin
            </h1>
            <p className="text-sm text-slate-400">
              Tambah akun admin baru dan atur status aktif/nonaktif akun.
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <AddAdminModal />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 shrink-0">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
            <p className="text-xs text-slate-500 font-medium">Total Admin</p>
            <p className="text-2xl font-bold text-white mt-1">
              {admins.length}
            </p>
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
            <p className="text-xs text-slate-500 font-medium">Akun Aktif</p>
            <p className="text-2xl font-bold text-teal-400 mt-1">
              {activeCount}
            </p>
          </div>
        </div>

        <div className="flex-1 min-h-0 max-h-[58dvh] lg:max-h-none overflow-y-auto overscroll-contain pr-0.5 sm:pr-1 rounded-2xl">
          <AdminListClient initialAdmins={admins} currentUserId={user.id} />
        </div>
      </main>
    </div>
  )
}