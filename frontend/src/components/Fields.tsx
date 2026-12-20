import { useLanguage } from '../language'
import { useEffect, useState, type ComponentProps } from 'react'
import { Eye, EyeOff } from 'lucide-react'

type Props = ComponentProps<'input'> & { id: string; label: string; error?: string }

export function Field({ id, label, error, type = 'text', ...props }: Props) {
  const { display } = useLanguage()
  const [visible, setVisible] = useState(false)
  const secret = type === 'password'
  return (
    <div>
      <label className="font-semibold" htmlFor={id}>{display(label)}</label>
      <div className="relative mt-1">
        <input {...props} id={id} type={secret && visible ? 'text' : type}
          className={secret ? 'entry pr-14' : 'entry'} aria-invalid={!!error}
          aria-describedby={error ? id + '-error' : undefined} />
        {secret && <button type="button" className="absolute top-0 right-0 grid size-13 place-items-center text-ocean"
          aria-label={display((visible ? 'Hide ' : 'Show ') + label.toLowerCase())}
          onClick={() => setVisible(!visible)}>
          {visible ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
        </button>}
      </div>
      {error && <p className="error" id={id + '-error'}>{display(error)}</p>}
    </div>
  )
}

export function Choice({ label, id, error, ...props }: Props) {
  const { display } = useLanguage()
  return <div>
    <label className="flex min-h-12 cursor-pointer items-start gap-3 py-2">
      <input {...props} id={id} type="checkbox" className="mt-1 size-6 shrink-0 accent-ocean"
        aria-invalid={!!error} aria-describedby={error ? id + '-error' : undefined} />
      {display(label)}
    </label>
    {error && <p className="error" id={id + '-error'}>{display(error)}</p>}
  </div>
}

export function emailValid(value: string) {
  return /^[^\s@.]+(?:\.[^\s@.]+)*@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(value)
}

export function useSubmission() {
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    const first = Object.keys(errors)[0]
    if (first) document.getElementById(first)?.focus()
  }, [errors])

  function validate(next: Record<string, string>) {
    setErrors(next)
    return Object.keys(next).length === 0
  }

  function submit(action: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    action().catch(error => {
      setErrors({ form: error instanceof Error ? error.message : 'Request failed. Please try again.' })
    }).finally(() => setBusy(false))
  }
  return { errors, busy, validate, submit }
}
