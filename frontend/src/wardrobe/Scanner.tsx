import { useLanguage } from '../language'
import { useEffect, useRef, useState } from 'react'
import { ScanLine } from 'lucide-react'
import CameraPanel from './CameraPanel'
import { accepted, preview } from './image'
import { reviewLabel } from './recognition'
import { garments, type ClothingRecognitionProvider, type ClothingScanResult, type Garment } from './types'

interface Props {
  provider?: ClothingRecognitionProvider
  confirm: (garment: Garment, source: string) => void
}

export default function Scanner({ provider, confirm }: Props) {
  const { t, display } = useLanguage()
  const [photo, setPhoto] = useState<{ file: File; url: string }>()
  const [result, setResult] = useState<ClothingScanResult>()
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const request = useRef(0)
  const picker = useRef<HTMLInputElement>(null)
  useEffect(() => () => { request.current++ }, [])
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.url) }, [photo])

  function reset() {
    request.current++
    setPhoto(undefined)
    setResult(undefined)
    setError('')
    setBusy('')
  }
  async function select(file?: File) {
    if (!file) return
    reset()
    const id = request.current
    setBusy('Checking photo…')
    try {
      const url = await preview(file)
      if (id === request.current) setPhoto({ file, url })
      else URL.revokeObjectURL(url)
    } catch (err) {
      if (id === request.current) setError(err instanceof Error ? err.message : 'Photo unavailable.')
    } finally {
      if (id === request.current) setBusy('')
    }
  }
  async function scan() {
    if (!photo || !provider) return
    const id = ++request.current
    setError('')
    setResult(undefined)
    try {
      setBusy('Preparing photo…')
      await provider.prepare()
      if (id !== request.current) return
      setBusy('Analysing garments…')
      const found = await provider.analyze(photo.file)
      if (id === request.current) setResult(found)
    } catch {
      if (id === request.current) setError('Recognition unavailable. Use manual selection below.')
    } finally {
      if (id === request.current) setBusy('')
    }
  }
  return <section className="panel space-y-4" aria-labelledby="scanner">
    <h2 id="scanner" className="flex items-center gap-3 text-2xl font-bold"><ScanLine aria-hidden />{t("Smart Clothes Scanner")}</h2>
    <p className="rounded-xl bg-amber-50 p-4 text-warning">{t("Your preview stays on this device.")}{display(provider && ' Only “Send photo for analysis” shares this image with AWS Rekognition. Use clothing-only photos without faces or private details. Review each suggestion.')}</p>
    <p>{t("Use the preview to check your outfit or skip straight to the checklist. JPEG, PNG or WebP up to 10 MB.")}</p>
    <input hidden aria-label={t("Outfit file")} type="file" accept={accepted} ref={picker} onChange={e => {
      void select(e.currentTarget.files?.[0])
      e.currentTarget.value = ''
    }} />
    <CameraPanel replace={!!photo} upload={() => picker.current?.click()} onPhoto={select} />
    {photo && <>
      <img className="max-h-72 w-full rounded-xl bg-ice object-contain" alt={t("Your selected outfit preview")} src={photo.url} />
      <div className="flex flex-wrap gap-2">
        {provider && <button className="primary bg-pine" disabled={!!busy} onClick={scan}>{t("Send photo for analysis")}</button>}
        <button className="control text-ocean underline" onClick={reset}>{t("Remove photo")}</button>
      </div>
      <p className="text-base">{t("Removing the photo keeps your confirmed checklist.")}</p>
    </>}
    {busy && <p role="status">{display(busy)}</p>}
    {error && <p role="alert" className="text-warning">{display(error)}</p>}
    {result && <div className="space-y-3">
      <h3 className="text-xl font-bold">{t("Model detections · Review each item")}</h3>
      {!result.detections.length && <p>{t("No garments detected. Add items manually.")}</p>}
      {result.detections.map((item, i) => {
        const label = reviewLabel(item)
        return <form key={i} className="rounded-xl bg-ice p-3" onSubmit={e => {
          e.preventDefault()
          const chosen = garments.find(g => g === new FormData(e.currentTarget).get('item'))
          if (chosen) confirm(chosen, chosen !== label ? 'Manual correction' : 'Model suggestion confirmed')
        }}>
          <label className="block">{t("Item")} {display(i + 1)} · {display(label === 'Unknown' ? 'Cannot determine' : label)}
            {result.source === 'model' && item.confidence != null && ' ' + t('· Model confidence') + ' ' + Math.round(item.confidence * 100) + '%'}
            <select className="entry" name="item" required defaultValue={label === 'Unknown' ? '' : label}>
              <option value="">{t("Unknown or unobservable")}</option>
              {garments.map(g => <option key={g} value={g}>{display(g)}</option>)}
            </select>
          </label>
          <button className="control text-pine underline">{t("Confirm item")} {display(i + 1)}</button>
        </form>
      })}
    </div>}
  </section>
}
