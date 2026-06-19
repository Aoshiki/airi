<script setup lang="ts">
import { useSettingsSync } from '@proj-airi/stage-ui/composables/use-settings-sync'
import { onMounted, ref } from 'vue'

const { isAuthenticated, isSyncing, syncError, user, loginWithTelegram, pullSettings, pushSettings, saveAsDefaults, resetToDefaults, logout } = useSettingsSync()

const lastSync = ref<string | undefined>()
const pushSuccess = ref(false)
const pullSuccess = ref(false)
const saveDefaultsSuccess = ref(false)
const resetConfirmStep = ref(0)
const isLoggingIn = ref(false)
const loginError = ref<string | undefined>()

async function handlePush() {
  pushSuccess.value = false
  const ok = await pushSettings()
  if (ok) {
    pushSuccess.value = true
    lastSync.value = new Date().toLocaleTimeString()
    setTimeout(() => pushSuccess.value = false, 3000)
  }
}

async function handlePull() {
  pullSuccess.value = false
  const ok = await pullSettings()
  if (ok) {
    pullSuccess.value = true
    setTimeout(() => { pullSuccess.value = false; window.location.reload() }, 1500)
  }
}

async function handleSaveAsDefaults() {
  saveDefaultsSuccess.value = false
  const ok = await saveAsDefaults()
  if (ok) {
    saveDefaultsSuccess.value = true
    setTimeout(() => saveDefaultsSuccess.value = false, 3000)
  }
}

async function handleResetToDefaults() {
  if (resetConfirmStep.value < 1) {
    resetConfirmStep.value = 1
    return
  }
  resetConfirmStep.value = 0
  const ok = await resetToDefaults()
  if (ok)
    setTimeout(() => window.location.reload(), 500)
}

onMounted(async () => {
  // Handle Telegram redirect callback (data-auth-url mode)
  const url = new URL(window.location.href)
  const tgKeys = ['id', 'first_name', 'last_name', 'username', 'photo_url', 'auth_date', 'hash']
  const tgParams: Record<string, string | number> = {}
  for (const key of tgKeys) {
    const val = url.searchParams.get(key)
    if (val !== null)
      tgParams[key] = (key === 'id' || key === 'auth_date') ? Number(val) : val
  }

  if (tgParams.hash && !isAuthenticated.value) {
    isLoggingIn.value = true
    loginError.value = undefined
    window.history.replaceState({}, '', window.location.pathname)
    try {
      await loginWithTelegram(tgParams)
      // Reload so App.vue starts sync with authenticated state
      window.location.reload()
    }
    catch (e) {
      loginError.value = (e as Error).message || 'Ошибка авторизации'
      isLoggingIn.value = false
    }
    return
  }

  // Inject Telegram Login Widget in redirect mode
  const container = document.getElementById('tg-login-widget')
  if (container && !isAuthenticated.value) {
    const script = document.createElement('script')
    script.src = 'https://telegram.org/js/telegram-widget.js?22'
    script.async = true
    script.setAttribute('data-telegram-login', 'aoshiloli_bot')
    script.setAttribute('data-size', 'large')
    script.setAttribute('data-auth-url', `${window.location.origin}/settings/sync`)
    script.setAttribute('data-request-access', 'write')
    container.appendChild(script)
  }
})
</script>

<template>
  <div class="flex flex-col gap-4 pb-4">
    <!-- Not logged in -->
    <div
      v-if="!isAuthenticated"
      class="rounded-xl border-2 border-neutral-200/50 bg-white/70 p-6 shadow-sm dark:border-neutral-800/60 dark:bg-neutral-900/60"
    >
      <div class="mb-4 flex flex-col gap-1">
        <div class="text-lg font-medium">
          Синхронизация настроек
        </div>
        <p class="text-sm text-neutral-600 dark:text-neutral-400">
          Войди через Telegram, чтобы настройки сохранялись на сервере и были доступны с любого устройства.
        </p>
      </div>
      <div v-if="isLoggingIn" class="text-sm text-neutral-500">
        Выполняется вход...
      </div>
      <p v-if="loginError" class="mb-2 text-sm text-red-500">
        {{ loginError }}
      </p>
      <div id="tg-login-widget" />
    </div>

    <!-- Logged in -->
    <template v-else>
      <div class="rounded-xl border-2 border-neutral-200/50 bg-white/70 p-6 shadow-sm dark:border-neutral-800/60 dark:bg-neutral-900/60">
        <div class="flex items-center justify-between">
          <div class="flex flex-col gap-1">
            <div class="text-lg font-medium">
              {{ user?.first_name }}{{ user?.username ? ` (@${user.username})` : '' }}
            </div>
            <p class="text-sm text-neutral-500">
              Telegram ID: {{ user?.telegram_id }}
            </p>
          </div>
          <button
            class="rounded-lg px-3 py-1.5 text-sm text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20"
            @click="logout"
          >
            Выйти
          </button>
        </div>
      </div>

      <div class="rounded-xl border-2 border-neutral-200/50 bg-white/70 p-6 shadow-sm dark:border-neutral-800/60 dark:bg-neutral-900/60">
        <div class="flex flex-col gap-3">
          <div class="text-base font-medium">
            Ручная синхронизация
          </div>

          <div class="flex gap-3">
            <button
              :disabled="isSyncing"
              class="flex-1 rounded-lg bg-blue-500 px-4 py-2 text-sm font-medium text-white hover:bg-blue-600 disabled:opacity-50"
              @click="handlePush"
            >
              {{ isSyncing ? 'Сохранение...' : pushSuccess ? '✓ Сохранено' : 'Сохранить на сервер' }}
            </button>
            <button
              :disabled="isSyncing"
              class="flex-1 rounded-lg bg-neutral-100 px-4 py-2 text-sm font-medium text-neutral-700 hover:bg-neutral-200 dark:bg-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-700 disabled:opacity-50"
              @click="handlePull"
            >
              {{ isSyncing ? 'Загрузка...' : pullSuccess ? '✓ Применено' : 'Загрузить с сервера' }}
            </button>
          </div>

          <p v-if="lastSync" class="text-xs text-neutral-500">
            Последнее сохранение: {{ lastSync }}
          </p>
          <p v-if="syncError" class="text-xs text-red-500">
            Ошибка: {{ syncError }}
          </p>
        </div>
      </div>

      <div class="rounded-xl border-2 border-neutral-200/50 bg-white/70 p-6 shadow-sm dark:border-neutral-800/60 dark:bg-neutral-900/60">
        <div class="flex flex-col gap-3">
          <div class="text-base font-medium">
            Базовые настройки
          </div>
          <p class="text-sm text-neutral-600 dark:text-neutral-400">
            Новые пользователи автоматически получат эти настройки при первом входе.
          </p>

          <button
            :disabled="isSyncing"
            class="w-full rounded-lg bg-neutral-100 px-4 py-2 text-sm font-medium text-neutral-700 hover:bg-neutral-200 dark:bg-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-700 disabled:opacity-50"
            @click="handleSaveAsDefaults"
          >
            {{ isSyncing ? 'Сохранение...' : saveDefaultsSuccess ? '✓ Сохранено как базовые' : 'Сохранить мои настройки как базовые' }}
          </button>

          <button
            :disabled="isSyncing"
            class="w-full rounded-lg px-4 py-2 text-sm font-medium transition disabled:opacity-50"
            :class="resetConfirmStep > 0
              ? 'bg-red-500 text-white hover:bg-red-600'
              : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200 dark:bg-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-700'"
            @click="handleResetToDefaults"
            @blur="resetConfirmStep = 0"
          >
            {{ resetConfirmStep > 0 ? 'Нажмите ещё раз для подтверждения сброса' : 'Сбросить до базовых настроек' }}
          </button>
        </div>
      </div>

      <div class="rounded-xl border-2 border-neutral-200/50 bg-white/70 p-6 shadow-sm dark:border-neutral-800/60 dark:bg-neutral-900/60">
        <div class="flex flex-col gap-1">
          <div class="text-base font-medium">
            Для Telegram-бота
          </div>
          <p class="text-sm text-neutral-600 dark:text-neutral-400">
            Bot API key для запроса настроек из бота:
          </p>
          <code class="mt-1 break-all rounded bg-neutral-100 px-3 py-2 text-xs dark:bg-neutral-800">
            8f53cb8a25bfe5e8a89d7a8c396ff619b6d91dd263c57f63
          </code>
          <p class="mt-1 text-xs text-neutral-500">
            GET /api/bot/users/{{ user?.telegram_id }}/settings
          </p>
        </div>
      </div>
    </template>
  </div>
</template>

<route lang="yaml">
meta:
  layout: settings
  title: Синхронизация
  description: Настройки в облаке через Telegram
  icon: i-solar:cloud-upload-bold-duotone
  settingsEntry: true
  order: 8
  stageTransition:
    name: slide
    pageSpecificAvailable: true
</route>
