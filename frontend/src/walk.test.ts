import { expect, it } from 'vitest'
import { findStart, overlapMinutes } from './api/walk'

const at = (time: string) => '2026-12-19T' + time + ':00+05:30'
const usual = { at: at('06:00'), temperatureC: 8, pm25: 95 }
const later = { at: at('08:00'), temperatureC: 12, pm25: 82 }

it('merges overlapping and repeated windows, clips edges and rejects inverted periods', () => {
  const first = { start: at('05:45'), end: at('06:12') }
  const second = { start: at('06:10'), end: at('06:24') }
  expect(overlapMinutes(usual.at, [second, first, first])).toBe(24)
  expect(overlapMinutes(at('06:24'), [second])).toBe(0)
  expect(overlapMinutes(usual.at, [{ start: first.end, end: first.start }])).toBeUndefined()
})

it('uses the earliest strict improvement inside the available delay', () => {
  const hours = [{ ...later, at: at('09:00') }, later, usual]
  expect(findStart(hours, usual, 1, []).match).toBeUndefined()
  expect(findStart(hours, usual, 2, []).match).toEqual(later)
  expect(findStart(hours, usual, 4, []).match).toEqual(later)
  expect(findStart(hours, usual, 2, [{ start: at('08:00'), end: at('08:01') }]).match).toBeUndefined()
})

it('does not assume missing, equal or higher pollution is an improvement', () => {
  for (const pm25 of [undefined, NaN, -1, 95, 99]) {
    expect(findStart([{ ...later, pm25 }], usual, 4, []).match).toBeUndefined()
  }
  expect(findStart([later], { ...usual, pm25: undefined }, 4, []).match).toBeUndefined()
  expect(findStart([{ ...later, temperatureC: 7 }], usual, 4, []).match).toBeUndefined()
})
