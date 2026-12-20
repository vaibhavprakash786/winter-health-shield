import { useEffect, useRef, useState } from 'react'
import { Camera, ImagePlus, ScanLine } from 'lucide-react'
import { accepted, preview } from './image'
import { demoProvider, reviewLabel } from './recognition'
import { garments, type ClothingRecognitionProvider, type ClothingScanResult, type Garment } from './types'

interface Props {
  provider?: ClothingRecognitionProvider
  confirm: (garment: Garment, source: string) => void
}

export default function Scanner({ provider = demoProvider, confirm }: Props) {
  const [photo, setPhoto] = useState<{ file: File; url: string }>()
  const [result, setResult] = useState<ClothingScanResult>()
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const request = useRef(0)
  const camera = useRef<HTMLInputElement>(null)
  const picker = useRef<HTMLInputElement>(null)
  useEffect(() => {
    const input = camera.current
    const cancelled = () => setError('No camera photo received. Upload a photo or use the checklist.')
    input?.addEventListener('cancel', cancelled)
    return () => input?.removeEventListener('cancel', cancelled)
  }, [])
  useEffect(() => () => { request.current++ }, [])
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.url) }, [photo])

  function reset() {
    request.current++
    setPhoto(undefined)
    setResult(undefined)
    setError('')
    setBusy('')
  }
  async function select(input: HTMLInputElement) {
    const file = input.files?.[0]
    input.value = ''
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
    if (!photo) return
    const id = ++request.current
    setError('')
    setResult(undefined)
    try {
      setBusy(provider === demoProvider ? 'Loading demonstration…' : 'Loading model…')
      await provider.prepare()
      if (id !== request.current) return
      setBusy(provider === demoProvider ? 'Preparing fictional results…' : 'Analysing garments…')
      const found = await provider.analyze(photo.file)
      if (id === request.current) setResult(found)
    } catch {
      if (id === request.current) setError('Recognition unavailable. Use manual selection below.')
    } finally {
      if (id === request.current) setBusy('')
    }
  }
  return <section className="panel space-y-4" aria-labelledby="scanner">
    <h2 id="scanner" className="flex items-center gap-3 text-2xl font-bold"><ScanLine aria-hidden />Smart Clothes Scanner</h2>
    <p className="rounded-xl bg-amber-50 p-4 text-warning"><strong>Demonstration scanner.</strong> Fixed examples only. Your photo stays on this device and is never analysed or uploaded.</p>
    <p>Use the preview to check your outfit or skip straight to the checklist. JPEG, PNG or WebP up to 10 MB.</p>
    <input hidden aria-label="Outfit file" type="file" accept={accepted} ref={picker} onChange={e => select(e.currentTarget)} />
    <input hidden aria-label="Camera file" type="file" capture="environment" accept={accepted} ref={camera}
      onChange={e => select(e.currentTarget)} />
    <div className="flex flex-wrap gap-3">
      <button className="control bg-pine text-white" onClick={() => picker.current?.click()}>
        <ImagePlus aria-hidden />{photo ? 'Replace photo' : 'Upload photo'}
      </button>
      <button className="control bg-ice text-ocean" onClick={() => camera.current?.click()}><Camera aria-hidden />Take photo</button>
    </div>
    <p className="text-base">On supported phones, allow camera access when prompted. If denied or unavailable, use a saved photo or the manual checklist.</p>
    {photo && <>
      <img className="max-h-72 w-full rounded-xl bg-ice object-contain" alt="Your selected outfit preview" src={photo.url} />
      <div className="flex flex-wrap gap-2">
        <button className="primary bg-pine" disabled={!!busy} onClick={scan}>Run demo scan</button>
        <button className="control text-ocean underline" onClick={reset}>Remove photo</button>
      </div>
      <p className="text-base">Removing the photo keeps your confirmed checklist.</p>
    </>}
    {busy && <p role="status">{busy}</p>}
    {error && <p role="alert" className="text-warning">{error}</p>}
    {result && <div className="space-y-3">
      <h3 className="text-xl font-bold">{result.source === 'demo' ? 'Fictional results · Review each example' : 'Model detections · Review each item'}</h3>
      {!result.detections.length && <p>No garments detected. Add items manually.</p>}
      {result.detections.map((item, i) => {
        const label = reviewLabel(item)
        return <form key={i} className="rounded-xl bg-ice p-3" onSubmit={e => {
          e.preventDefault()
          const chosen = garments.find(g => g === new FormData(e.currentTarget).get('item'))
          if (chosen) confirm(chosen, chosen !== label ? 'Manual correction' : result.source === 'demo' ? 'Confirmed from demo' : 'Model suggestion confirmed')
        }}>
          <label className="block">Item {i + 1} · {label === 'Unknown' ? 'Cannot determine' : label}
            {result.source === 'model' && item.confidence != null && ' · Model confidence ' + Math.round(item.confidence * 100) + '%'}
            <select className="entry" name="item" required defaultValue={label === 'Unknown' ? '' : label}>
              <option value="">Unknown or unobservable</option>
              {garments.map(g => <option key={g}>{g}</option>)}
            </select>
          </label>
          <button className="control text-pine underline">Confirm item {i + 1}</button>
        </form>
      })}
    </div>}
  </section>
}
