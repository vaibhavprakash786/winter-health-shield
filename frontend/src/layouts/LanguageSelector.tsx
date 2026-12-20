import { selectLanguage, useLanguage } from '../language'
import DisplayPreferences from './DisplayPreferences'

export default function LanguageSelector() {
  const { language } = useLanguage()
  return <div className="flex flex-wrap items-center gap-2">
    <div role="group" aria-label={language === 'hi-IN' ? 'भाषा' : 'Language'}
    className="inline-flex rounded-xl border border-blue-200 bg-ice p-1">
    {(['en-IN', 'hi-IN'] as const).map(code => <button type="button" key={code}
      lang={code} aria-pressed={language === code} onClick={() => selectLanguage(code)}
      className="min-h-11 rounded-lg px-3 font-semibold text-ocean aria-pressed:bg-ocean aria-pressed:text-white">
      {code === 'en-IN' ? 'English' : 'हिन्दी'}
    </button>)}
    </div>
    <DisplayPreferences />
  </div>
}
