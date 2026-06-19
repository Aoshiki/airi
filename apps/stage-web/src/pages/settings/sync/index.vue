<script setup lang="ts">
import { useSettingsSync } from '@proj-airi/stage-ui/composables/use-settings-sync'
import { useAuthStore } from '@proj-airi/stage-ui/stores/auth'
import { storeToRefs } from 'pinia'
import { onMounted, onUnmounted, ref } from 'vue'
import { useRouter } from 'vue-router'

const router = useRouter()
const authStore = useAuthStore()
const { isAuthenticated, user } = storeToRefs(authStore)
const { loginWithTelegram, logout } = useSettingsSync()

const loading = ref(false)
const error = ref<string | null>(null)

const BOT_USERNAME = 'aoshiloli_bot'

const isTelegramMiniApp = !!(window as any).Telegram?.WebApp?.initData

onMounted(() => {
  if (isTelegramMiniApp || isAuthenticated.value)
    return

  ;(window as any).onTelegramAuth = async (user: Record<string, string | number>) => {
    loading.value = true
    error.value = null
    try {
      await loginWithTelegram(user)
      window.location.href = '/'
    }
    catch (e) {
      error.value = 'Ошибка авторизации через Telegram'
      loading.value = false
    }
  }

  const script = document.createElement('script')
  script.src = `https://telegram.org/js/telegram-widget.js?22`
  script.setAttribute('data-telegram-login', BOT_USERNAME)
  script.setAttribute('data-size', 'large')
  script.setAttribute('data-onauth', 'onTelegramAuth(user)')
  script.setAttribute('data-request-access', 'write')
  script.async = true
  document.getElementById('tg-widget-container')?.appendChild(script)
})

onUnmounted(() => {
  delete (window as any).onTelegramAuth
})

async function handleLogout() {
  logout()
  await router.push('/')
}
</script>

<template>
  <div class="flex flex-col gap-6 p-4 max-w-md mx-auto">
    <div v-if="isAuthenticated" class="flex flex-col gap-4">
      <div class="flex items-center gap-3 p-4 rounded-xl bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800">
        <div class="i-solar:check-circle-bold-duotone size-6 text-green-600 dark:text-green-400 flex-shrink-0" />
        <div class="flex flex-col gap-0.5">
          <span class="text-sm font-medium text-green-800 dark:text-green-200">Вы вошли</span>
          <span class="text-xs text-green-600 dark:text-green-400">{{ user?.name }}</span>
        </div>
      </div>

      <p class="text-sm text-neutral-500 dark:text-neutral-400">
        Синхронизация включена. Ваши чаты и настройки синхронизируются между устройствами.
      </p>

      <button
        class="w-full py-2.5 px-4 rounded-lg border border-neutral-200 dark:border-neutral-700 text-sm text-neutral-600 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
        @click="handleLogout"
      >
        Выйти
      </button>
    </div>

    <div v-else-if="isTelegramMiniApp" class="flex flex-col gap-4">
      <p class="text-sm text-neutral-500 dark:text-neutral-400">
        Открой эту страницу в браузере для входа через Telegram.
      </p>
    </div>

    <div v-else class="flex flex-col gap-6">
      <div class="flex flex-col gap-2">
        <h2 class="text-lg font-semibold">
          Войти для синхронизации
        </h2>
        <p class="text-sm text-neutral-500 dark:text-neutral-400">
          Войди через Telegram чтобы синхронизировать чаты и настройки между устройствами.
        </p>
      </div>

      <div v-if="loading" class="flex items-center gap-2 text-sm text-neutral-500">
        <div class="i-svg-spinners:ring-resize size-4" />
        Входим...
      </div>

      <div v-else id="tg-widget-container" class="flex justify-center" />

      <div v-if="error" class="text-sm text-red-500">
        {{ error }}
      </div>
    </div>
  </div>
</template>

<route lang="yaml">
meta:
  layout: settings
  title: Синхронизация
  subtitleKey: settings.title
  icon: i-solar:cloud-bold-duotone
  settingsEntry: true
  order: 1
  stageTransition:
    name: slide
</route>
