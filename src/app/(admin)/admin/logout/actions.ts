'use server'

import { cookies } from 'next/headers'
import { createClient as createServerSupabase } from '@/lib/supabase/server'
import { createClient as createAdminSupabase } from '@supabase/supabase-js'

const SESSION_COOKIE_NAME = 'admin_session_id'

function getServiceClient() {
  return createAdminSupabase(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    }
  )
}

export async function logoutAdminAction() {
  const supabase = await createServerSupabase()
  const adminDb = getServiceClient()
  const cookieStore = await cookies()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (user) {
    await adminDb
      .from('admin_accounts')
      .update({
        active_session_id: null,
        last_seen_at: null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', user.id)
  }

  await supabase.auth.signOut()
  cookieStore.delete(SESSION_COOKIE_NAME)

  return { ok: true }
}