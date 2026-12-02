import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  base: './', // istalgan papkadan, Telegram va Android ilova ichida ishlashi uchun
  plugins: [vue()],
})
