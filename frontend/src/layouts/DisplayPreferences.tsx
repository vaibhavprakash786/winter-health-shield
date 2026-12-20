import { useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, Monitor, Moon, Sun, Type, X, Settings2, Activity } from 'lucide-react'
import { useLanguage } from '../language'

const choices = [
  ['system', 'System', Monitor],
  ['light', 'Light', Sun],
  ['dark', 'Dark', Moon],
] as const

interface Preferences {
  theme: typeof choices[number][0]
  large: boolean
  reduce: boolean
}

function current(): Preferences {
  const { theme, large, reduce } = document.documentElement.dataset
  return {
    theme: theme === 'light' || theme === 'dark' ? theme : 'system',
    large: large === 'true', reduce: reduce === 'true',
  }
}

export default function DisplayPreferences() {
  const { t } = useLanguage()
  const dialog = useRef<HTMLDialogElement>(null)
  const [prefs, setPrefs] = useState(current)
  const [temporary, setTemporary] = useState(false)

  function update(change: Partial<Preferences>) {
    const next = { ...prefs, ...change }
    setPrefs(next)
    const root = document.documentElement
    root.setAttribute('data-theme', next.theme)
    root.setAttribute('data-large', String(next.large))
    root.setAttribute('data-reduce', String(next.reduce))
    try {
      localStorage.setItem('whs.display', JSON.stringify(next))
      setTemporary(false)
    } catch { setTemporary(true) }
  }

  return <>
    <button className="display-trigger" aria-haspopup="dialog" aria-label={t('Display settings')}
      title={t('Display settings')} onClick={() => dialog.current?.showModal()}>
      <Settings2 aria-hidden />
    </button>
    {createPortal(<dialog className="display-panel" ref={dialog} aria-labelledby="display-title"
      onKeyDown={event => event.stopPropagation()}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-2xl font-bold" id="display-title">{t('Display settings')}</h2>
        <button className="display-trigger" aria-label={t('Close')} onClick={() => dialog.current?.close()}>
          <X aria-hidden />
        </button>
      </div>
      <fieldset className="my-5">
        <legend className="mb-2 font-semibold">{t('Appearance')}</legend>
        <div className="theme-options">
          {choices.map(([value, label, Icon]) => <label key={value}>
            <input className="sr-only" type="radio" name="appearance" value={value}
              checked={prefs.theme === value} onChange={() => update({ theme: value })} />
            <Icon aria-hidden />{t(label)}
            {prefs.theme === value && <Check className="choice-check" size={16} aria-hidden />}
          </label>)}
        </div>
      </fieldset>
      <label className="preference-row">
        <Type aria-hidden />{t('Larger text')}
        <input type="checkbox" checked={prefs.large} onChange={e => update({ large: e.target.checked })} />
      </label>
      <label className="preference-row">
        <Activity aria-hidden />{t('Reduce motion')}
        <input type="checkbox" checked={prefs.reduce} onChange={e => update({ reduce: e.target.checked })} />
      </label>
      <p role="status" className="my-4 text-base text-slate-700">
        {temporary ? t('Changes apply until you reload.') : t('These settings apply to this browser.')}
      </p>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <a className="control text-emergency" href="tel:112">{t('Call 112')}</a>
        <button className="primary" onClick={() => dialog.current?.close()}>{t('Done')}</button>
      </div>
    </dialog>, document.body)}
  </>
}
