import { createHistory } from './notifications'

export interface LoginInput { email: string }
export interface RegistrationInput extends LoginInput { name: string }
export type DemoSession = RegistrationInput

export const demoAccount = { name: 'Asha Example', email: 'asha@example.com' }

export interface AuthService {
  register(input: RegistrationInput): Promise<DemoSession>
  login(input: LoginInput): Promise<DemoSession>
  getSession(): DemoSession | null
  logout(): void
}

export const conditions = [
  'High blood pressure', 'Diabetes', 'Existing heart disease', 'Previous heart attack',
  'No known conditions', 'Prefer not to disclose',
] as const
export type Condition = typeof conditions[number]

export type Notifications = { enabled: false } |
  { enabled: true; consent: true; email?: string }

export interface HealthProfile {
  name: string
  age: number
  city: string
  conditions: Condition[]
  activity: string
  notifications: Notifications
}

export interface ProfileResponse { profile: HealthProfile | null }
export interface ProfileService {
  get(): ProfileResponse
  save(profile: HealthProfile): Promise<ProfileResponse>
  updateNotifications(input: Notifications): Promise<ProfileResponse>
  clear(): void
}

export function createDemoServices() {
  const history = createHistory()
  let session: DemoSession | null = null
  let profile: HealthProfile | null = null

  const profiles: ProfileService = {
    get: () => ({ profile }),
    async save(input) {
      profile = input
      return { profile }
    },
    async updateNotifications(notifications) {
      if (!profile) throw new Error('Missing demo profile')
      return profiles.save({ ...profile, notifications })
    },
    clear() {
      profile = null
      history.clear()
    },
  }

  const auth: AuthService = {
    async register({ name, email }) {
      profiles.clear()
      session = { name, email }
      return session
    },
    async login({ email }) {
      if (session?.email !== email) {
        profiles.clear()
        session = { name: email === demoAccount.email ? demoAccount.name : '', email }
      }
      return session
    },
    getSession: () => session,
    logout() {
      session = null
      profiles.clear()
    },
  }
  return { auth, profiles, history }
}
