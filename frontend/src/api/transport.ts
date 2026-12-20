const root = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '')
export const cloud = !!root
export const automaticAlerts = cloud && import.meta.env.VITE_ALERTS === 'true'
const pool = import.meta.env.VITE_USER_POOL_ID
const client = import.meta.env.VITE_USER_POOL_CLIENT_ID
if (cloud && (!root.startsWith('https://') || !pool || !client)) {
  throw new Error('Configure the HTTPS API and Cognito pool together.')
}

async function initialize() {
  const { Amplify } = await import('aws-amplify')
  Amplify.configure({ Auth: { Cognito: { userPoolId: pool, userPoolClientId: client } } })
  return import('aws-amplify/auth')
}
let pending: ReturnType<typeof initialize> | undefined
export function identity() {
  return pending ??= initialize()
}

export async function apiFetch(path: string, init: RequestInit) {
  if (!cloud) return fetch(path, init)
  const headers = new Headers(init.headers)
  if (path !== '/api/outlook') {
    const token = (await (await identity()).fetchAuthSession()).tokens?.idToken
    if (!token) {
      window.dispatchEvent(new Event('account-expired'))
      return new Response('{}', { status: 401 })
    }
    headers.set('Authorization', 'Bearer ' + token.toString())
  }
  const response = await fetch(root + path, { ...init, headers, cache: 'no-store' })
  if (response.status === 401 && path !== '/api/outlook') {
    window.dispatchEvent(new Event('account-expired'))
  }
  return response
}
