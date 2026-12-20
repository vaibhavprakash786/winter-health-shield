import { expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { apiFetch } from './api/transport'
import PlannerBackup from './components/planner/PlannerBackup'

vi.mock('./api/transport', () => ({ cloud: true, apiFetch: vi.fn() }))

it('waits for an explicit backup and restores only after confirmation', async () => {
  const snapshot = { day: '2026-12-17', prefs: { disabledIds: [], timeOverrides: {}, customActivities: [] },
    medications: [], readings: [], done: {} }
  const restore = vi.fn()
  const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
  vi.mocked(apiFetch).mockImplementation(async () => Response.json({ revision: 'v1', snapshot }))
  render(<PlannerBackup email="one@example.com" snapshot={snapshot} restore={restore} />)
  expect(apiFetch).not.toHaveBeenCalled()
  fireEvent.click(screen.getByText('Save account backup'))
  await screen.findByText('Backup saved.')
  expect(JSON.parse(String(vi.mocked(apiFetch).mock.calls[0]![1].body)).snapshot).toEqual(snapshot)
  fireEvent.click(screen.getByText('Restore backup'))
  await screen.findByText('Delete backup')
  await vi.waitFor(() => expect(confirm).toHaveBeenCalledOnce())
  expect(restore).not.toHaveBeenCalled()
  fireEvent.click(screen.getByText('Restore backup'))
  await screen.findByText('Backup restored.')
  expect(restore).toHaveBeenCalledWith(snapshot)
  confirm.mockRestore()
})
