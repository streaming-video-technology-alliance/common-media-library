import { equal } from 'node:assert'
import { describe, it } from 'vite-plus/test'
import { createBitReader } from '../../src/avc/createBitReader.ts'
import { readSe } from '../../src/avc/readSe.ts'
import { createBitWriter, toBytes, writeUe } from './bitWriter.ts'

describe('readSe', () => {
	it('maps the codes 0 to 4 to 0, 1, -1, 2, -2', () => {
		const writer = createBitWriter()
		for (let codeNum = 0; codeNum <= 4; codeNum++) {
			writeUe(writer, codeNum)
		}
		const reader = createBitReader(toBytes(writer))
		const values = [readSe(reader), readSe(reader), readSe(reader), readSe(reader), readSe(reader)]
		equal(values.join(), '0,1,-1,2,-2')
		equal(Object.is(values[0], 0), true)
	})

	it('reads the largest values', () => {
		const writer = createBitWriter()
		writeUe(writer, 4294967293)
		writeUe(writer, 4294967294)
		const reader = createBitReader(toBytes(writer))
		equal(readSe(reader), 2147483647)
		equal(readSe(reader), -2147483647)
	})

	it('sets the error and returns 0 when the data ends', () => {
		const reader = createBitReader(new Uint8Array([0x00]))
		equal(readSe(reader), 0)
		equal(reader.error, true)
	})
})
