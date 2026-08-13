import { getUser } from '@netlify/identity'

export type PasswordAction = 'PASSWORD_RESET' | 'PASSWORD_CHANGE'

type ResetResponse = {
  success: boolean
  user?: { id: string; email: string }
  error?: string
}

/**
 * Password recovery/change is performed by a same-origin Netlify Function.
 * The function verifies the current Netlify Identity session and then uses
 * Netlify Identity's server-side admin.updateUser() to set the password.
 *
 * The password is sent only over HTTPS to our Netlify Function. It is never
 * sent to Google Sheets or the application database.
 */
export async function changePasswordViaNetlify(
  password: string,
  action: PasswordAction,
): Promise<ResetResponse> {
  const response = await fetch('/.netlify/functions/reset-password', {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ password, action }),
  })

  const text = await response.text()
  let result: ResetResponse

  try {
    result = JSON.parse(text) as ResetResponse
  } catch {
    result = {
      success: false,
      error: text || `HTTP ${response.status}`,
    }
  }

  if (!response.ok || result.success === false) {
    throw new Error(result.error || `Gagal mengubah password (HTTP ${response.status}).`)
  }

  return result
}

/**
 * Kept for callers that need to check the browser session.
 */
export async function getCurrentIdentityUser() {
  return getUser()
}
