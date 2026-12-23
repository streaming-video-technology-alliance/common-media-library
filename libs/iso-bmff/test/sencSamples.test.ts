import {
	assert,
	createDefaultReaderConfig,
	createDefaultWriterConfig,
	decodeSencSamples,
	describe,
	encodeSencSamples,
	isIsoBoxType,
	it,
	readIsoBoxes,
	seekIsoBox,
	writeIsoBox,
	type MovieFragmentBox,
	type SampleAuxiliaryInformationOffsetsBox,
	type SampleAuxiliaryInformationSizesBox,
	type SampleEncryptionBox,
	type SampleEncryptionSample,
} from './util/box.ts'

const IV_1 = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8])
const IV_2 = new Uint8Array([9, 10, 11, 12, 13, 14, 15, 16])

const SAMPLES: SampleEncryptionSample[] = [
	{
		initializationVector: IV_1,
		subsamples: [
			{ bytesOfClearData: 10, bytesOfProtectedData: 100 },
			{ bytesOfClearData: 0xffff, bytesOfProtectedData: 0xffffffff },
		],
	},
	{
		initializationVector: IV_2,
		subsamples: [{ bytesOfClearData: 0, bytesOfProtectedData: 50 }],
	},
]

function senc(fields: Partial<SampleEncryptionBox>): SampleEncryptionBox {
	return { type: 'senc', version: 0, flags: 0, sampleCount: 0, data: new Uint8Array(0), ...fields }
}

function subsample(bytesOfClearData: number, bytesOfProtectedData: number): SampleEncryptionSample {
	return { subsamples: [{ bytesOfClearData, bytesOfProtectedData }] }
}

describe('decodeSencSamples', function () {
	it('should decode the initialization vector and the subsamples of a sample', function () {
		// #region decode
		// A box with the flag 0x000002 and one sample: an initialization vector of 8 bytes, a
		// subsample_count of 1, then 10 clear bytes and 256 protected bytes.
		const box: SampleEncryptionBox = {
			type: 'senc',
			version: 0,
			flags: 2,
			sampleCount: 1,
			data: new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 0, 1, 0, 10, 0, 0, 1, 0]),
		}

		// The size of the initialization vectors is `defaultPerSampleIvSize` of the tenc box.
		assert.deepStrictEqual(decodeSencSamples(box, 8), [
			{
				initializationVector: new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]),
				subsamples: [{ bytesOfClearData: 10, bytesOfProtectedData: 256 }],
			},
		])
		// #endregion decode
	})

	it('should return views of the data of the box', function () {
		// The data does not start at the first byte of its buffer.
		const data = new Uint8Array([0, 0, 0, ...IV_1, ...IV_2]).subarray(3)
		const samples = decodeSencSamples(senc({ sampleCount: 2, data }), 8)

		assert.deepStrictEqual(samples, [
			{ initializationVector: IV_1, subsamples: undefined },
			{ initializationVector: IV_2, subsamples: undefined },
		])
		assert.strictEqual(samples[1].initializationVector?.buffer, data.buffer)
		assert.strictEqual(samples[1].initializationVector.byteOffset, 11)
	})

	it('should decode the subsamples of a box from a read', function () {
		const bytes = writeIsoBox(encodeSencSamples(SAMPLES), createDefaultWriterConfig())
		const [box] = readIsoBoxes(bytes, createDefaultReaderConfig())

		assert.ok(isIsoBoxType('senc', box))
		assert.deepStrictEqual(decodeSencSamples(box, 8), SAMPLES)
	})

	it('should decode a vector of 16 bytes', function () {
		const data = new Uint8Array([...IV_1, ...IV_2])

		assert.deepStrictEqual(decodeSencSamples(senc({ sampleCount: 1, data }), 16), [
			{ initializationVector: data, subsamples: undefined },
		])
	})

	it('should decode samples with 0 bytes', function () {
		assert.deepStrictEqual(
			decodeSencSamples(senc({ sampleCount: 3 }), 0),
			Array.from({ length: 3 }, () => ({
				initializationVector: undefined,
				subsamples: undefined,
			})),
		)
	})

	it('should decode a box with no samples', function () {
		for (const flags of [0, 2]) {
			assert.deepStrictEqual(decodeSencSamples(senc({ flags }), 8), [])
		}
	})

	it('should decode an empty subsample list', function () {
		const data = new Uint8Array([...IV_1, 0, 0])

		assert.deepStrictEqual(decodeSencSamples(senc({ flags: 2, sampleCount: 1, data }), 8), [
			{ initializationVector: IV_1, subsamples: [] },
		])
	})

	it('should throw a RangeError for a size other than 0, 8, and 16', function () {
		for (const size of [-8, 1, 4, 7.5, 24, NaN]) {
			assert.throws(
				() => decodeSencSamples(encodeSencSamples(SAMPLES), size),
				new RangeError(`decodeSencSamples: perSampleIvSize must be 0, 8, or 16, received ${size}`),
			)
		}
	})

	it('should throw a RangeError for a size that does not match the data', function () {
		const lists = encodeSencSamples(SAMPLES)
		const plain = senc({ sampleCount: 2, data: new Uint8Array(16) })

		for (const size of [0, 16]) {
			assert.throws(() => decodeSencSamples(lists, size), RangeError)
			assert.throws(
				() => decodeSencSamples(plain, size),
				new RangeError(
					`decodeSencSamples: box.data must be the bytes of 2 samples with a perSampleIvSize of ${size}, received 16 bytes`,
				),
			)
		}
	})

	it('should throw a RangeError for data that ends early or late', function () {
		const box = encodeSencSamples(SAMPLES)

		for (let end = 0; end < box.data.length; end++) {
			const data = box.data.subarray(0, end)

			assert.throws(() => decodeSencSamples({ ...box, data }, 8), RangeError, `${end} bytes`)
		}

		const data = new Uint8Array([...box.data, 0])

		assert.throws(() => decodeSencSamples({ ...box, data }, 8), RangeError)
	})

	it('should throw a RangeError for a count above the data of the box', function () {
		const sampleCount = 0xffffffff

		for (const size of [0, 8, 16]) {
			assert.throws(
				() => decodeSencSamples(senc({ sampleCount, data: new Uint8Array(1) }), size),
				RangeError,
			)
			assert.throws(() => decodeSencSamples(senc({ sampleCount, flags: 2 }), size), RangeError)
		}
	})
})

describe('encodeSencSamples', function () {
	it('should encode a sample with a clear range and a protected range', function () {
		// #region encode
		const box = encodeSencSamples([
			{
				initializationVector: new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]),
				subsamples: [{ bytesOfClearData: 10, bytesOfProtectedData: 256 }],
			},
		])

		assert.deepStrictEqual(box, {
			type: 'senc',
			version: 0,
			flags: 2,
			sampleCount: 1,
			data: new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 0, 1, 0, 10, 0, 0, 1, 0]),
		})
		// #endregion encode
	})

	it('should return the source samples after an encode and a decode', function () {
		assert.deepStrictEqual(decodeSencSamples(encodeSencSamples(SAMPLES), 8), SAMPLES)
	})

	it('should encode samples with no subsample lists', function () {
		assert.deepStrictEqual(
			encodeSencSamples([{ initializationVector: IV_1 }, { initializationVector: IV_2 }]),
			senc({ sampleCount: 2, data: new Uint8Array([...IV_1, ...IV_2]) }),
		)
	})

	it('should encode samples with no initialization vector', function () {
		assert.deepStrictEqual(
			encodeSencSamples([subsample(1, 2)]),
			senc({ flags: 2, sampleCount: 1, data: new Uint8Array([0, 1, 0, 1, 0, 0, 0, 2]) }),
		)
		assert.deepStrictEqual(
			encodeSencSamples([{ initializationVector: new Uint8Array(0) }, {}]),
			senc({ sampleCount: 2 }),
		)
		assert.deepStrictEqual(encodeSencSamples([]), senc({}))
	})

	it('should throw a RangeError for an empty list, or a list in only some samples', function () {
		const list = SAMPLES[0]
		const empty = { initializationVector: IV_2, subsamples: [] }
		const plain = { initializationVector: IV_2 }

		for (const samples of [[empty], [list, empty], [empty, list], [empty, plain]]) {
			assert.throws(() => encodeSencSamples(samples), RangeError)
		}

		for (const samples of [
			[list, plain],
			[plain, list],
		]) {
			assert.throws(
				() => encodeSencSamples(samples),
				new RangeError(
					'encodeSencSamples: subsamples must be a list with an entry in every sample, or undefined in every sample, received undefined',
				),
			)
		}
	})

	it('should throw a RangeError for a vector with a size other than 0, 8, and 16', function () {
		assert.throws(
			() => encodeSencSamples([{ initializationVector: new Uint8Array(4) }]),
			new RangeError(
				'encodeSencSamples: initializationVector.length must be 0, 8, or 16, received 4',
			),
		)
	})

	it('should throw a RangeError for vectors with different sizes', function () {
		const long = { initializationVector: new Uint8Array(16) }
		const short = { initializationVector: IV_1 }

		for (const samples of [
			[short, long],
			[short, {}],
			[{}, short],
		]) {
			assert.throws(() => encodeSencSamples(samples), RangeError)
		}
	})

	it('should throw a RangeError for a value that does not fit its field', function () {
		const entry = { bytesOfClearData: 0, bytesOfProtectedData: 1 }

		for (const sample of [
			subsample(65536, 0),
			subsample(-1, 0),
			subsample(1.5, 0),
			subsample(0, 2 ** 32),
			subsample(0, -1),
			{ subsamples: Array.from({ length: 65536 }, () => entry) },
		]) {
			assert.throws(() => encodeSencSamples([sample]), RangeError)
		}
	})

	it('should give a saiz box and a saio box that address the samples in the moof box', function () {
		const saiz: SampleAuxiliaryInformationSizesBox = {
			type: 'saiz',
			version: 0,
			flags: 0,
			defaultSampleInfoSize: 0,
			sampleInfoSize: SAMPLES.map(
				({ initializationVector, subsamples }) =>
					(initializationVector?.length ?? 0) + (subsamples ? 2 + 6 * subsamples.length : 0),
			),
		}
		const saio: SampleAuxiliaryInformationOffsetsBox = {
			type: 'saio',
			version: 0,
			flags: 0,
			offset: [0],
		}
		const moof: MovieFragmentBox = {
			type: 'moof',
			boxes: [
				{ type: 'mfhd', version: 0, flags: 0, sequenceNumber: 1 },
				{
					type: 'traf',
					boxes: [
						{ type: 'tfhd', version: 0, flags: 0x020000, trackId: 1 },
						saiz,
						saio,
						encodeSencSamples(SAMPLES),
					],
				},
			],
		}
		const config = createDefaultWriterConfig()
		const cursor = seekIsoBox(writeIsoBox(moof, config), ['moof', 'traf', 'senc'])

		assert.ok(cursor)
		saio.offset[0] = cursor.start + 16

		const bytes = writeIsoBox(moof, config)
		const [parsed] = readIsoBoxes(bytes, createDefaultReaderConfig())

		assert.ok(isIsoBoxType('moof', parsed))

		const [, traf] = parsed.boxes

		assert.ok(isIsoBoxType('traf', traf))

		const [, sizes, offsets] = traf.boxes

		assert.ok(isIsoBoxType('saiz', sizes) && sizes.sampleInfoSize)
		assert.ok(isIsoBoxType('saio', offsets))

		let [start] = offsets.offset

		for (const [i, size] of sizes.sampleInfoSize.entries()) {
			assert.deepStrictEqual(
				bytes.subarray(start, start + size),
				encodeSencSamples([SAMPLES[i]]).data,
			)
			start += size
		}
	})
})
