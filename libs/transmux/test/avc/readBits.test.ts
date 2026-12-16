import { equal } from 'node:assert'
import { describe, it } from 'vite-plus/test'
import { createBitReader } from '../../src/avc/createBitReader.ts'
import { readBits } from '../../src/avc/readBits.ts'

describe('readBits', () => {
	it('reads bits across byte limits, most significant bit first', () => {
		const reader = createBitReader(new Uint8Array([0b1010_1100, 0b0101_0011]))
		equal(readBits(reader, 3), 0b101)
		equal(readBits(reader, 7), 0b0110_001)
		equal(readBits(reader, 6), 0b01_0011)
		equal(reader.position, 16)
		equal(reader.error, false)
	})

	it('reads 32 bits as an unsigned value', () => {
		const reader = createBitReader(new Uint8Array([0xff, 0xff, 0xff, 0xff]))
		equal(readBits(reader, 32), 4294967295)
	})

	it('starts at the given position', () => {
		const reader = createBitReader(new Uint8Array([0x0f, 0x80]), 4)
		equal(readBits(reader, 5), 0b1111_1)
	})

	it('sets the error and returns 0 when the data ends', () => {
		const reader = createBitReader(new Uint8Array([0xff]))
		equal(readBits(reader, 9), 0)
		equal(reader.error, true)
		equal(reader.position, 8)
		equal(readBits(reader, 1), 0)
		equal(reader.error, true)
	})
})
