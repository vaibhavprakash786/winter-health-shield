import { useLanguage } from './language'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { cloud } from './api/transport'
import { account, type Account } from './api/account'
import type { HealthProfile, LoginInput, RegistrationInput } from './api/profile'
import { createHistory, type HistoryService } from './api/notifications'
import { accountStorageKey, defaultPlannerStorage } from './planner/storage'

interface Actions extends Account {
  history: HistoryService
  login(input: LoginInput): Promise<void>
  register(input: RegistrationInput): Promise<void>
  save(input: HealthProfile): Promise<void>
  updateNotifications(input: HealthProfile['notifications']): Promise<void>
  logout(): void
}

const Context = createContext<Actions | null>(null)

export function useAccount() {
  const value = useContext(Context)
  if (!value) throw new Error('Missing account provider')
  return value
}

const guest = { session: null, profile: null }

export function AccountProvider({ children, initial }: { children: ReactNode; initial?: Account }) {
  const { display, t } = useLanguage()
  const [history] = useState(createHistory)
  const [state, setState] = useState(initial ?? guest)
  const [loading, setLoading] = useState(!initial)
  const [error, setError] = useState('')
  const navigate = useNavigate()
  const { pathname } = useLocation()
  useEffect(() => {
    if (initial) return
    let active = true
    account('session').then(result => {
      if (active) setState(result)
    }, () => {
      if (active) setError('Cannot reach the account server. Check the server and reload.')
    }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [initial])

  useEffect(() => {
    if (!cloud || !state.session) return
    function expire() {
      history.clear()
      defaultPlannerStorage.clearUserState(accountStorageKey(state.session?.email))
      setState(guest)
      setError('Your session has ended. Please log in again.')
    }
    window.addEventListener('account-expired', expire)
    return () => window.removeEventListener('account-expired', expire)
  }, [history, state.session])

  async function signIn(action: 'register' | 'login', input: LoginInput) {
    const result = await account(action, input)
    history.clear()
    setState(result)
    setError('')
    navigate(result.profile ? '/dashboard' : '/profile')
  }
  const actions: Actions = {
    ...state, history,
    login: input => signIn('login', input),
    register: input => signIn('register', input),
    async save(input) {
      setState(await account('profile', { ...input, accountEmail: state.session?.email }))
      navigate('/dashboard')
    },
    async updateNotifications(notifications) {
      setState(await account('profile', { ...state.profile, notifications, accountEmail: state.session?.email }))
    },
    async logout() {
      try {
        await account('logout')
        history.clear()
        defaultPlannerStorage.clearUserState(accountStorageKey(state.session?.email))
        setState(guest)
        setError('')
        navigate('/', { replace: true })
      } catch {
        setError('Log out failed. Please retry before leaving this device.')
      }
    },
  }
  return <Context.Provider value={actions}>
    {error && <p className="panel text-warning" role="alert">{display(error)}</p>}
    {loading && !['/', '/welcome', '/privacy', '/education', '/emergency', '/login', '/register'].includes(pathname) ? <p role="status" className="panel">{t("Opening your account…")}</p> : children}
  </Context.Provider>
}
