import { ref } from 'vue'

const SYNC_TOKEN_KEY = 'airi:sync:token'
const SYNC_USER_KEY = 'airi:sync:user'

// Only sync keys with these prefixes — everything else (browser, extensions, Workbox) is excluded
const AIRI_SYNC_PREFIXES = [
  'settings/',
  'airi-card',
  'artistry-',
  'mcp/',
  'onboarding/',
]

function isSyncableKey(key: string): boolean {
  if (key.startsWith('airi:sync:'))
    return false
  return AIRI_SYNC_PREFIXES.some(p => key.startsWith(p))
}

export interface SyncUser {
  telegram_id: number
  first_name: string
  username?: string
  photo_url?: string
}

export function useSettingsSync() {
  const isAuthenticated = ref(!!localStorage.getItem(SYNC_TOKEN_KEY))
  const isSyncing = ref(false)
  const syncError = ref<string | undefined>()
  const user = ref<SyncUser | undefined>(
    JSON.parse(localStorage.getItem(SYNC_USER_KEY) || 'null') ?? undefined,
  )

  function getToken() {
    return localStorage.getItem(SYNC_TOKEN_KEY)
  }

  function _bridgeAuthStore(token: string, syncUser: SyncUser) {
    // If auth/v1/token is already set for this same user, keep it.
    // loginWithWebApp() is called on every App mount and generates a new JWT
    // each time; overwriting the token would change the WS URL and force a
    // reconnect storm on every page load.
    const existingToken = localStorage.getItem('auth/v1/token')
    if (existingToken) {
      try {
        const existingUser = JSON.parse(localStorage.getItem('auth/v1/user') || 'null')
        if (existingUser?.id === String(syncUser.telegram_id))
          return
      }
      catch {}
    }
    const now = new Date().toISOString()
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
    localStorage.setItem('auth/v1/token', token)
    localStorage.setItem('auth/v1/user', JSON.stringify({
      id: String(syncUser.telegram_id),
      name: syncUser.first_name,
      email: '',
      emailVerified: false,
      image: syncUser.photo_url ?? null,
      createdAt: now,
      updatedAt: now,
    }))
    localStorage.setItem('auth/v1/session', JSON.stringify({
      id: 'tg-session',
      userId: String(syncUser.telegram_id),
      token,
      createdAt: now,
      updatedAt: now,
      expiresAt,
    }))
  }

  async function loginWithWebApp(): Promise<boolean> {
    const tg = (window as any).Telegram?.WebApp
    if (!tg?.initData)
      return false
    try {
      const res = await fetch('/api/auth/webapp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ init_data: tg.initData }),
      })
      if (!res.ok)
        return false
      const { token, telegram_id, first_name, username } = await res.json()
      localStorage.setItem(SYNC_TOKEN_KEY, token)
      const syncUser: SyncUser = { telegram_id, first_name, username }
      localStorage.setItem(SYNC_USER_KEY, JSON.stringify(syncUser))
      _bridgeAuthStore(token, syncUser)
      isAuthenticated.value = true
      user.value = syncUser
      return true
    }
    catch {
      return false
    }
  }

  async function loginWithTelegram(telegramData: Record<string, string | number>) {
    const res = await fetch('/api/auth/telegram', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(telegramData),
    })
    if (!res.ok)
      throw new Error('Telegram auth failed')

    const { token, telegram_id } = await res.json()
    localStorage.setItem(SYNC_TOKEN_KEY, token)
    const syncUser: SyncUser = {
      telegram_id,
      first_name: telegramData.first_name as string,
      username: telegramData.username as string | undefined,
      photo_url: telegramData.photo_url as string | undefined,
    }
    localStorage.setItem(SYNC_USER_KEY, JSON.stringify(syncUser))
    _bridgeAuthStore(token, syncUser)
    isAuthenticated.value = true
    user.value = syncUser
    await pullSettings()
  }

  async function pullSettings(): Promise<boolean> {
    const token = getToken()
    if (!token)
      return false

    isSyncing.value = true
    syncError.value = undefined
    try {
      const res = await fetch('/api/users/me/settings', {
        headers: { Authorization: `Bearer ${token}` },
      })
      if (res.status === 401) {
        logout()
        return false
      }
      if (!res.ok)
        throw new Error(`Server error: ${res.status}`)

      const settings: Record<string, string> = await res.json()
      for (const [key, value] of Object.entries(settings))
        localStorage.setItem(key, value)

      return true
    }
    catch (e) {
      syncError.value = (e as Error).message
      return false
    }
    finally {
      isSyncing.value = false
    }
  }

  async function pushSettings(): Promise<boolean> {
    const token = getToken()
    if (!token)
      return false

    isSyncing.value = true
    syncError.value = undefined
    try {
      const settings: Record<string, string> = {}
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i)!
        if (isSyncableKey(key))
          settings[key] = localStorage.getItem(key)!
      }

      const res = await fetch('/api/users/me/settings', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify(settings),
      })
      if (res.status === 401) {
        logout()
        return false
      }
      return res.ok
    }
    catch (e) {
      syncError.value = (e as Error).message
      return false
    }
    finally {
      isSyncing.value = false
    }
  }

  async function saveAsDefaults(): Promise<boolean> {
    const token = getToken()
    if (!token)
      return false

    isSyncing.value = true
    syncError.value = undefined
    try {
      const settings: Record<string, string> = {}
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i)!
        if (isSyncableKey(key))
          settings[key] = localStorage.getItem(key)!
      }

      const res = await fetch('/api/defaults/settings', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify(settings),
      })
      if (res.status === 401) {
        logout()
        return false
      }
      return res.ok
    }
    catch (e) {
      syncError.value = (e as Error).message
      return false
    }
    finally {
      isSyncing.value = false
    }
  }

  async function resetToDefaults(): Promise<boolean> {
    isSyncing.value = true
    syncError.value = undefined
    try {
      const res = await fetch('/api/defaults/settings')
      if (!res.ok)
        throw new Error(`Server error: ${res.status}`)

      const settings: Record<string, string> = await res.json()
      for (const [key, value] of Object.entries(settings))
        localStorage.setItem(key, value)

      return true
    }
    catch (e) {
      syncError.value = (e as Error).message
      return false
    }
    finally {
      isSyncing.value = false
    }
  }

  function logout() {
    localStorage.removeItem(SYNC_TOKEN_KEY)
    localStorage.removeItem(SYNC_USER_KEY)
    localStorage.removeItem('auth/v1/token')
    localStorage.removeItem('auth/v1/user')
    localStorage.removeItem('auth/v1/session')
    localStorage.removeItem('auth/v1/refresh-token')
    localStorage.removeItem('auth/v1/oidc-client-id')
    isAuthenticated.value = false
    user.value = undefined
  }

  return {
    isAuthenticated,
    isSyncing,
    syncError,
    user,
    loginWithWebApp,
    loginWithTelegram,
    pullSettings,
    pushSettings,
    saveAsDefaults,
    resetToDefaults,
    logout,
  }
}
