# SIDIKBank v9 — Netlify Identity 401 / Admin Context Fix

## Root cause

The diagnostic response with:

- `session: false`
- `adminRuntime.available: false`
- `NETLIFY_IDENTITY_TOKEN.present: false`

is expected for an **anonymous** request. Netlify Identity admin operations require an authenticated admin context. The official Netlify documentation states that `admin.*` operations run in Netlify Functions and use a short-lived admin token; the underlying Identity admin API requires an admin-authenticated context.

Therefore the application must **not call `admin.listUsers()` from public login/registration endpoints**. That was the architectural source of the repeated 401 problem.

## Changes in this build

1. Public registration no longer calls `admin.listUsers()`.
2. Public username/phone login no longer calls `admin.listUsers()`.
3. Username and phone are indexed in `bank_accounts`.
4. Registration checks duplicate email/username/phone in the application database.
5. Password recovery/change uses the current authenticated user's `updateUser()` operation instead of an admin operation.
6. Transaction PIN metadata uses the current user's `updateUser({ data })` operation instead of an admin operation.
7. `identity-admin.mts` remains available only for genuine admin-only workflows.
8. `auth-diagnostic` now distinguishes:
   - anonymous session → admin test skipped;
   - authenticated non-admin → admin test skipped;
   - authenticated admin → `admin.listUsers()` tested.

## Deployment

Run the new database migration before testing registration/login with username:

```bash
npx drizzle-kit migrate
```

Then deploy the project as a production Netlify deployment.

## Diagnostic expectations

When opened without login:

```json
{
  "identity": {
    "available": true,
    "session": false,
    "adminStatus": "SKIPPED_ANONYMOUS_SESSION"
  }
}
```

This is **not an error**.

When logged in as a normal user:

```json
"adminStatus": "SKIPPED_NON_ADMIN_SESSION"
```

When logged in as an Identity user with the `admin` role:

```json
"adminStatus": "OK",
"userCount": 123
```

## Important

Do not create or expose `NETLIFY_IDENTITY_TOKEN` manually. Do not put Netlify admin credentials in frontend code, `.env` files committed to Git, or the ZIP archive.
