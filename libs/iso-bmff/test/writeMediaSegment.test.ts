import {
	assert,
	createDefaultReaderConfig,
	describe,
	encodeSampleFlags,
	findIsoBox,
	isIsoBoxType,
	it,
	readIsoBoxes,
	resolveTrunSamples,
	writeMediaSegment,
	type MediaSegment,
	type MediaSegmentSample,
} from './util/box.ts'

const KEY = encodeSampleFlags({ sampleDependsOn: 2 })
const DELTA = encodeSampleFlags({ sampleDependsOn: 1, sampleIsNonSyncSample: 1 })

function segment(samples: MediaSegmentSample[], fields: Partial<MediaSegment> = {}): MediaSegment {
	return { trackId: 1, sequenceNumber: 1, baseMediaDecodeTime: 0, samples, ...fields }
}

function sample(fields: Partial<MediaSegmentSample> = {}): MediaSegmentSample {
	return { sampleDuration: 3000, sampleFlags: KEY, data: new Uint8Array(4), ...fields }
}

function parse(bytes: Uint8Array) {
	const boxes = readIsoBoxes(bytes, createDefaultReaderConfig())
	const mfhd = findIsoBox(boxes, box => isIsoBoxType('mfhd', box))
	const tfhd = findIsoBox(boxes, box => isIsoBoxType('tfhd', box))
	const tfdt = findIsoBox(boxes, box => isIsoBoxType('tfdt', box))
	const trun = findIsoBox(boxes, box => isIsoBoxType('trun', box))
	const mdat = findIsoBox(boxes, box => isIsoBoxType('mdat', box))

	assert.ok(mfhd && tfhd && tfdt && trun && mdat)
	assert.deepStrictEqual(
		boxes.map(box => box.type),
		['moof', 'mdat'],
	)

	const moofSize = new DataView(bytes.buffer, bytes.byteOffset).getUint32(0)

	return { mfhd, tfhd, tfdt, trun, mdat, moofSize }
}

function view(bytes: Uint8Array): DataView {
	return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
}

describe('writeMediaSegment', function () {
	it('should write a moof box and an mdat box for two video frames', function () {
		const sps = new Uint8Array([0x67, 0x4d, 0x40, 0x1f])
		const idr = new Uint8Array([0x65, 0x88, 0x84, 0x00])
		const slice = new Uint8Array([0x41, 0x9a, 0x02])

		// #region example
		const media = writeMediaSegment({
			trackId: 1,
			sequenceNumber: 1,
			baseMediaDecodeTime: 900000,
			nalUnitLengthSize: 4,
			samples: [
				{
					sampleDuration: 3000,
					sampleFlags: encodeSampleFlags({ sampleDependsOn: 2 }),
					// The NAL units of the frame, with no start code and no length field
					data: [sps, idr],
				},
				{
					sampleDuration: 3000,
					sampleFlags: encodeSampleFlags({ sampleDependsOn: 1, sampleIsNonSyncSample: 1 }),
					sampleCompositionTimeOffset: 3000,
					data: [slice],
				},
			],
		})

		// The media segment is one buffer, for SourceBuffer.appendBuffer()
		assert.strictEqual(media.byteOffset, 0)
		assert.strictEqual(media.byteLength, media.buffer.byteLength)
		// #endregion example

		const { trun, tfhd, mdat } = parse(media)

		assert.strictEqual(tfhd.defaultSampleDuration, 3000)
		assert.deepStrictEqual(resolveTrunSamples(trun, tfhd), [
			{ sampleDuration: 3000, sampleSize: 16, sampleFlags: KEY, sampleCompositionTimeOffset: 0 },
			{
				sampleDuration: 3000,
				sampleSize: 7,
				sampleFlags: DELTA,
				sampleCompositionTimeOffset: 3000,
			},
		])
		assert.deepStrictEqual(
			mdat.data,
			new Uint8Array([0, 0, 0, 4, ...sps, 0, 0, 0, 4, ...idr, 0, 0, 0, 3, ...slice]),
		)
	})

	it('should write the boxes of the table', function () {
		const bytes = writeMediaSegment(
			segment([sample(), sample({ sampleFlags: DELTA })], {
				trackId: 7,
				sequenceNumber: 42,
				baseMediaDecodeTime: 2 ** 40 + 5,
			}),
		)
		const { mfhd, tfhd, tfdt, trun, moofSize } = parse(bytes)

		assert.strictEqual(mfhd.sequenceNumber, 42)
		assert.strictEqual(tfhd.trackId, 7)
		assert.strictEqual(tfhd.version, 0)
		assert.strictEqual(tfhd.flags & 0x020000, 0x020000)
		assert.strictEqual(tfhd.flags & 0x000003, 0)
		assert.strictEqual(tfdt.version, 1)
		assert.strictEqual(tfdt.baseMediaDecodeTime, 2 ** 40 + 5)
		assert.strictEqual(trun.version, 1)
		assert.strictEqual(trun.dataOffset, moofSize + 8)
	})

	it('should write the data of each sample in the order of samples', function () {
		const bytes = writeMediaSegment(
			segment([
				sample({ data: new Uint8Array([1, 2]) }),
				sample({ data: [new Uint8Array([3]), new Uint8Array([4, 5])] }),
				sample({ data: [] }),
				sample({ data: new Uint8Array([6]) }),
			]),
		)
		const { mdat, trun, moofSize } = parse(bytes)
		const offset = trun.dataOffset ?? 0

		assert.deepStrictEqual(mdat.data, new Uint8Array([1, 2, 3, 4, 5, 6]))
		assert.deepStrictEqual(bytes.subarray(offset, offset + 6), new Uint8Array([1, 2, 3, 4, 5, 6]))
		assert.strictEqual(trun.dataOffset, moofSize + 8)
	})

	it('should write default values in the tfhd box for values that are equal in every sample', function () {
		const { tfhd, trun } = parse(writeMediaSegment(segment([sample(), sample(), sample()])))

		assert.strictEqual(tfhd.flags, 0x020038)
		assert.strictEqual(tfhd.defaultSampleDuration, 3000)
		assert.strictEqual(tfhd.defaultSampleSize, 4)
		assert.strictEqual(tfhd.defaultSampleFlags, KEY)
		assert.strictEqual(trun.flags, 0x000001)
		assert.strictEqual(trun.sampleCount, 3)
	})

	it('should write the duration, the size, and the flags of each sample in the trun box if the values differ', function () {
		const samples = [
			sample({ sampleDuration: 1, sampleFlags: 1, data: new Uint8Array(1) }),
			sample({ sampleDuration: 2, sampleFlags: 2, data: new Uint8Array(2) }),
			sample({ sampleDuration: 3, sampleFlags: 3, data: new Uint8Array(3) }),
		]
		const { tfhd, trun } = parse(writeMediaSegment(segment(samples)))

		assert.strictEqual(tfhd.flags, 0x020000)
		assert.strictEqual(trun.flags, 0x000701)
		assert.deepStrictEqual(trun.samples, [
			{ sampleDuration: 1, sampleSize: 1, sampleFlags: 1, sampleCompositionTimeOffset: undefined },
			{ sampleDuration: 2, sampleSize: 2, sampleFlags: 2, sampleCompositionTimeOffset: undefined },
			{ sampleDuration: 3, sampleSize: 3, sampleFlags: 3, sampleCompositionTimeOffset: undefined },
		])
	})

	it('should write first_sample_flags if only the flags of the first sample differ', function () {
		const samples = [sample(), sample({ sampleFlags: DELTA }), sample({ sampleFlags: DELTA })]
		const { tfhd, trun } = parse(writeMediaSegment(segment(samples)))

		assert.strictEqual(tfhd.flags, 0x020038)
		assert.strictEqual(tfhd.defaultSampleFlags, DELTA)
		assert.strictEqual(trun.flags, 0x000005)
		assert.strictEqual(trun.firstSampleFlags, KEY)
	})

	it('should write the flags of each sample if a sample other than the first differs', function () {
		const samples = [sample(), sample({ sampleFlags: DELTA }), sample()]
		const { tfhd, trun } = parse(writeMediaSegment(segment(samples)))

		assert.strictEqual(tfhd.flags & 0x20, 0)
		assert.strictEqual(trun.flags, 0x000401)
		assert.strictEqual(trun.firstSampleFlags, undefined)
	})

	it('should write the default sample flags for one sample', function () {
		const { tfhd, trun } = parse(writeMediaSegment(segment([sample({ sampleFlags: DELTA })])))

		assert.strictEqual(tfhd.defaultSampleFlags, DELTA)
		assert.strictEqual(trun.flags, 0x000001)
	})

	it('should write a signed sample_composition_time_offset for each sample if one sample has an offset other than 0', function () {
		const samples = [
			sample({ sampleCompositionTimeOffset: 0 }),
			sample({ sampleCompositionTimeOffset: -3000 }),
			sample(),
		]
		const bytes = writeMediaSegment(segment(samples))
		const { tfhd, trun } = parse(bytes)

		assert.strictEqual(tfhd.flags, 0x020038)
		assert.strictEqual(trun.flags, 0x000801)
		assert.deepStrictEqual(
			trun.samples?.map(s => s.sampleCompositionTimeOffset),
			[0, -3000, 0],
		)
	})

	it('should write no sample_composition_time_offset if every offset is 0', function () {
		const samples = [sample({ sampleCompositionTimeOffset: 0 }), sample()]
		const { trun } = parse(writeMediaSegment(segment(samples)))

		assert.strictEqual(trun.flags & 0x800, 0)
	})

	it('should write no sdtp box', function () {
		const boxes = readIsoBoxes(
			writeMediaSegment(segment([sample(), sample({ sampleFlags: DELTA })])),
			createDefaultReaderConfig(),
		)

		assert.strictEqual(
			findIsoBox(boxes, box => box.type === 'sdtp'),
			null,
		)
	})

	it('rule 1: should include one length field for each byte array in the size of a sample', function () {
		for (const size of [1, 2, 4] as const) {
			const data = [new Uint8Array([9, 9]), new Uint8Array([8])]
			const bytes = writeMediaSegment(segment([sample({ data })], { nalUnitLengthSize: size }))
			const { tfhd, mdat } = parse(bytes)
			const length = (n: number) => [...new Uint8Array(size - 1), n]

			assert.strictEqual(tfhd.defaultSampleSize, 3 + 2 * size)
			assert.deepStrictEqual(mdat.data, new Uint8Array([...length(2), 9, 9, ...length(1), 8]))
		}
	})

	it('rule 1: should write one length field for a sample with one byte array', function () {
		const bytes = writeMediaSegment(
			segment([sample({ data: new Uint8Array([7, 7, 7]) })], { nalUnitLengthSize: 2 }),
		)

		assert.deepStrictEqual(parse(bytes).mdat.data, new Uint8Array([0, 3, 7, 7, 7]))
	})

	it('rule 1: should write no length field with no nalUnitLengthSize', function () {
		const bytes = writeMediaSegment(
			segment([sample({ data: [new Uint8Array([1]), new Uint8Array([2])] })]),
		)
		const { tfhd, mdat } = parse(bytes)

		assert.strictEqual(tfhd.defaultSampleSize, 2)
		assert.deepStrictEqual(mdat.data, new Uint8Array([1, 2]))
	})

	it('rule 2: should throw a RangeError for a byte array that is too long for the length field', function () {
		assert.throws(
			() =>
				writeMediaSegment(
					segment([sample({ data: new Uint8Array(256) })], { nalUnitLengthSize: 1 }),
				),
			{ name: 'RangeError', message: 'data length must be an integer from 0 to 255, received 256' },
		)
		assert.throws(
			() =>
				writeMediaSegment(
					segment([sample({ data: [new Uint8Array(65536)] })], { nalUnitLengthSize: 2 }),
				),
			{
				name: 'RangeError',
				message: 'data length must be an integer from 0 to 65535, received 65536',
			},
		)

		const huge = { length: 2 ** 32 } as unknown as Uint8Array

		assert.throws(
			() => writeMediaSegment(segment([sample({ data: [huge] })], { nalUnitLengthSize: 4 })),
			{
				name: 'RangeError',
				message: 'data length must be an integer from 0 to 4294967295, received 4294967296',
			},
		)
	})

	it('rule 2: should write a byte array of the largest length for the length field', function () {
		const one = parse(
			writeMediaSegment(segment([sample({ data: new Uint8Array(255) })], { nalUnitLengthSize: 1 })),
		)
		const two = parse(
			writeMediaSegment(
				segment([sample({ data: new Uint8Array(65535) })], { nalUnitLengthSize: 2 }),
			),
		)

		assert.strictEqual(one.mdat.data[0], 255)
		assert.strictEqual(view(two.mdat.data).getUint16(0), 65535)
	})

	it('rule 3: should throw a RangeError for a baseMediaDecodeTime that is not an integer from 0 to 2^53 - 1', function () {
		for (const value of [-1, 1.5, 2 ** 53, NaN, Infinity, '1' as unknown as number]) {
			assert.throws(() => writeMediaSegment(segment([], { baseMediaDecodeTime: value })), {
				name: 'RangeError',
				message: `baseMediaDecodeTime must be an integer from 0 to 9007199254740991, received ${String(value)}`,
			})
		}
	})

	it('rule 3: should write a baseMediaDecodeTime of 2^53 - 1 as 64 bits', function () {
		const bytes = writeMediaSegment(segment([], { baseMediaDecodeTime: 2 ** 53 - 1 }))
		const { tfdt } = parse(bytes)
		// moof header 8, mfhd 16, traf header 8, tfhd 16, tfdt header 12
		const time = view(bytes.subarray(60, 68))

		assert.strictEqual(tfdt.baseMediaDecodeTime, 2 ** 53 - 1)
		assert.strictEqual(time.getUint32(0), 0x1fffff)
		assert.strictEqual(time.getUint32(4), 0xffffffff)
	})

	const ERRORS: [name: string, input: MediaSegment, message: string][] = [
		[
			'sampleDuration',
			segment([sample({ sampleDuration: 1.5 })]),
			'writeUint32: value must be an integer from 0 to 4294967295, received 1.5',
		],
		[
			'sampleDuration of a second sample',
			segment([sample(), sample({ sampleDuration: -1 })]),
			'writeUint32: value must be an integer from 0 to 4294967295, received -1',
		],
		[
			'sampleFlags',
			segment([sample({ sampleFlags: 2 ** 32 })]),
			'writeUint32: value must be an integer from 0 to 4294967295, received 4294967296',
		],
		[
			'sampleFlags of the first sample',
			segment([sample({ sampleFlags: -1 }), sample(), sample()]),
			'writeUint32: value must be an integer from 0 to 4294967295, received -1',
		],
		[
			'sampleCompositionTimeOffset',
			segment([sample({ sampleCompositionTimeOffset: 2 ** 31 })]),
			'writeInt32: value must be an integer from -2147483648 to 2147483647, received 2147483648',
		],
	]

	for (const [name, input, message] of ERRORS) {
		it(`rule 4: should throw a RangeError for ${name} outside its field`, function () {
			assert.throws(() => writeMediaSegment(input), { name: 'RangeError', message })
		})
	}

	it('rule 4: should write the limits of each field', function () {
		const samples = [
			sample({
				sampleDuration: 0xffffffff,
				sampleFlags: 0xffffffff,
				sampleCompositionTimeOffset: -(2 ** 31),
			}),
			sample({ sampleDuration: 0, sampleFlags: 0, sampleCompositionTimeOffset: 2 ** 31 - 1 }),
			sample({ sampleDuration: 1, sampleFlags: 0xffffffff }),
		]
		const { mfhd, tfhd, trun } = parse(
			writeMediaSegment(segment(samples, { trackId: 0xffffffff, sequenceNumber: 0xffffffff })),
		)

		assert.strictEqual(mfhd.sequenceNumber, 0xffffffff)
		assert.strictEqual(tfhd.trackId, 0xffffffff)
		assert.deepStrictEqual(trun.samples, [
			{
				sampleDuration: 0xffffffff,
				sampleSize: undefined,
				sampleFlags: 0xffffffff,
				sampleCompositionTimeOffset: -(2 ** 31),
			},
			{
				sampleDuration: 0,
				sampleSize: undefined,
				sampleFlags: 0,
				sampleCompositionTimeOffset: 2 ** 31 - 1,
			},
			{
				sampleDuration: 1,
				sampleSize: undefined,
				sampleFlags: 0xffffffff,
				sampleCompositionTimeOffset: 0,
			},
		])
	})

	it('rule 5: should throw a RangeError for an mdat box of more than 2^32 - 1 bytes', function () {
		const mib = new Uint8Array(2 ** 20)
		const data = Array.from({ length: 4096 }, () => mib)

		assert.throws(() => writeMediaSegment(segment([sample({ data })])), {
			name: 'RangeError',
			message: 'The box mdat has 4294967304 bytes, above the limit of 2^32 - 1 bytes',
		})
	})

	it('rule 6: should write an empty samples list with no default value and sample_count 0', function () {
		const bytes = writeMediaSegment(segment([], { nalUnitLengthSize: 4 }))
		const { tfhd, trun, mdat, moofSize } = parse(bytes)

		assert.strictEqual(tfhd.flags, 0x020000)
		assert.strictEqual(tfhd.defaultSampleDuration, undefined)
		assert.strictEqual(trun.flags, 0x000001)
		assert.strictEqual(trun.sampleCount, 0)
		assert.strictEqual(mdat.data.length, 0)
		assert.strictEqual(moofSize, 88)
		assert.strictEqual(bytes.length, 96)
	})

	const LAYOUTS: [name: string, samples: MediaSegmentSample[], d: number, f: number, n: number][] =
		[
			['one sample', [sample()], 3, 0, 0],
			['equal samples', [sample(), sample(), sample()], 3, 0, 0],
			['different durations', [sample({ sampleDuration: 1 }), sample()], 2, 0, 1],
			['different sizes', [sample({ data: new Uint8Array(1) }), sample()], 2, 0, 1],
			[
				'different first flags',
				[sample(), sample({ sampleFlags: DELTA }), sample({ sampleFlags: DELTA })],
				3,
				1,
				0,
			],
			['different flags', [sample(), sample({ sampleFlags: DELTA }), sample()], 2, 0, 1],
			['an offset', [sample({ sampleCompositionTimeOffset: 1 }), sample()], 3, 0, 1],
			[
				'every field in the trun box',
				[
					sample({
						sampleDuration: 1,
						data: new Uint8Array(1),
						sampleFlags: 1,
						sampleCompositionTimeOffset: 1,
					}),
					sample({ sampleDuration: 2, data: new Uint8Array(2), sampleFlags: 2 }),
					sample({ sampleDuration: 3, data: new Uint8Array(3), sampleFlags: 3 }),
				],
				0,
				0,
				4,
			],
			[
				'first_sample_flags and three fields',
				[
					sample({ sampleDuration: 1, data: new Uint8Array(1), sampleCompositionTimeOffset: 1 }),
					sample({ sampleDuration: 2, data: new Uint8Array(2), sampleFlags: DELTA }),
				],
				1,
				1,
				3,
			],
		]

	for (const [name, samples, d, f, n] of LAYOUTS) {
		it(`rule 7: should match the size formula of the moof box for ${name}`, function () {
			const bytes = writeMediaSegment(segment(samples, { nalUnitLengthSize: 4 }))
			const { moofSize, tfhd, trun, mdat } = parse(bytes)
			const defaults = [0x08, 0x10, 0x20].filter(flag => tfhd.flags & flag).length
			const fields = [0x100, 0x200, 0x400, 0x800].filter(flag => trun.flags & flag).length
			const payload = mdat.data.length

			assert.strictEqual(defaults, d)
			assert.strictEqual(+((trun.flags & 0x4) !== 0), f)
			assert.strictEqual(fields, n)
			assert.strictEqual(moofSize, 88 + 4 * d + 4 * f + 4 * n * samples.length)
			assert.strictEqual(bytes.length, moofSize + 8 + payload)
			assert.strictEqual(trun.dataOffset, moofSize + 8)
		})
	}

	it('rule 8: should return a result of the exact size, in one buffer', function () {
		const samples = Array.from({ length: 300 }, (_, i) =>
			sample({ sampleDuration: i, data: new Uint8Array(i + 1), sampleCompositionTimeOffset: i }),
		)
		const bytes = writeMediaSegment(segment(samples))
		const { moofSize, mdat } = parse(bytes)

		assert.strictEqual(bytes.byteOffset, 0)
		assert.strictEqual(bytes.buffer.byteLength, moofSize + 8 + mdat.data.length)
	})

	for (const trackId of [0, 2 ** 32, 1.5, -1]) {
		it(`rule 9: should throw a RangeError for the trackId ${trackId}`, function () {
			assert.throws(() => writeMediaSegment(segment([sample()], { trackId })), {
				name: 'RangeError',
				message: `trackId must be an integer from 1 to 4294967295, received ${trackId}`,
			})
		})
	}

	it('rule 9: should write the trackId 1 and 2^32 - 1', function () {
		for (const trackId of [1, 0xffffffff]) {
			assert.strictEqual(
				parse(writeMediaSegment(segment([sample()], { trackId }))).tfhd.trackId,
				trackId,
			)
		}
	})

	for (const value of [0, 3, 8, -1, '4' as unknown as number]) {
		it(`rule 10: should throw a RangeError for the nalUnitLengthSize ${String(value)}`, function () {
			assert.throws(
				() => writeMediaSegment(segment([sample()], { nalUnitLengthSize: value as 4 })),
				{
					name: 'RangeError',
					message: `nalUnitLengthSize must be 1, 2, 4, or undefined, received ${String(value)}`,
				},
			)
		})
	}

	for (const value of [-1, 2 ** 32, 1.5, NaN]) {
		it(`rule 11: should throw a RangeError that names sequenceNumber for the value ${value}`, function () {
			assert.throws(() => writeMediaSegment(segment([sample()], { sequenceNumber: value })), {
				name: 'RangeError',
				message: `sequenceNumber must be an integer from 0 to 4294967295, received ${value}`,
			})
		})
	}

	it('rule 11: should write the sequenceNumber 0 and 2^32 - 1', function () {
		for (const sequenceNumber of [0, 0xffffffff]) {
			assert.strictEqual(
				parse(writeMediaSegment(segment([], { sequenceNumber }))).mfhd.sequenceNumber,
				sequenceNumber,
			)
		}
	})
})
