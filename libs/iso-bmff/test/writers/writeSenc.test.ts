import {
	assert,
	createDefaultReaderConfig,
	createDefaultWriterConfig,
	describe,
	encodeSencSamples,
	it,
	readIsoBoxes,
	writeIsoBox,
	writeIsoBoxes,
	writeSenc,
	type SampleEncryptionBox,
} from '../util/box.ts'
import { boxBytes } from '../util/wideBoxes.ts'
import { writeWith } from '../util/writeWith.ts'

const BOX: SampleEncryptionBox = {
	type: 'senc',
	version: 0,
	flags: 0,
	sampleCount: 1,
	data: new Uint8Array(8),
}

describe('writeSenc', function () {
	it('should write the box that encodeSencSamples returns', function () {
		// #region example
		const senc = encodeSencSamples([
			{ initializationVector: new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]) },
		])
		const bytes = writeIsoBox(senc, { writers: { senc: writeSenc } })

		assert.deepStrictEqual(
			bytes,
			new Uint8Array([
				0, 0, 0, 24, 0x73, 0x65, 0x6e, 0x63, 0, 0, 0, 0, 0, 0, 0, 1, 1, 2, 3, 4, 5, 6, 7, 8,
			]),
		)
		// #endregion example
	})

	it('should write the source bytes of a box from a read', function () {
		for (const bytes of [
			boxBytes('senc', [0, 1], [0, 3], [1, 4], [7, 8]),
			boxBytes('senc', [0, 1], [2, 3], [1, 4], [7, 8], [1, 2], [3, 2], [4, 4]),
			// An empty subsample list, which encodeSencSamples rejects.
			boxBytes('senc', [0, 1], [2, 3], [1, 4], [7, 8], [0, 2]),
			// Samples with 0 bytes.
			boxBytes('senc', [0, 1], [0, 3], [281, 4]),
			// Bytes that do not match the count.
			boxBytes('senc', [0, 1], [0, 3], [9, 4], [7, 3]),
		]) {
			assert.deepStrictEqual(
				writeIsoBoxes(
					readIsoBoxes(bytes, createDefaultReaderConfig()),
					createDefaultWriterConfig(),
				),
				bytes,
			)
		}
	})

	it('should write the layout of version 0 for another version and for the flag 0x000001', function () {
		assert.deepStrictEqual(
			writeWith(writeSenc, { ...BOX, version: 1, flags: 1 }),
			boxBytes('senc', [1, 1], [1, 3], [1, 4], new Uint8Array(8)),
		)
	})

	it('should throw a RangeError for a value that does not fit its field', function () {
		assert.throws(() => writeWith(writeSenc, { ...BOX, sampleCount: 2 ** 32 }), RangeError)
		assert.throws(() => writeWith(writeSenc, { ...BOX, sampleCount: -1 }), RangeError)
	})
})
