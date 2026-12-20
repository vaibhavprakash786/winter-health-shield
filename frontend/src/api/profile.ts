export interface LoginInput { email: string; password: string }
export interface RegistrationInput extends LoginInput { name: string }
export interface Session { name: string; email: string }

export const conditions = [
  'High blood pressure', 'Diabetes', 'Existing heart disease', 'Previous heart attack',
  'No known conditions', 'Prefer not to disclose',
] as const
export type Condition = typeof conditions[number]

export type Notifications = { enabled: false } |
  { enabled: true; consent: true; automatic?: boolean; email?: string }

export interface HealthProfile {
  name: string
  age: number
  city: string
  conditions: Condition[]
  activity: string
  notifications: Notifications
}
