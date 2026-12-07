'use server'

import { cookies } from 'next/headers'
import { revalidatePath } from 'next/cache'
import { createClient as createServerSupabase } from '@/lib/supabase/server'
import { createClient as createAdminSupabase } from '@supabase/supabase-js'
import {
  getDeviceSessionId,
  SESSION_MAX_AGE_MS,
} from '@/lib/auth/session-guard'

export interface AdminAccountRow {
  id: string
  email: string
  full_name: string | null
  role: 'admin' | 'superadmin'
  is_active: boolean
  active_session_id: string | null
  last_seen_at: string | null
  created_at: string
}

const DEVICE_SESSION_COOKIE = 'admin_device_session_id'
const ONLINE_WINDOW_MS = 2 * 60 * 1000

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

async function setDeviceSessionCookie(sessionId: string) {
  const cookieStore = await cookies()
  cookieStore.set(DEVICE_SESSION_COOKIE, sessionId, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: Math.floor(SESSION_MAX_AGE_MS / 1000),
  })
}

async function clearDeviceSessionCookie() {
  const cookieStore = await cookies()
  cookieStore.delete(DEVICE_SESSION_COOKIE)
}

async function verifySuperadmin() {
  const supabase = await createServerSupabase()
  const adminDb = getServiceClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return {
      ok: false as const,
      message: 'Sesi tidak ditemukan.',
      adminDb,
      userId: null,
    }
  }

  const { data: account } = await adminDb
    .from('admin_accounts')
    .select('id, role, is_active, active_session_id, updated_at')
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
    return {
      ok: false as const,
      message: 'Sesi tidak valid atau kadaluarsa.',
      adminDb,
      userId: null,
    }
  }

  if (account.role !== 'superadmin') {
    return {
      ok: false as const,
      message: 'Akses ditolak: khusus superadmin.',
      adminDb,
      userId: null,
    }
  }

  return { ok: true as const, adminDb, userId: user.id }
}

export async function loginAdminAction(
  emailInput: string,
  password: string
): Promise<{ ok: boolean; message?: string }> {
  const supabase = await createServerSupabase()
  const adminDb = getServiceClient()

  const email = emailInput.trim().toLowerCase()
  if (!email || !password) {
    return { ok: false, message: 'Email dan password wajib diisi.' }
  }

  const { data: authData, error: signInError } =
    await supabase.auth.signInWithPassword({
      email,
      password,
    })

  if (signInError || !authData.user) {
    return {
      ok: false,
      message: signInError?.message || 'Email atau password salah.',
    }
  }

  const { data: account, error: accountError } = await adminDb
    .from('admin_accounts')
    .select('id, role, is_active, active_session_id, last_seen_at')
    .eq('id', authData.user.id)
    .single()

  if (accountError || !account) {
    await supabase.auth.signOut()
    return { ok: false, message: 'Akun admin tidak terdaftar.' }
  }

  if (!account.is_active) {
    await supabase.auth.signOut()
    return { ok: false, message: 'Akun admin Anda sedang dinonaktifkan.' }
  }

  if (!['admin', 'superadmin'].includes(account.role)) {
    await supabase.auth.signOut()
    return { ok: false, message: 'Akses ditolak.' }
  }

  const currentDeviceSessionId = await getDeviceSessionId()
  const isSameDevice =
    Boolean(currentDeviceSessionId) &&
    account.active_session_id === currentDeviceSessionId

  const lastSeenMs = account.last_seen_at
    ? new Date(account.last_seen_at).getTime()
    : 0
  const isStillOnlineElsewhere =
    !isSameDevice &&
    Boolean(account.active_session_id) &&
    Number.isFinite(lastSeenMs) &&
    Date.now() - lastSeenMs < ONLINE_WINDOW_MS

  if (isStillOnlineElsewhere) {
    await supabase.auth.signOut()
    return {
      ok: false,
      message: 'akun anda sedang online di device lain',
    }
  }

  const newSessionId =
    isSameDevice && currentDeviceSessionId
      ? currentDeviceSessionId
      : crypto.randomUUID()
  const nowIso = new Date().toISOString()

  const { error: updateError } = await adminDb
    .from('admin_accounts')
    .update({
      active_session_id: newSessionId,
      last_seen_at: nowIso,
      updated_at: nowIso,
    })
    .eq('id', authData.user.id)

  if (updateError) {
    return { ok: false, message: `Gagal mengaktifkan sesi: ${updateError.message}` }
  }

  await setDeviceSessionCookie(newSessionId)

  revalidatePath('/admin')
  revalidatePath('/admin/login')
  return { ok: true, message: 'Login berhasil.' }
}

export async function logoutAdminAction(): Promise<{ ok: boolean }> {
  const supabase = await createServerSupabase()
  const adminDb = getServiceClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (user) {
    await adminDb
      .from('admin_accounts')
      .update({
        active_session_id: null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', user.id)
  }

  await supabase.auth.signOut()
  await clearDeviceSessionCookie()

  revalidatePath('/admin')
  revalidatePath('/admin/login')
  return { ok: true }
}

export async function getAdminAccountsAction(): Promise<{
  ok: boolean
  data: AdminAccountRow[]
  message?: string
}> {
  const auth = await verifySuperadmin()
  if (!auth.ok) {
    return { ok: false, data: [], message: auth.message }
  }

  const { data, error } = await auth.adminDb
    .from('admin_accounts')
    .select(
      'id, email, full_name, role, is_active, active_session_id, last_seen_at, created_at'
    )
    .order('created_at', { ascending: false })

  if (error) {
    return { ok: false, data: [], message: error.message }
  }

  return { ok: true, data: (data ?? []) as AdminAccountRow[] }
}

export async function createAdminAccountAction(input: {
  fullName: string
  email: string
  password: string
  role?: 'admin' | 'superadmin'
}) {
  const auth = await verifySuperadmin()
  if (!auth.ok) {
    return { ok: false, message: auth.message }
  }

  const email = input.email.trim().toLowerCase()
  const fullName = input.fullName.trim()
  const role = input.role === 'superadmin' ? 'superadmin' : 'admin'

  if (!email || !input.password || input.password.length < 6) {
    return {
      ok: false,
      message: 'Email wajib diisi dan password minimal 6 karakter.',
    }
  }

  const { data: createdAuth, error: authError } =
    await auth.adminDb.auth.admin.createUser({
      email,
      password: input.password,
      email_confirm: true,
      user_metadata: { full_name: fullName, role },
    })

  if (authError || !createdAuth.user) {
    return {
      ok: false,
      message: authError?.message || 'Gagal membuat akun Auth.',
    }
  }

  const nowIso = new Date().toISOString()

  const { error: dbError } = await auth.adminDb
    .from('admin_accounts')
    .upsert(
      {
        id: createdAuth.user.id,
        email,
        full_name: fullName || null,
        role,
        is_active: true,
        active_session_id: null,
        last_seen_at: null,
        updated_at: nowIso,
      },
      { onConflict: 'id' }
    )

  if (dbError) {
    await auth.adminDb.auth.admin.deleteUser(createdAuth.user.id)
    return {
      ok: false,
      message: `Gagal menyimpan profil admin: ${dbError.message}`,
    }
  }

  revalidatePath('/admin/admins')
  return { ok: true, message: 'Akun admin berhasil ditambahkan.' }
}

export async function toggleAdminActiveAction(
  targetId: string,
  nextActive: boolean
) {
  const auth = await verifySuperadmin()
  if (!auth.ok) {
    return { ok: false, message: auth.message }
  }

  if (auth.userId === targetId && !nextActive) {
    return {
      ok: false,
      message: 'Tidak bisa menonaktifkan akun superadmin yang sedang dipakai.',
    }
  }

  const { error } = await auth.adminDb
    .from('admin_accounts')
    .update({
      is_active: nextActive,
      ...(nextActive ? {} : { active_session_id: null }),
      updated_at: new Date().toISOString(),
    })
    .eq('id', targetId)

  if (error) {
    return { ok: false, message: error.message }
  }

  revalidatePath('/admin/admins')
  return {
    ok: true,
    message: nextActive ? 'Akun diaktifkan.' : 'Akun dinonaktifkan.',
  }
}

export async function deleteAdminAccountAction(targetId: string) {
  const auth = await verifySuperadmin()
  if (!auth.ok) {
    return { ok: false, message: auth.message }
  }

  if (auth.userId === targetId) {
    return {
      ok: false,
      message: 'Tidak bisa menghapus akun superadmin yang sedang dipakai.',
    }
  }

  const { error: dbError } = await auth.adminDb
    .from('admin_accounts')
    .delete()
    .eq('id', targetId)

  if (dbError) {
    return {
      ok: false,
      message: `Gagal menghapus profil admin: ${dbError.message}`,
    }
  }

  const { error: authError } = await auth.adminDb.auth.admin.deleteUser(
    targetId
  )

  if (authError) {
    return {
      ok: false,
      message: `Profil terhapus, tapi gagal hapus akun Auth: ${authError.message}`,
    }
  }

  revalidatePath('/admin/admins')
  return { ok: true, message: 'Akun admin berhasil dihapus.' }
}