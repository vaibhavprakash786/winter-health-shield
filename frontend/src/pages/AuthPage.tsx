import { ArrowRight, ShieldCheck, UserRound } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { FormEvent } from 'react'
import { demoAccount } from '../api/demo'
import { useDemo } from '../DemoProvider'
import { Choice, Field, emailValid, useSubmission } from '../components/Fields'

export default function AuthPage({ register = false }: { register?: boolean }) {
  const demo = useDemo()
  const { errors, busy, validate, submit } = useSubmission()

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const field = (id: string) => form.querySelector<HTMLInputElement>('#' + id)!
    const name = register ? field('fullName').value.trim() : ''
    const email = field('email').value.trim().toLowerCase()
    const next: Record<string, string> = {}
    if (register && !/\p{L}/u.test(name)) next.fullName = 'Enter a fictional full name.'
    if (!emailValid(email)) next.email = 'Enter a valid demonstration email address.'
    if (field('password').value.trim().length < 8) next.password = 'Use at least 8 characters.'
    if (register) {
      if (!field('confirm').value || field('password').value !== field('confirm').value)
        next.confirm = 'Enter matching passwords.'
      if (!field('privacy').checked) next.privacy = 'Please acknowledge the demo privacy notice.'
    }
    if (!validate(next)) return
    form.reset()
    submit(() => register ? demo.register({ name, email }) : demo.login({ email }))
  }

  return (
    <div className="mx-auto grid max-w-5xl items-start gap-7 lg:grid-cols-[.85fr_1.15fr]">
      <aside className="winter rounded-3xl border border-blue-100 p-4 lg:min-h-112 lg:p-9">
        <p className="eyebrow"><ShieldCheck aria-hidden /> Prototype only</p>
        <p className="my-4 hidden text-3xl font-bold lg:block">Try a winter health profile</p>
        <p className="mt-2 rounded-xl bg-white/95 p-3 lg:p-4">
          Use fictional details and a made-up password only. This demo does not verify your identity
          or create a real account. Refreshing or logging out clears your progress.
        </p>
      </aside>
      <section className="panel min-w-0">
        <h1 className="mb-3 text-4xl font-bold">{register ? 'Register' : 'Log in'}</h1>
        {!register && <>
          <button type="button" className="control w-full justify-center bg-ice text-ocean hover:underline"
            disabled={busy} onClick={() => submit(() => demo.login(demoAccount))}>
            <UserRound aria-hidden /> Use demo account
          </button>
          <p className="my-4">Or use any fictional email and a made-up password.</p>
        </>}
        <form noValidate autoComplete="off" onSubmit={handleSubmit}>
          <fieldset disabled={busy} className="space-y-4">
            {register && <Field id="fullName" label="Full name" required error={errors.fullName} />}
            <Field id="email" label="Email address" type="email" required error={errors.email} />
            <Field id="password" label="Password" type="password" required autoComplete="new-password"
              placeholder="At least 8 characters" error={errors.password} />
            {register && <>
              <Field id="confirm" label="Confirm password" type="password" required
                autoComplete="new-password" error={errors.confirm} />
              <Choice id="privacy" required error={errors.privacy}
                label="I understand this temporary demo uses fictional information only." />
            </>}
            <button className="primary w-full" type="submit">
              {busy ? 'Starting demo…' : register ? 'Create demo account' : 'Sign in'} <ArrowRight aria-hidden />
            </button>
          </fieldset>
          {errors.form && <p role="alert" className="error">{errors.form}</p>}
        </form>
        <p className="mt-5 text-center">{register ? 'Already exploring?' : 'New here?'}{' '}
          <Link className="font-semibold text-ocean underline" to={register ? '/login' : '/register'}>
            {register ? 'Log in' : 'Register'}
          </Link>
        </p>
      </section>
    </div>
  )
}
