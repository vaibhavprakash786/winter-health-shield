import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import Scanner from './wardrobe/Scanner'

function fakeStream(id = 'back') {
  const track = Object.assign(new EventTarget(), {
    stop: vi.fn(), readyState: 'live',
    getSettings: () => ({ deviceId: id, facingMode: id === 'back' ? 'environment' : 'user' }),
  })
  const stream = Object.assign(new EventTarget(), { getTracks: () => [track], getVideoTracks: () => [track] })
  return { stream: stream as unknown as MediaStream, track }
}

const getUserMedia = vi.fn<MediaDevices['getUserMedia']>()
const click = (name: string) => fireEvent.click(screen.getByText(name))
const mount = () => render(<Scanner confirm={vi.fn()} />)
async function start() {
  const camera = fakeStream()
  getUserMedia.mockResolvedValueOnce(camera.stream)
  const view = mount()
  expect(getUserMedia).not.toHaveBeenCalled()
  click('Open camera')
  await screen.findByText('Capture photo')
  return { ...camera, ...view }
}

beforeEach(() => {
  getUserMedia.mockReset()
  vi.stubGlobal('isSecureContext', true)
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: {
    getUserMedia, enumerateDevices: async () => ['back', 'front'].map(deviceId => ({ kind: 'videoinput', deviceId })),
  } })
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
  vi.spyOn(HTMLMediaElement.prototype, 'readyState', 'get').mockReturnValue(4)
  vi.spyOn(HTMLVideoElement.prototype, 'videoWidth', 'get').mockReturnValue(640)
  vi.spyOn(HTMLVideoElement.prototype, 'videoHeight', 'get').mockReturnValue(480)
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage: vi.fn() } as unknown as CanvasRenderingContext2D)
})

afterEach(() => {
  cleanup()
  Reflect.deleteProperty(navigator, 'mediaDevices')
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('requests only video, switches after releasing the first camera and closes the second', async () => {
  const first = await start()
  expect(getUserMedia).toHaveBeenCalledWith({ audio: false, video: { facingMode: { ideal: 'environment' } } })
  const second = fakeStream('front')
  getUserMedia.mockResolvedValueOnce(second.stream)
  click('Switch camera')
  expect(first.track.stop).toHaveBeenCalledOnce()
  expect(getUserMedia).toHaveBeenLastCalledWith({ audio: false, video: { facingMode: { ideal: 'user' }, deviceId: { ideal: 'front' } } })
  await screen.findByText('Capture photo')
  click('Close camera')
  expect(second.track.stop).toHaveBeenCalledOnce()
})

it.each([
  ['NotAllowedError', /access was blocked/], ['NotFoundError', /No matching camera/],
  ['NotReadableError', /in use/], ['UnexpectedError', /Could not start/],
] as const)('handles %s while keeping upload available', async (name, pattern) => {
  getUserMedia.mockRejectedValueOnce(new DOMException('', name))
  mount()
  click('Open camera')
  expect((await screen.findByRole('alert')).textContent).toMatch(pattern)
  expect(screen.getByText('Upload photo')).toBeTruthy()
})

it('explains insecure LAN and unsupported browsers without requesting permission', () => {
  mount()
  vi.stubGlobal('isSecureContext', false)
  click('Open camera')
  expect(screen.getByRole('alert').textContent).toContain('HTTPS or localhost')
  vi.stubGlobal('isSecureContext', true)
  Reflect.deleteProperty(navigator, 'mediaDevices')
  click('Open camera')
  expect(screen.getByRole('alert').textContent).toContain('does not support')
  expect(getUserMedia).not.toHaveBeenCalled()
})

it('stops on capture, starts again on retake and validates the accepted file', async () => {
  const first = await start()
  click('Capture photo')
  expect(first.track.stop).toHaveBeenCalledOnce()
  const second = fakeStream()
  getUserMedia.mockResolvedValueOnce(second.stream)
  click('Retake photo')
  await screen.findByText('Capture photo')
  click('Capture photo')
  expect(second.track.stop).toHaveBeenCalledOnce()
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(callback => callback(new Blob([])))
  click('Use this photo')
  expect((await screen.findByRole('alert')).textContent).toContain('10 MB')
  expect(screen.queryByText('Send photo for analysis')).toBeNull()
})

it('releases a stream that arrives after navigation', async () => {
  let resolve!: (s: MediaStream) => void
  getUserMedia.mockImplementationOnce(() => new Promise(done => { resolve = done }))
  const view = mount()
  click('Open camera')
  view.unmount()
  const late = fakeStream()
  resolve(late.stream)
  await waitFor(() => expect(late.track.stop).toHaveBeenCalledOnce())
})

it('stops the live track on unmount', async () => {
  const view = await start()
  view.unmount()
  expect(view.track.stop).toHaveBeenCalledOnce()
})

it('handles interrupted streams', async () => {
  const { track } = await start()
  act(() => { track.dispatchEvent(new Event('ended')) })
  expect((await screen.findByRole('alert')).textContent).toMatch(/interrupted/)
  expect(track.stop).toHaveBeenCalledOnce()
})

it('recovers from switching failure', async () => {
  const view = await start()
  getUserMedia.mockRejectedValueOnce(new DOMException('', 'NotReadableError'))
  click('Switch camera')
  expect((await screen.findByRole('alert')).textContent).toContain('switch failed')
  expect(view.track.stop).toHaveBeenCalledOnce()
})
