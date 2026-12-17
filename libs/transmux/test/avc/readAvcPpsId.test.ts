import { equal } from 'node:assert'
import { describe, it } from 'vite-plus/test'
import { readAvcPpsId } from '../../src/avc/readAvcPpsId.ts'
import { createBitWriter, toRbsp, writeU, writeUe } from './bitWriter.ts'

function buildPps(id: number): Uint8Array {
	const writer = createBitWriter()
	writeU(writer, 0x68, 8)
	writeUe(writer, id) // pic_parameter_set_id
	writeUe(writer, 0) // seq_parameter_set_id
	return toRbsp(writer)
}

describe('readAvcPpsId', () => {
	it('reads the pic_parameter_set_id', () => {
		for (const id of [0, 1, 2, 31, 254, 255]) {
			equal(readAvcPpsId(buildPps(id)), id)
		}
	})

	it('reads the id of a PPS of an encoder', () => {
		equal(readAvcPpsId(new Uint8Array([0x68, 0xef, 0xbc, 0xb0])), 0)
	})

	it('returns -1 for an id above 255', () => {
		equal(readAvcPpsId(buildPps(256)), -1)
	})

	it('returns -1 for a PPS with no id', () => {
		equal(readAvcPpsId(new Uint8Array([0x68])), -1)
		equal(readAvcPpsId(new Uint8Array([0x68, 0x00])), -1)
	})
})
