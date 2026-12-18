import type { Session, HealthProfile } from './profile'

export interface Account { session: Session | null; profile: HealthProfile | null }

export async function account(action: 'session' | 'register' | 'login' | 'logout' | 'profile', body: object = {}) {
  const response = await fetch('/api/' + action, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  })
  const data = await response.json()
  if (!response.ok) throw new Error(typeof data.error === 'string' ? data.error : 'Account service unavailable.')
  if (action !== 'logout' && (!('session' in data) || !('profile' in data))) throw new Error('Invalid account response.')
  return data as Account
}
