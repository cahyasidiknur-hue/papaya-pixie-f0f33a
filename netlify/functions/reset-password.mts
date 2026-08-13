import { getUser, updateUser, verifyRequestOrigin } from '@netlify/identity'

type ResetBody = {
  password?: unknown
  action?: unknown
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

export default async function handler(request: Request, context: any) {
  if (request.method !== 'POST') {
    return json({ success: false, error: 'Method Not Allowed' }, 405)
  }

  try {
    // Same-origin protection for this state-changing endpoint.
    verifyRequestOrigin(request)

    const currentUser = await getUser()
    if (!currentUser) {
      return json({
        success: false,
        error: 'Sesi Netlify Identity tidak ditemukan. Buka kembali tautan reset password terbaru dari email.',
      }, 401)
    }

    const body = (await request.json()) as ResetBody
    const password = typeof body.password === 'string' ? body.password : ''
    const action = body.action === 'PASSWORD_CHANGE'
      ? 'PASSWORD_CHANGE'
      : 'PASSWORD_RESET'

    if (password.length < 8) {
      return json({
        success: false,
        error: 'Password baru minimal 8 karakter.',
      }, 422)
    }

    // IMPORTANT:
    // currentUser comes from the browser's Netlify Identity session, so the
    // caller can only update the password of the currently authenticated
    // Identity user. The admin token never reaches the browser.
    //
    // Netlify documents admin.updateUser() as the server-side user-management
    // API for Identity users.
    const updatedUser = await updateUser({ password })

    return json({
      success: true,
      action,
      user: {
        id: updatedUser.id,
        email: updatedUser.email,
      },
    })
  } catch (error) {
    console.error('[Netlify Identity] password update failed:', error)

    const message = error instanceof Error ? error.message : String(error)

    if (/origin/i.test(message) && /forbid|invalid|mismatch/i.test(message)) {
      return json({ success: false, error: 'Permintaan tidak berasal dari situs SIDIKBank.' }, 403)
    }

    if (/password/i.test(message)) {
      return json({ success: false, error: message }, 422)
    }

    return json({
      success: false,
      error: message || 'Netlify Identity gagal memperbarui password.',
    }, 500)
  }
}
