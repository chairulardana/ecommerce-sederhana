'use server'

import { cookies } from 'next/headers'
import { createClient as createServerSupabase } from '@/lib/supabase/server'
import { createClient as createAdminSupabase } from '@supabase/supabase-js'

const SESSION_COOKIE_NAME = 'admin_session_id'
const ACTIVE_WINDOW_MS = 2 * 60 * 1000 // 2 menit

function getServiceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!url || !serviceKey) {
    throw new Error(
      'Env NEXT_PUBLIC_SUPABASE_URL atau SUPABASE_SERVICE_ROLE_KEY belum terbaca di server.'
    )
  }

  return createAdminSupabase(url, serviceKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  })
}

export async function loginAdminAction(email: string, password: string) {
  try {
    const supabase = await createServerSupabase()
    const adminDb = getServiceClient()

    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    })

    if (error) {
      return { ok: false, message: `Auth error: ${error.message}` }
    }

    if (!data.user) {
      return { ok: false, message: 'User tidak ditemukan setelah login.' }
    }

    const { data: account, error: accountError } = await adminDb
      .from('admin_accounts')
      .select('id, email, role, is_active, active_session_id, last_seen_at')
      .eq('id', data.user.id)
      .single()

    if (accountError || !account || !account.is_active) {
      await supabase.auth.signOut()
      return {
        ok: false,
        message: accountError
          ? `DB error: ${accountError.message}`
          : 'Akun tidak aktif atau belum terdaftar di admin_accounts.',
      }
    }

    const now = Date.now()
    const lastSeenTime = account.last_seen_at
      ? new Date(account.last_seen_at).getTime()
      : 0
    const isCurrentlyOnline =
      Boolean(account.active_session_id) && now - lastSeenTime < ACTIVE_WINDOW_MS

    if (isCurrentlyOnline) {
      await supabase.auth.signOut()
      return {
        ok: false,
        message: 'akun anda sedang online di device lain',
      }
    }

    const newSessionId = crypto.randomUUID()
    const nowIso = new Date(now).toISOString()

    const { error: updateError } = await adminDb
      .from('admin_accounts')
      .update({
        active_session_id: newSessionId,
        last_seen_at: nowIso,
        updated_at: nowIso,
      })
      .eq('id', data.user.id)

    if (updateError) {
      await supabase.auth.signOut()
      return {
        ok: false,
        message: `Gagal update sesi: ${updateError.message}`,
      }
    }

    const cookieStore = await cookies()
    const isHttps = process.env.NODE_ENV === 'production'

    cookieStore.set(SESSION_COOKIE_NAME, newSessionId, {
      httpOnly: true,
      sameSite: 'lax',
      secure: isHttps,
      path: '/',
    })

    return { ok: true }
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : 'Terjadi error tak terduga saat login.'
    console.error('[loginAdminAction error]:', err)
    return { ok: false, message: msg }
  }
}

export async function touchAdminSessionAction() {
  try {
    const supabase = await createServerSupabase()
    const adminDb = getServiceClient()
    const cookieStore = await cookies()
    const deviceSessionId = cookieStore.get(SESSION_COOKIE_NAME)?.value

    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user || !deviceSessionId) {
      return { valid: false }
    }

    const { data: account } = await adminDb
      .from('admin_accounts')
      .select('is_active, active_session_id')
      .eq('id', user.id)
      .single()

    if (
      !account ||
      !account.is_active ||
      account.active_session_id !== deviceSessionId
    ) {
      await supabase.auth.signOut()
      cookieStore.delete(SESSION_COOKIE_NAME)
      return { valid: false }
    }

    await adminDb
      .from('admin_accounts')
      .update({ last_seen_at: new Date().toISOString() })
      .eq('id', user.id)

    return { valid: true }
  } catch (err) {
    console.error('[touchAdminSessionAction error]:', err)
    return { valid: false }
  }
}