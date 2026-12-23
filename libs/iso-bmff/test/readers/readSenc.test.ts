import {
	assert,
	createDefaultReaderConfig,
	createDefaultWriterConfig,
	decodeSencSamples,
	describe,
	isIsoBoxType,
	it,
	readIsoBoxes,
	readSenc,
	seekIsoBox,
	writeIsoBoxes,
	type IsoBoxMap,
	type SampleEncryptionBox,
} from '../util/box.ts'
import { expectType, type Equal } from '../util/expectType.ts'
import { boxBytes } from '../util/wideBoxes.ts'

describe('readSenc', function () {
	it('should read the count and the bytes of the samples', function () {
		// #region example
		// A senc box with a sample_count of 1. The sample has an initialization vector of 8 bytes.
		const bytes = new Uint8Array([
			0, 0, 0, 24, 0x73, 0x65, 0x6e, 0x63, 0, 0, 0, 0, 0, 0, 0, 1, 1, 2, 3, 4, 5, 6, 7, 8,
		])
		const [box] = readIsoBoxes(bytes, { readers: { senc: readSenc } })

		assert.ok(isIsoBoxType('senc', box))
		assert.strictEqual(box.sampleCount, 1)
		assert.deepStrictEqual(box.data, new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]))

		// The size of the initialization vectors is `defaultPerSampleIvSize` of the tenc box.
		const [sample] = decodeSencSamples(box, 8)

		assert.deepStrictEqual(sample.initializationVector, new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]))
		// #endregion example
	})

	it('should return a view of the input', function () {
		const bytes = boxBytes('senc', [0, 1], [2, 3], [1, 4], [1, 2], [3, 2], [4, 4])
		const [box] = readIsoBoxes(bytes, createDefaultReaderConfig())

		assert.deepStrictEqual(box, {
			type: 'senc',
			version: 0,
			flags: 2,
			sampleCount: 1,
			data: new Uint8Array([0, 1, 0, 3, 0, 0, 0, 4]),
		})
		assert.ok(isIsoBoxType('senc', box))
		assert.strictEqual(box.data.buffer, bytes.buffer)
		assert.strictEqual(box.data.byteOffset, 16)
	})

	it('should read only the bytes of the box', function () {
		const senc = boxBytes('senc', [0, 1], [0, 3], [1, 4], [7, 8])
		const traf = boxBytes('traf', senc, boxBytes('free', [9, 4]))
		const cursor = seekIsoBox(traf, ['traf', 'senc'])

		assert.ok(cursor)
		assert.deepStrictEqual(readSenc(cursor)?.data, new Uint8Array([0, 0, 0, 0, 0, 0, 0, 7]))
		assert.strictEqual(cursor.pos, cursor.end)
	})

	it('should return a box with no samples and no bytes', function () {
		const [box] = readIsoBoxes(boxBytes('senc', [0, 1], [0, 3], [0, 4]), {
			readers: { senc: readSenc },
		})

		assert.ok(isIsoBoxType('senc', box))
		assert.strictEqual(box.sampleCount, 0)
		assert.strictEqual(box.data.length, 0)
	})

	// PIFF 1.1 defines the flag 0x000001 for its uuid form of the box.
	for (const flags of [1, 3]) {
		it(`should return undefined, and a raw box in a list, for the flags ${flags}`, function () {
			const bytes = boxBytes('senc', [0, 1], [flags, 3], [1, 3], [8, 1], new Uint8Array(16), [0, 4])
			const cursor = seekIsoBox(bytes, ['senc'])

			assert.ok(cursor)
			assert.strictEqual(readSenc(cursor), undefined)

			const boxes = readIsoBoxes(bytes, createDefaultReaderConfig())

			assert.deepStrictEqual(boxes, [{ type: 'senc', bytes, headerSize: 8 }])
			assert.deepStrictEqual(writeIsoBoxes(boxes, createDefaultWriterConfig()), bytes)
		})
	}

	it('should read a box with an unknown flag that does not change the layout', function () {
		const bytes = boxBytes('senc', [0, 1], [0x800004, 3], [1, 4], [7, 8])
		const [box] = readIsoBoxes(bytes, createDefaultReaderConfig())

		assert.ok(isIsoBoxType('senc', box))
		assert.strictEqual(box.flags, 0x800004)
		assert.deepStrictEqual(decodeSencSamples(box, 8), [
			{
				initializationVector: new Uint8Array([0, 0, 0, 0, 0, 0, 0, 7]),
				subsamples: undefined,
			},
		])
		assert.deepStrictEqual(writeIsoBoxes([box], createDefaultWriterConfig()), bytes)
	})

	it('should have the senc key in IsoBoxMap', function () {
		expectType<Equal<IsoBoxMap['senc'], SampleEncryptionBox>>(true)
	})

	it('should throw a RangeError for a box with no sample count', function () {
		assert.throws(
			() => readIsoBoxes(boxBytes('senc', [0, 1], [0, 3]), { readers: { senc: readSenc } }),
			RangeError,
		)
	})
})
