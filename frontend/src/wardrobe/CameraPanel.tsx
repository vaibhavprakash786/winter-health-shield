import { useLanguage } from '../language'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Camera, ImagePlus, SwitchCamera, X } from 'lucide-react'

type Facing = 'environment' | 'user'
type Phase = 'closed' | 'starting' | 'live' | 'review' | 'saving'
interface Props {
  replace: boolean
  upload: () => void
  onPhoto: (file: File) => void
}

function message(error: unknown) {
  switch ((error as DOMException)?.name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return 'Camera access was blocked. Allow camera access in your browser site settings and device privacy settings, then try again.'
    case 'NotFoundError':
    case 'OverconstrainedError':
      return 'No matching camera was found. Connect a webcam or check your device settings.'
    case 'NotReadableError':
    case 'AbortError':
      return 'The camera may be in use. Close other camera apps or tabs and try again.'
    default:
      return 'Could not start the camera. Check your device and try again.'
  }
}

function stop(stream: MediaStream | null) {
  stream?.getTracks().forEach(track => track.stop())
}

export default function CameraPanel({ replace, upload, onPhoto }: Props) {
  const { display, t } = useLanguage()
  const [phase, setPhase] = useState<Phase>('closed')
  const [error, setError] = useState('')
  const [multiple, setMultiple] = useState(false)
  const video = useRef<HTMLVideoElement>(null)
  const frame = useRef<HTMLCanvasElement>(null)
  const stream = useRef<MediaStream | null>(null)
  const generation = useRef(0)
  const facing = useRef<Facing>('environment')
  const devices = useRef<string[]>([])
  const button = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const timer = useRef<number | undefined>(undefined)

  // A permission prompt can resolve long after the user closes the panel.
  const release = useCallback(() => {
    generation.current++
    window.clearTimeout(timer.current)
    stop(stream.current)
    stream.current = null
    if (video.current) video.current.srcObject = null
  }, [])

  const close = useCallback((reason = '') => {
    release()
    if (frame.current) frame.current.width = 0
    setPhase('closed')
    setError(reason)
  }, [release])

  useEffect(() => {
    function leave() { close() }
    function hide() {
      if (document.hidden && (stream.current || phase === 'starting')) close('Camera paused. Open it again when ready.')
    }
    window.addEventListener('pagehide', leave)
    document.addEventListener('visibilitychange', hide)
    return () => {
      window.removeEventListener('pagehide', leave)
      document.removeEventListener('visibilitychange', hide)
    }
  }, [close, phase])
  useEffect(() => release, [release])
  useEffect(() => {
    if (phase === 'live' || phase === 'review') {
      panel.current?.focus({ preventScroll: true })
      panel.current?.scrollIntoView?.({ block: 'start' })
    }
  }, [phase])

  async function open(switching = false) {
    const current = stream.current?.getVideoTracks()[0]?.getSettings()
    const previous = current?.deviceId
    const streamFacing = current?.facingMode
    const target = switching ? (facing.current === 'user' ? 'environment' : 'user') : facing.current
    close()
    if (!window.isSecureContext) return setError('Camera access needs HTTPS or localhost. A local network address over HTTP cannot open the camera.')
    const media = navigator.mediaDevices
    if (!media?.getUserMedia) return setError('This browser does not support live camera access. Try a recent browser.')
    const id = generation.current
    setPhase('starting')
    const failed = (reason: string) => {
      if (id === generation.current) close((switching ? 'Camera switch failed. ' : '') + reason)
    }
    try {
      const available = devices.current
      const nextDevice = available[(available.indexOf(previous ?? '') + 1) % available.length]
      const constraints: MediaTrackConstraints = { facingMode: { ideal: target } }
      if (switching && previous && nextDevice && (!streamFacing || available.length === 2))
        constraints.deviceId = { ideal: nextDevice }
      // getUserMedia is the authoritative permission check, including on Safari.
      const next = await media.getUserMedia({ audio: false, video: constraints })
      if (id !== generation.current || !video.current) return stop(next)
      stream.current = next
      const track = next.getVideoTracks()[0]
      if (!track || track.readyState === 'ended') return failed('Camera stream interrupted. Please reopen it.')
      const settings = track.getSettings()
      if (switching && previous && settings.deviceId === previous) return failed('No other accessible camera was found.')
      facing.current = settings.facingMode === 'user' || settings.facingMode === 'environment' ? settings.facingMode : target
      const interrupted = () => failed('Camera stream interrupted. Please reopen it.')
      track.addEventListener('ended', interrupted, { once: true })
      track.addEventListener('mute', interrupted, { once: true })
      next.addEventListener('inactive', interrupted, { once: true })
      setMultiple(!!settings.facingMode)
      media.enumerateDevices?.().then(list => {
        if (id !== generation.current) return
        devices.current = list.filter(d => d.kind === 'videoinput').map(d => d.deviceId)
        setMultiple(devices.current.length > 1)
      }).catch(() => { /* Facing mode remains usable without a device list. */ })
      const player = video.current
      player.muted = true
      player.srcObject = next
      timer.current = window.setTimeout(() => failed('Preview timed out. Please reopen the camera.'), 15000)
      await player.play()
      if (id !== generation.current) return
      window.clearTimeout(timer.current)
      setPhase('live')
    } catch (err) {
      failed(message(err))
    }
  }

  function capture() {
    const player = video.current
    const canvas = frame.current
    if (!player?.videoWidth || !player.videoHeight || !canvas || player.readyState < 2)
      return close('No camera frame available. Reopen the camera and try again.')
    try {
      const scale = Math.min(1, 1920 / Math.max(player.videoWidth, player.videoHeight))
      canvas.width = Math.round(player.videoWidth * scale)
      canvas.height = Math.round(player.videoHeight * scale)
      const ctx = canvas.getContext('2d')
      if (!ctx) throw Error()
      ctx.drawImage(player, 0, 0, canvas.width, canvas.height)
      release()
      setPhase('review')
    } catch {
      close('Could not capture this frame. Try again or upload a photo.')
    }
  }

  function accept() {
    const id = generation.current
    setPhase('saving')
    try {
      frame.current!.toBlob(blob => {
        if (id !== generation.current) return
        if (!blob) return close('Could not save this photo. Try another capture.')
        close()
        onPhoto(new File([blob], 'outfit.jpg', { type: blob.type }))
      }, 'image/jpeg', 0.9)
    } catch {
      close('Could not save this photo. Try uploading instead.')
    }
  }

  const reviewing = phase === 'review' || phase === 'saving'
  const cancel = () => {
    close()
    button.current?.focus()
  }
  return <div className="space-y-3" onKeyDown={e => { if (e.key === 'Escape') cancel() }}>
    <div className="flex flex-wrap gap-3">
      <button ref={button} aria-expanded={phase !== 'closed'} aria-controls="camera-panel"
        className="control bg-pine text-white" onClick={() => phase === 'closed' ? open() : cancel()}>
        <Camera aria-hidden />{display(phase === 'closed' ? 'Open camera' : 'Close camera')}
      </button>
      <button className="control bg-ice text-ocean" onClick={() => { close(); upload() }}>
        <ImagePlus aria-hidden />{display(replace ? 'Replace photo' : 'Upload photo')}
      </button>
    </div>
    {error && <p role="alert" className="rounded-xl bg-orange-50 p-3 text-warning">{display(error)} {t("You can upload a photo or use the manual checklist.")}</p>}
    <div id="camera-panel" role="region" aria-label={t("Outfit camera")} ref={panel} tabIndex={-1}
      hidden={phase === 'closed'} className="scroll-mt-36 space-y-3 rounded-2xl bg-ice p-3">
      <p role="status">{display(reviewing ? 'Camera off. Check your photo before using it.' :
        phase === 'starting' ? 'Starting camera… Allow video access when prompted.' :
        'Live preview · Fit the whole outfit inside the guide, including shoes.')}</p>
      <div className="relative overflow-hidden rounded-xl bg-navy">
        <video ref={video} hidden={reviewing} autoPlay muted playsInline aria-label={t("Live outfit preview")}
          className="max-h-[55dvh] w-full object-contain" />
        {phase === 'live' && <div aria-hidden className="pointer-events-none absolute inset-[6%] rounded-xl border-2 border-dashed border-white/80" />}
        <canvas ref={frame} hidden={!reviewing} role="img" aria-label={t("Captured outfit photo")}
          className="max-h-[55dvh] w-full object-contain" />
      </div>
      <div className="flex flex-wrap gap-2">
        {phase === 'live' && <>
          <button className="control bg-pine text-white" onClick={capture}><Camera aria-hidden />{t("Capture photo")}</button>
          {multiple && <button className="control bg-white text-ocean" onClick={() => open(true)}><SwitchCamera aria-hidden />{t("Switch camera")}</button>}
        </>}
        {reviewing && <>
          <button className="control bg-pine text-white" disabled={phase === 'saving'} onClick={accept}>{t("Use this photo")}</button>
          <button className="control bg-white text-ocean" onClick={() => open()}>{t("Retake photo")}</button>
        </>}
        <button className="control text-ocean" onClick={cancel}><X aria-hidden />{t("Cancel")}</button>
      </div>
    </div>
  </div>
}
