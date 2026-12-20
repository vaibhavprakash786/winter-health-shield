import { apiFetch, cloud, identity } from './transport'
import { displayCity } from './dashboard'
import type { Session, HealthProfile } from './profile'

export interface Account { session: Session | null; profile: HealthProfile | null }

export async function account(action: 'session' | 'register' | 'login' | 'logout' | 'profile', body: object = {}) {
  if (cloud) {
    const auth = await identity()
    if (action === 'logout') {
      await auth.signOut()
      return { session: null, profile: null }
    }
    if (action === 'register' || action === 'login') {
      const { email: username, password, name } = body as { email: string; password: string; name?: string }
      if (action === 'register') {
        try {
          await auth.signUp({ username, password, options: { userAttributes: { email: username, name } } })
        } catch (error) {
          if (!(error instanceof Error && error.name === 'UsernameExistsException')) throw error
        }
        throw new Error('Confirm your email if you receive a code. Already registered? Log in or reset your password.')
      }
      const result = await auth.signIn({ username, password })
      if (!result.isSignedIn) {
        if (result.nextStep.signInStep === 'CONFIRM_SIGN_UP')
          throw new Error('Confirm your email using the code we sent.')
        throw new Error('Additional verification required.')
      }
      action = 'session'
      body = {}
    }
  }
  const response = await apiFetch('/api/' + action, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  })
  if (cloud && action === 'session' && response.status === 401) return { session: null, profile: null }
  const data = await response.json()
  if (!response.ok) throw new Error(typeof data.error === 'string' ? data.error : 'Account service unavailable.')
  if (action !== 'logout' && (!('session' in data) || !('profile' in data))) throw new Error('Invalid account response.')
  const result = data as Account
  if (result.profile) result.profile.city = displayCity(result.profile.city)
  return result
}
