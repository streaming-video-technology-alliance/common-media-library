import { equal } from 'node:assert'
import { describe, it } from 'vite-plus/test'
import { createBitReader } from '../../src/avc/createBitReader.ts'
import { readUe } from '../../src/avc/readUe.ts'
import { createBitWriter, toBytes, writeU, writeUe } from './bitWriter.ts'

describe('readUe', () => {
	it('reads the codes of the Exp-Golomb table', () => {
		// 1, 010, 011, 00100, 00111, 0001000
		const reader = createBitReader(new Uint8Array([0b1010_0110, 0b0100_0011, 0b1000_1000]))
		equal(readUe(reader), 0)
		equal(readUe(reader), 1)
		equal(readUe(reader), 2)
		equal(readUe(reader), 3)
		equal(readUe(reader), 6)
		equal(readUe(reader), 7)
		equal(reader.error, false)
	})

	it('reads values above 2^31 with 31 leading zero bits', () => {
		const writer = createBitWriter()
		writeUe(writer, 4294967294)
		writeUe(writer, 2147483648)
		const reader = createBitReader(toBytes(writer))
		equal(readUe(reader), 4294967294)
		equal(readUe(reader), 2147483648)
		equal(reader.error, false)
	})

	it('sets the error for more than 31 leading zero bits', () => {
		const writer = createBitWriter()
		writeU(writer, 0, 32)
		writeU(writer, 1, 1)
		writeU(writer, 0, 32)
		const reader = createBitReader(toBytes(writer))
		equal(readUe(reader), 0)
		equal(reader.error, true)
	})

	it('sets the error when the data ends in the prefix', () => {
		const reader = createBitReader(new Uint8Array([0x00]))
		equal(readUe(reader), 0)
		equal(reader.error, true)
	})

	it('sets the error when the data ends in the suffix', () => {
		const reader = createBitReader(new Uint8Array([0b0000_0010]))
		equal(readUe(reader), 0)
		equal(reader.error, true)
	})
})
