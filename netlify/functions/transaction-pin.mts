import { getUser, updateUser, verifyRequestOrigin } from '@netlify/identity'
import { randomBytes, scryptSync } from 'node:crypto'

type Body = {
  action?: unknown
  pin?: unknown
  confirmPin?: unknown
}

const PIN_LENGTH = 6

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  })
}

function normalize(value: unknown) {
  return String(value ?? '').replace(/\D/g, '').slice(0, PIN_LENGTH)
}

function validate(pin: string) {
  if (!/^\d{6}$/.test(pin)) return 'PIN transaksi harus 6 digit.'
  if (/^(\d)\1{5}$/.test(pin) || pin === '123456' || pin === '654321') return 'PIN transaksi terlalu mudah ditebak.'
  return ''
}

function hash(pin: string) {
  const salt = randomBytes(16)
  const pepper = process.env.TRANSACTION_PIN_PEPPER
  if (!pepper) throw new Error('TRANSACTION_PIN_PEPPER belum dikonfigurasi di Netlify.')
  const digest = scryptSync(`${pepper}:${pin}`, salt, 32)
  return `scrypt$${salt.toString('base64')}$${digest.toString('base64')}`
}

export default async function handler(request: Request, context: any) {
  if (request.method !== 'POST') return json({ success: false, error: 'Method Not Allowed' }, 405)

  try {
    verifyRequestOrigin(request)
    const user = await getUser()
    if (!user) return json({ success: false, error: 'Sesi Netlify Identity tidak ditemukan.' }, 401)

    const body = (await request.json()) as Body
    const action = body.action === 'RESET' ? 'RESET' : 'SET'
    const pin = normalize(body.pin)
    const confirmPin = normalize(body.confirmPin)

    const validationError = validate(pin)
    if (validationError) return json({ success: false, error: validationError }, 422)
    if (pin !== confirmPin) return json({ success: false, error: 'Konfirmasi PIN tidak sama.' }, 422)

    const metadata = { ...((user as any).user_metadata || {}) }
    metadata.transaction_pin_hash = hash(pin)
    metadata.transaction_pin_updated_at = new Date().toISOString()

    const updated = await updateUser({ data: metadata })

    return json({
      success: true,
      action,
      user: { id: updated.id, email: updated.email },
      message: action === 'RESET' ? 'PIN transaksi berhasil di-reset melalui Netlify.' : 'PIN transaksi berhasil dibuat melalui Netlify.',
    })
  } catch (error) {
    console.error('[Netlify] transaction PIN update failed:', error)
    const message = error instanceof Error ? error.message : String(error)
    if (/origin/i.test(message) && /forbid|invalid|mismatch/i.test(message)) {
      return json({ success: false, error: 'Permintaan tidak berasal dari situs SIDIKBank.' }, 403)
    }
    return json({ success: false, error: message || 'Gagal menyimpan PIN transaksi di Netlify.' }, 500)
  }
}
