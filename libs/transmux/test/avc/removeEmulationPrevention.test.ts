import { deepEqual, equal, notEqual } from 'node:assert'
import { describe, it } from 'vite-plus/test'
import { removeEmulationPrevention } from '../../src/avc/removeEmulationPrevention.ts'

describe('removeEmulationPrevention', () => {
	it('returns the same object when the data has no emulation prevention byte', () => {
		const data = new Uint8Array([0x67, 0x00, 0x00, 0x04, 0x03, 0x00, 0x03])
		equal(removeEmulationPrevention(data), data)
	})

	it('removes one emulation prevention byte', () => {
		const data = new Uint8Array([0x67, 0x00, 0x00, 0x03, 0x01, 0xaa])
		const result = removeEmulationPrevention(data)
		notEqual(result, data)
		deepEqual(Array.from(result), [0x67, 0x00, 0x00, 0x01, 0xaa])
	})

	it('removes several emulation prevention bytes, also in a row', () => {
		const data = new Uint8Array([
			0x00, 0x00, 0x03, 0x00, 0x00, 0x03, 0x02, 0x11, 0x00, 0x00, 0x03, 0x03,
		])
		deepEqual(
			Array.from(removeEmulationPrevention(data)),
			[0x00, 0x00, 0x00, 0x00, 0x02, 0x11, 0x00, 0x00, 0x03],
		)
	})

	it('removes an emulation prevention byte at the end', () => {
		const data = new Uint8Array([0x67, 0x10, 0x00, 0x00, 0x03])
		deepEqual(Array.from(removeEmulationPrevention(data)), [0x67, 0x10, 0x00, 0x00])
	})

	it('does not change the input', () => {
		const data = new Uint8Array([0x00, 0x00, 0x03, 0x01])
		removeEmulationPrevention(data)
		deepEqual(Array.from(data), [0x00, 0x00, 0x03, 0x01])
	})
})
