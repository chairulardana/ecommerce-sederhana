'use client'

import { useEffect } from 'react'

const THEME_STORAGE_KEY = 'admin_ui_theme'

export function AdminThemeSync() {
  useEffect(() => {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY)
    const activeTheme = saved === 'light' ? 'light' : 'dark'
    document.documentElement.setAttribute('data-theme', activeTheme)
  }, [])

  return null
}