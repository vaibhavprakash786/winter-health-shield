import { afterEach, expect, it, vi } from 'vitest'

vi.mock('aws-amplify', () => ({ Amplify: { configure: vi.fn() } }))
vi.mock('aws-amplify/auth', () => ({
  signIn: vi.fn(async () => ({ isSignedIn: true })),
  fetchAuthSession: vi.fn(async () => ({ tokens: { idToken: 'test-token' } })),
}))

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.resetModules()
})

it('sends Cognito credentials only to the identity service and keeps outlook public', async () => {
  vi.stubEnv('VITE_API_URL', 'https://api.example.org')
  vi.stubEnv('VITE_USER_POOL_ID', 'ap-south-1_test')
  vi.stubEnv('VITE_USER_POOL_CLIENT_ID', 'test')
  const fetch = vi.fn<(url: string, options: RequestInit) => Promise<Response>>(async () =>
    Response.json({ session: { name: 'Test' }, profile: null }))
  vi.stubGlobal('fetch', fetch)
  const { account } = await import('./api/account')
  const { apiFetch } = await import('./api/transport')
  await account('login', { email: 'a@example.org', password: 'test-only' })
  const [path, request] = fetch.mock.calls[0]!
  expect(path).toBe('https://api.example.org/api/session')
  expect(request.body).toBe('{}')
  expect(new Headers(request.headers).get('Authorization')).toBe('Bearer test-token')
  await apiFetch('/api/outlook', { method: 'POST' })
  expect(new Headers(fetch.mock.calls[1]![1].headers).has('Authorization')).toBe(false)
})

it('removes private content after the API rejects a session', async () => {
  vi.stubEnv('VITE_API_URL', 'https://api.example.org')
  vi.stubEnv('VITE_USER_POOL_ID', 'ap-south-1_test')
  vi.stubEnv('VITE_USER_POOL_CLIENT_ID', 'test')
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 401 })))
  const expired = vi.fn()
  window.addEventListener('account-expired', expired)
  try {
    const { apiFetch } = await import('./api/transport')
    await apiFetch('/api/outlook', { method: 'POST' })
    expect(expired).not.toHaveBeenCalled()
    await apiFetch('/api/session', { method: 'POST' })
    expect(expired).toHaveBeenCalledOnce()
  } finally {
    window.removeEventListener('account-expired', expired)
  }
})
