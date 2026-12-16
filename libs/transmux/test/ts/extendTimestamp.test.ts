import { equal } from 'node:assert'
import { describe, it } from 'vite-plus/test'
import { extendTimestamp } from '../../src/ts/extendTimestamp.ts'

const WRAP = 2 ** 33

describe('extendTimestamp', () => {
	it('extends a timestamp after a forward rollover', () => {
		equal(extendTimestamp(100, WRAP - 3000), WRAP + 100)
		equal(extendTimestamp(100, 5 * WRAP - 3000), 5 * WRAP + 100)
	})

	it('keeps a backward step across the rollover before the rollover', () => {
		equal(extendTimestamp(WRAP - 3000, WRAP + 100), WRAP - 3000)
		equal(extendTimestamp(WRAP - 3000, 100), -3000)
	})

	it('keeps a timestamp near the reference', () => {
		equal(extendTimestamp(1000, 900), 1000)
		equal(extendTimestamp(WRAP + 2 ** 32, WRAP), WRAP + 2 ** 32)
		equal(extendTimestamp(2 ** 32 + 1, 0), 2 ** 32 + 1 - WRAP)
	})

	it('keeps the first timestamp after reset() with no argument', () => {
		equal(extendTimestamp(WRAP - 1, undefined), WRAP - 1)
		equal(extendTimestamp(0, undefined), 0)
	})

	it('uses the expectedTime of reset(expectedTime) as the reference', () => {
		equal(extendTimestamp(5000, 3 * WRAP + 4000), 3 * WRAP + 5000)
		equal(extendTimestamp(WRAP - 1000, 3 * WRAP + 4000), 3 * WRAP - 1000)
		equal(extendTimestamp(5000, 0), 5000)
	})

	it('can return a time below 0 after reset(expectedTime)', () => {
		equal(extendTimestamp(WRAP - 1000, 500), -1000)
	})
})
