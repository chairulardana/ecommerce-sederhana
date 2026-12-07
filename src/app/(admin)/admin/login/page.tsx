import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import {
  getDeviceSessionId,
  SESSION_MAX_AGE_MS,
} from '@/lib/auth/session-guard'
import { AdminLoginForm } from './AdminLoginForm'

export const dynamic = 'force-dynamic'

export default async function AdminLoginPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (user) {
    const { data: account } = await supabase
      .from('admin_accounts')
      .select('role, is_active, active_session_id, updated_at')
      .eq('id', user.id)
      .single()

    const deviceSessionId = await getDeviceSessionId()
    const sessionStartTime = account?.updated_at
      ? new Date(account.updated_at).getTime()
      : 0
    const isExpired =
      sessionStartTime > 0 && Date.now() - sessionStartTime >= SESSION_MAX_AGE_MS

    if (
      account &&
      account.is_active &&
      ['admin', 'superadmin'].includes(account.role) &&
      deviceSessionId &&
      !isExpired &&
      account.active_session_id === deviceSessionId
    ) {
      redirect('/admin')
    }
  }

  return <AdminLoginForm />
}