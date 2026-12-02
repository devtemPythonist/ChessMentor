// Platforma: oddiy brauzer / Telegram / Android ilova (Capacitor)
import { Capacitor } from '@capacitor/core'

export const isNative = Capacitor.isNativePlatform()
export const platform = Capacitor.getPlatform() // 'web' | 'android' | 'ios'
