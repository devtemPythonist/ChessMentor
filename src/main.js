import { createApp } from 'vue'
import 'cm-chessboard/assets/chessboard.css'
import 'cm-chessboard/assets/extensions/markers/markers.css'
import 'cm-chessboard/assets/extensions/arrows/arrows.css'
import './style.css'
import App from './App.vue'
import { isNative } from './services/platform.js'

// Telegram Mini App: SDK faqat Telegram ichida yuklanadi
function isTelegram() {
  return /tgWebApp/.test(location.hash) || /tgWebApp/.test(location.search)
}

function initTelegram() {
  document.documentElement.classList.add('tg')
  const s = document.createElement('script')
  s.src = 'https://telegram.org/js/telegram-web-app.js'
  s.onload = () => {
    const tg = window.Telegram && window.Telegram.WebApp
    if (!tg) return
    try {
      tg.ready()
      tg.expand()
    } catch {
      /* e'tiborsiz */
    }
  }
  document.head.appendChild(s)
}

if (isNative) document.documentElement.classList.add('native')
else if (isTelegram()) initTelegram()

createApp(App).mount('#app')
