import type { Advisory } from './dashboard'

export interface PreviewRecord extends Pick<Advisory, 'id' | 'title' | 'level' | 'start' | 'end'> {
  timestamp: string
  channel: 'Email'
  status: 'Preview only'
}

export interface HistoryService {
  list(): readonly PreviewRecord[]
  record(advisory: Advisory, clock: string): void
  clear(): void
}

export function createHistory(): HistoryService {
  let records: PreviewRecord[] = []
  return {
    list: () => records,
    record({ id, title, level, start, end }, timestamp) {
      // One entry per fictional bulletin. Never retain recipient or profile fields.
      records = [
        { id, title, level, start, end, timestamp, channel: 'Email', status: 'Preview only' },
        ...records.filter(record => record.id !== id),
      ]
    },
    clear() { records = [] },
  }
}
