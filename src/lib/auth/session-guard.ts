import { cookies } from 'next/headers'

export const DEVICE_SESSION_COOKIE = 'admin_device_session_id'
export const SESSION_MAX_AGE_MS = 1000 * 60 * 60 * 24 * 7 // 7 hari

export async function getDeviceSessionId(): Promise<string | null> {
  const cookieStore = await cookies()
  const value = cookieStore.get(DEVICE_SESSION_COOKIE)?.value?.trim()
  return value || null
}

export async function setDeviceSessionId(sessionId: string): Promise<void> {
  const cookieStore = await cookies()
  cookieStore.set(DEVICE_SESSION_COOKIE, sessionId, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: Math.floor(SESSION_MAX_AGE_MS / 1000),
  })
}

export async function clearDeviceSessionId(): Promise<void> {
  const cookieStore = await cookies()
  cookieStore.delete(DEVICE_SESSION_COOKIE)
}