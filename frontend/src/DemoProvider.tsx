import { createContext, useContext, useState, type ReactNode } from 'react'
import { createDemoServices, demoAccount, type DemoSession, type HealthProfile,
  type LoginInput, type RegistrationInput } from './api/demo'
import { useNavigate } from 'react-router-dom'
import type { HistoryService } from './api/notifications'

interface Demo {
  history: HistoryService
  session: DemoSession | null
  profile: HealthProfile | null
  login(input: LoginInput): Promise<void>
  register(input: RegistrationInput): Promise<void>
  save(input: HealthProfile): Promise<void>
  updateNotifications(input: HealthProfile['notifications']): Promise<void>
  logout(): void
}

const DemoContext = createContext<Demo | null>(null)

export function useDemo() {
  const demo = useContext(DemoContext)
  if (!demo) throw new Error('Missing demo provider')
  return demo
}

export function DemoProvider({ children }: { children: ReactNode }) {
  const [{ auth, profiles, history }] = useState(createDemoServices)
  const [session, setSession] = useState(auth.getSession)
  const [profile, setProfile] = useState(() => profiles.get().profile)
  const navigate = useNavigate()

  const demo: Demo = {
    session, profile, history,
    async login(input) {
      setSession(await auth.login(input))
      const saved = profiles.get().profile
      setProfile(saved)
      navigate(saved ? '/dashboard' : '/profile')
    },
    async register(input) {
      setSession(await auth.register(input))
      setProfile(null)
      navigate('/profile')
    },
    async save(input) {
      if (!session) setSession(await auth.register({ email: demoAccount.email, name: input.name }))
      const result = await profiles.save(input)
      setProfile(result.profile)
      navigate('/dashboard')
    },
    async updateNotifications(input) {
      const result = await profiles.updateNotifications(input)
      setProfile(result.profile)
    },
    logout() {
      auth.logout()
      setSession(null)
      setProfile(null)
      navigate('/', { replace: true })
    },
  }
  return <DemoContext.Provider value={demo}>{children}</DemoContext.Provider>
}
