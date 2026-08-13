import '@tanstack/react-start/server-only'
import { scryptSync, timingSafeEqual } from 'node:crypto'
import { normalizeTransactionPin, validateTransactionPin } from './transaction-pin-client'

export { normalizeTransactionPin, validateTransactionPin }
export const TRANSACTION_PIN_LENGTH = 6

function getPepper(): string {
  const pepper = String(process.env.TRANSACTION_PIN_PEPPER || '').trim()
  if (!pepper) throw new Error('TRANSACTION_PIN_PEPPER belum dikonfigurasi di Netlify.')
  return pepper
}

export function verifyTransactionPin(pin: string, stored: unknown): boolean {
  const expected = String(stored ?? '')
  const parts = expected.split('$')
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false
  try {
    const salt = Buffer.from(parts[1], 'base64')
    const target = Buffer.from(parts[2], 'base64')
    const actual = scryptSync(`${getPepper()}:${pin}`, salt, target.length || 32)
    return actual.length === target.length && timingSafeEqual(actual, target)
  } catch {
    return false
  }
}

export function hasTransactionPin(user: any): boolean {
  return Boolean(user?.user_metadata?.transaction_pin_hash)
}

export function assertTransactionPin(user: any, pin: unknown): void {
  const normalized = normalizeTransactionPin(pin)
  const validationError = validateTransactionPin(normalized)
  if (validationError) throw new Error(validationError)
  if (!hasTransactionPin(user)) {
    throw new Error('PIN transaksi belum dibuat. Silakan buat PIN transaksi di Pengaturan.')
  }
  if (!verifyTransactionPin(normalized, user.user_metadata.transaction_pin_hash)) {
    throw new Error('PIN transaksi salah.')
  }
}
