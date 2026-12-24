import { runInNewContext } from 'node:vm'
import {
	assert,
	createDefaultReaderConfig,
	decodeSencSamples,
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
	type MediaSegmentTrack,
	type SampleEncryptionSubsample,
} from './util/box.ts'
import { boxBytes } from './util/wideBoxes.ts'

const MAX_UINT64 = BigInt('18446744073709551615')

const KEY = 0x02000000
const DELTA = 0x00010000

type SampleFields = Partial<Omit<MediaSegmentSample, 'data' | 'nalUnits' | 'sync' | 'flags'>> & {
	data?: Uint8Array
	nalUnits?: Uint8Array[]
	sync?: boolean
	flags?: number
}

// The type of a sample rejects some of the field sets of the tests.
function sample(fields: SampleFields = {}): MediaSegmentSample {
	const data = fields.nalUnits || 'data' in fields ? undefined : new Uint8Array(4)

	return { duration: 3000, ...(data && { data }), ...fields } as MediaSegmentSample
}

function segment(
	samples: MediaSegmentSample[],
	track: Partial<MediaSegmentTrack> = {},
	fields: Partial<MediaSegment> = {},
): MediaSegment {
	return {
		sequenceNumber: 1,
		tracks: [{ trackId: 1, baseMediaDecodeTime: 0, samples, ...track }],
		...fields,
	}
}

function write(
	samples: MediaSegmentSample[],
	track?: Partial<MediaSegmentTrack>,
	fields?: Partial<MediaSegment>,
): Uint8Array<ArrayBuffer> {
	return writeMediaSegment(segment(samples, track, fields))
}

function parse(bytes: Uint8Array) {
	const boxes = readIsoBoxes(bytes, createDefaultReaderConfig())
	const moof = findIsoBox(boxes, box => isIsoBoxType('moof', box))
	const mfhd = findIsoBox(boxes, box => isIsoBoxType('mfhd', box))
	const traf = findIsoBox(boxes, box => isIsoBoxType('traf', box))
	const tfhd = findIsoBox(boxes, box => isIsoBoxType('tfhd', box))
	const tfdt = findIsoBox(boxes, box => isIsoBoxType('tfdt', box))
	const trun = findIsoBox(boxes, box => isIsoBoxType('trun', box))
	const saiz = findIsoBox(boxes, box => isIsoBoxType('saiz', box))
	const saio = findIsoBox(boxes, box => isIsoBoxType('saio', box))
	const senc = findIsoBox(boxes, box => isIsoBoxType('senc', box))
	const mdat = findIsoBox(boxes, box => isIsoBoxType('mdat', box))

	assert.ok(moof && mfhd && traf && tfhd && tfdt && trun && mdat)

	return { boxes, mfhd, traf, tfhd, tfdt, trun, saiz, saio, senc, mdat }
}

function trafTypes(bytes: Uint8Array): string[] {
	return parse(bytes).traf.boxes.map(box => box.type)
}

describe('writeMediaSegment', function () {
	it('should write a moof box and an mdat box for two video frames', function () {
		const idr = new Uint8Array([0x65, 0x88, 0x84, 0x00])
		const slice = new Uint8Array([0x41, 0x9a, 0x02])

		// #region example
		const media = writeMediaSegment({
			sequenceNumber: 1,
			tracks: [
				{
					trackId: 1,
					baseMediaDecodeTime: 900000,
					samples: [
						// The NAL units of each frame, with no start code and no length field
						{ nalUnits: [idr], duration: 3000, sync: true },
						{ nalUnits: [slice], duration: 3000, sync: false, compositionTimeOffset: 3000 },
					],
				},
			],
		})

		// The media segment is one buffer, for SourceBuffer.appendBuffer()
		assert.strictEqual(media.byteLength, media.buffer.byteLength)
		// #endregion example

		const { trun, tfhd, tfdt, mdat } = parse(media)

		assert.strictEqual(tfdt.baseMediaDecodeTime, 900000)
		assert.deepStrictEqual(resolveTrunSamples(trun, tfhd), [
			{ sampleDuration: 3000, sampleSize: 8, sampleFlags: KEY, sampleCompositionTimeOffset: 0 },
			{
				sampleDuration: 3000,
				sampleSize: 7,
				sampleFlags: DELTA,
				sampleCompositionTimeOffset: 3000,
			},
		])
		assert.deepStrictEqual(mdat.data, new Uint8Array([0, 0, 0, 4, ...idr, 0, 0, 0, 3, ...slice]))
	})

	it('should write the bytes of a segment with two samples', function () {
		const bytes = write(
			[
				sample({ data: new Uint8Array([1, 2, 3]), duration: 1024 }),
				sample({ data: new Uint8Array([4, 5]), duration: 1024 }),
			],
			{ trackId: 2, baseMediaDecodeTime: 6144 },
			{ sequenceNumber: 7 },
		)
		const boxes = [
			[0, 0, 0, 104, 0x6d, 0x6f, 0x6f, 0x66], // moof
			[0, 0, 0, 16, 0x6d, 0x66, 0x68, 0x64, 0, 0, 0, 0, 0, 0, 0, 7], // mfhd
			[0, 0, 0, 80, 0x74, 0x72, 0x61, 0x66], // traf
			[0, 0, 0, 24, 0x74, 0x66, 0x68, 0x64, 0, 2, 0, 0x28, 0, 0, 0, 2, 0, 0, 4, 0, 2, 0, 0, 0], // tfhd
			[0, 0, 0, 20, 0x74, 0x66, 0x64, 0x74, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 24, 0], // tfdt
			[0, 0, 0, 28, 0x74, 0x72, 0x75, 0x6e, 1, 0, 2, 1, 0, 0, 0, 2, 0, 0, 0, 112], // trun
			[0, 0, 0, 3, 0, 0, 0, 2], // sample_size of each sample
			[0, 0, 0, 13, 0x6d, 0x64, 0x61, 0x74, 1, 2, 3, 4, 5], // mdat
		]

		assert.deepStrictEqual(bytes, new Uint8Array(boxes.flat()))
	})

	it('should write the same bytes for nalUnits and for data with the length fields', function () {
		const nalUnits = [new Uint8Array([9]), new Uint8Array(0), new Uint8Array([8, 7])]
		const data = new Uint8Array([0, 0, 0, 1, 9, 0, 0, 0, 0, 0, 0, 0, 2, 8, 7])

		assert.deepStrictEqual(write([sample({ nalUnits })]), write([sample({ data })]))
		assert.strictEqual(parse(write([sample({ nalUnits: [] })])).mdat.data.length, 0)
	})

	it('should write a sync sample by default', function () {
		for (const [fields, flags] of [
			[{}, KEY],
			[{ sync: undefined }, KEY],
			[{ sync: true }, KEY],
			[{ sync: false }, DELTA],
			[{ flags: 0x01010000 }, 0x01010000],
			[{ flags: 0xffffffff }, 0xffffffff],
		] as const) {
			const { tfhd } = parse(write([sample(fields)]))

			assert.strictEqual(tfhd.defaultSampleFlags, flags)
		}

		assert.strictEqual(encodeSampleFlags({ sampleDependsOn: 2 }), KEY)
		assert.strictEqual(encodeSampleFlags({ sampleIsNonSyncSample: 1 }), DELTA)
	})

	it('should write the data of a view with an offset', function () {
		const source = new Uint8Array([9, 1, 2, 3, 9])
		const { mdat } = parse(write([sample({ data: source.subarray(1, 4) })]))

		assert.deepStrictEqual(mdat.data, new Uint8Array([1, 2, 3]))
	})

	it('should write an empty list of samples with no default value', function () {
		const bytes = write([], { defaults: { defaultSampleDuration: 5 } })
		const { tfhd, trun, mdat } = parse(bytes)

		assert.strictEqual(tfhd.flags, 0x020000)
		assert.strictEqual(trun.flags, 0x000001)
		assert.strictEqual(trun.sampleCount, 0)
		assert.strictEqual(mdat.data.length, 0)
		assert.strictEqual(bytes.length, 96)
	})

	it('should write values that are equal in every sample in the tfhd box', function () {
		const { tfhd, trun } = parse(write([sample(), sample(), sample()]))

		assert.strictEqual(tfhd.flags, 0x020038)
		assert.strictEqual(tfhd.defaultSampleDuration, 3000)
		assert.strictEqual(tfhd.defaultSampleSize, 4)
		assert.strictEqual(tfhd.defaultSampleFlags, KEY)
		assert.strictEqual(trun.flags, 0x000001)
		assert.strictEqual(trun.sampleCount, 3)
	})

	it('should write no field in the tfhd box for a value that is equal to its default', function () {
		const defaults = {
			defaultSampleDuration: 3000,
			defaultSampleSize: 4,
			defaultSampleFlags: DELTA,
		}
		const samples = [sample({ sync: false }), sample({ sync: false })]

		assert.strictEqual(parse(write(samples, { defaults })).tfhd.flags, 0x020000)

		for (const [name, flag] of [
			['defaultSampleDuration', 0x08],
			['defaultSampleSize', 0x10],
			['defaultSampleFlags', 0x20],
		] as const) {
			const { tfhd } = parse(write(samples, { defaults: { ...defaults, [name]: 1 } }))

			assert.strictEqual(tfhd.flags, 0x020000 | flag)
			assert.strictEqual(tfhd[name], defaults[name])
		}

		// The default of a missing value is 0.
		const zero = [sample({ duration: 0, flags: 0, data: new Uint8Array(0) })]

		assert.strictEqual(parse(write(zero)).tfhd.flags, 0x020000)
		assert.strictEqual(parse(write(zero, { defaults })).tfhd.flags, 0x020038)
	})

	it('should write the values of each sample in the trun box if the values differ', function () {
		const samples = [1, 2, 3].map(n =>
			sample({
				duration: n,
				data: new Uint8Array(n + 10),
				flags: n + 100,
				compositionTimeOffset: n + 1000,
			}),
		)
		const { tfhd, trun } = parse(write(samples))

		assert.strictEqual(tfhd.flags, 0x020000)
		assert.strictEqual(trun.flags, 0x000f01)
		assert.deepStrictEqual(
			trun.samples,
			[1, 2, 3].map(n => ({
				sampleDuration: n,
				sampleSize: n + 10,
				sampleFlags: n + 100,
				sampleCompositionTimeOffset: n + 1000,
			})),
		)
	})

	for (const field of ['duration', 'size', 'flags'] as const) {
		it(`should write each ${field} if a sample between equal samples differs`, function () {
			for (const values of [
				[5, 6, 5],
				[5, 6, 5, 6],
			]) {
				const { trun, tfhd } = parse(
					write(
						values.map(n =>
							sample({
								duration: field === 'duration' ? n : 5,
								data: new Uint8Array(field === 'size' ? n : 5),
								flags: field === 'flags' ? n : 5,
							}),
						),
					),
				)

				assert.deepStrictEqual(
					resolveTrunSamples(trun, tfhd),
					values.map(n => ({
						sampleDuration: field === 'duration' ? n : 5,
						sampleSize: field === 'size' ? n : 5,
						sampleFlags: field === 'flags' ? n : 5,
						sampleCompositionTimeOffset: 0,
					})),
				)
			}
		})
	}

	it('should write a size of more than 16 bits', function () {
		const unit = new Uint8Array(70000)
		const { trun, tfhd, mdat } = parse(
			write([sample({ nalUnits: [unit] }), sample({ nalUnits: [unit, unit] })]),
		)

		assert.deepStrictEqual(mdat.data.subarray(0, 4), new Uint8Array([0, 1, 0x11, 0x70]))
		assert.deepStrictEqual(
			resolveTrunSamples(trun, tfhd).map(({ sampleSize }) => sampleSize),
			[70004, 140008],
		)
		assert.strictEqual(parse(write([sample({ data: unit })])).tfhd.defaultSampleSize, 70000)
	})

	it('should compare composition times with the duration of each sample', function () {
		const samples = (...offsets: number[]): MediaSegmentSample[] =>
			offsets.map((compositionTimeOffset, i) =>
				sample({ duration: [1, 2, 1][i], compositionTimeOffset }),
			)

		assert.ok(write(samples(2, 0, 1)))
		assert.throws(
			() => write(samples(3, 0, 0)),
			new RangeError(
				'compositionTimeOffset must be a value that gives each sample its own composition time, received 0',
			),
		)
	})

	it('should accept a Uint8Array of another realm', function () {
		const foreign = runInNewContext('new Uint8Array([1, 2])') as Uint8Array

		assert.strictEqual(foreign instanceof Uint8Array, false)
		assert.deepStrictEqual(
			write([sample({ data: foreign })]),
			write([sample({ data: new Uint8Array([1, 2]) })]),
		)
		assert.deepStrictEqual(
			write([sample({ nalUnits: [foreign] })]),
			write([sample({ nalUnits: [new Uint8Array([1, 2])] })]),
		)
	})

	it('should write an item of before that is a view with an offset', function () {
		const styp = boxBytes('styp', new Uint8Array(8))
		const source = new Uint8Array([9, 9, 9, ...styp, 9])
		const bytes = write([], {}, { before: [source.subarray(3, 3 + styp.length)] })

		assert.deepStrictEqual(bytes.subarray(0, styp.length), styp)
	})

	it('should write first_sample_flags if only the flags of the first sample differ', function () {
		for (const count of [1, 2, 5]) {
			const rest = Array.from({ length: count }, () => sample({ sync: false }))
			const { tfhd, trun } = parse(write([sample(), ...rest]))

			assert.strictEqual(tfhd.flags, 0x020038)
			assert.strictEqual(tfhd.defaultSampleFlags, DELTA)
			assert.strictEqual(trun.flags, 0x000005)
			assert.strictEqual(trun.firstSampleFlags, KEY)
		}

		// With a default that is equal to the flags of the other samples, `tfhd` has no flags.
		const { tfhd, trun } = parse(
			write([sample(), sample({ sync: false })], { defaults: { defaultSampleFlags: DELTA } }),
		)

		assert.strictEqual(tfhd.flags, 0x020018)
		assert.strictEqual(trun.firstSampleFlags, KEY)
	})

	it('should write the flags of each sample if a sample after the first differs', function () {
		const { tfhd, trun } = parse(write([sample(), sample({ sync: false }), sample()]))

		assert.strictEqual(tfhd.flags, 0x020018)
		assert.strictEqual(trun.flags, 0x000401)
		assert.strictEqual(trun.firstSampleFlags, undefined)
		assert.deepStrictEqual(
			trun.samples?.map(item => item.sampleFlags),
			[KEY, DELTA, KEY],
		)
	})

	it('should write a composition offset for each sample if one sample has an offset other than 0', function () {
		const samples = [
			sample({ compositionTimeOffset: 0 }),
			sample({ compositionTimeOffset: 3000 }),
			sample({ compositionTimeOffset: -3000 }),
			sample(),
		]
		const { trun } = parse(write(samples))

		assert.strictEqual(trun.version, 1)
		assert.strictEqual(trun.flags, 0x000801)
		assert.deepStrictEqual(
			trun.samples?.map(item => item.sampleCompositionTimeOffset),
			[0, 3000, -3000, 0],
		)
		assert.strictEqual(
			parse(write([sample({ compositionTimeOffset: 0 }), sample()])).trun.flags,
			0x000001,
		)
	})

	it('should write the version of trunVersion', function () {
		const run = (trunVersion: 0 | 1 | undefined, compositionTimeOffset: number) =>
			parse(write([sample({ compositionTimeOffset })], { trunVersion })).trun

		assert.strictEqual(run(undefined, 0).version, 1)
		assert.strictEqual(run(1, -(2 ** 31)).samples?.[0].sampleCompositionTimeOffset, -(2 ** 31))
		assert.strictEqual(run(1, 2 ** 31 - 1).samples?.[0].sampleCompositionTimeOffset, 2 ** 31 - 1)
		assert.strictEqual(run(0, 3000).version, 0)
		assert.strictEqual(run(0, 2 ** 32 - 1).samples?.[0].sampleCompositionTimeOffset, 2 ** 32 - 1)
	})

	it('should write a baseMediaDecodeTime of the type number or bigint in a tfdt box of version 1', function () {
		const read = (baseMediaDecodeTime: number | bigint): bigint =>
			new DataView(write([], { baseMediaDecodeTime }).buffer).getBigUint64(60)

		for (const value of [0, 1, 2 ** 32 - 1, 2 ** 32, 2 ** 40 + 5, 2 ** 53 - 1]) {
			assert.strictEqual(read(value), BigInt(value))
			assert.strictEqual(read(BigInt(value)), BigInt(value))
		}

		assert.strictEqual(read(MAX_UINT64), MAX_UINT64)
		assert.strictEqual(parse(write([], { baseMediaDecodeTime: 0 })).tfdt.version, 1)
	})

	it('should write the largest trackId and sequenceNumber, and the sequenceNumber 0', function () {
		const { tfhd, mfhd } = parse(write([], { trackId: 0xffffffff }, { sequenceNumber: 0xffffffff }))

		assert.strictEqual(tfhd.trackId, 0xffffffff)
		assert.strictEqual(mfhd.sequenceNumber, 0xffffffff)
		assert.strictEqual(parse(write([], {}, { sequenceNumber: 0 })).mfhd.sequenceNumber, 0)
	})

	it('should count the data offset from the moof box for a segment with boxes before it', function () {
		const styp = boxBytes('styp', new Uint8Array([0x63, 0x6d, 0x66, 0x63, 0, 0, 0, 0]))
		const free = boxBytes('free')
		const large = new Uint8Array(20)

		large.set([0, 0, 0, 1, 0x66, 0x72, 0x65, 0x65, 0, 0, 0, 0, 0, 0, 0, 20])

		const before = [styp, new Uint8Array(0), new Uint8Array([...free, ...large])]
		const samples = [sample({ data: new Uint8Array([5, 6]) })]
		const bytes = write(samples, {}, { before })
		const { boxes, trun } = parse(bytes)

		assert.deepStrictEqual(
			boxes.map(box => box.type),
			['styp', 'free', 'free', 'moof', 'mdat'],
		)
		assert.deepStrictEqual(bytes.subarray(16 + 8 + 20), write(samples))
		assert.strictEqual(16 + 8 + 20 + (trun.dataOffset ?? 0), bytes.length - 2)
	})

	const INCOMPLETE: [name: string, item: Uint8Array, at: number][] = [
		['a box that ends after the item', boxBytes('prft', new Uint8Array(24)).subarray(0, 16), 0],
		['a header that ends after the item', new Uint8Array(7), 0],
		['a size below the header size', new Uint8Array([0, 0, 0, 7, 1, 1, 1, 1]), 0],
		['the size 0', new Uint8Array([0, 0, 0, 0, 0x66, 0x72, 0x65, 0x65]), 0],
		['a byte after a box', new Uint8Array([...boxBytes('free'), 0]), 8],
		[
			'the size 0 after a box',
			new Uint8Array([...boxBytes('free'), 0, 0, 0, 0, 0x66, 0x72, 0x65, 0x65]),
			8,
		],
		[
			'a 64-bit size that ends after the item',
			new Uint8Array([0, 0, 0, 1, 1, 1, 1, 1, 0, 0, 0, 1, 0, 0, 0, 16]),
			0,
		],
	]

	for (const [name, item, at] of INCOMPLETE) {
		it(`should throw a RangeError for an item of before with ${name}`, function () {
			assert.throws(
				() => write([], {}, { before: [boxBytes('free'), item] }),
				new RangeError(
					`before must be a list of complete boxes, received an incomplete box at byte ${at} of an item`,
				),
			)
		})
	}

	const ERRORS: [name: string, input: MediaSegment, message: string][] = [
		[
			'a list with no track',
			segment([], {}, { tracks: [] as unknown as [MediaSegmentTrack] }),
			'tracks must be a list of 1 track, received 0 tracks',
		],
		[
			'a list with two tracks',
			segment(
				[],
				{},
				{
					tracks: [
						{ trackId: 1, baseMediaDecodeTime: 0, samples: [] },
						{ trackId: 2, baseMediaDecodeTime: 0, samples: [] },
					] as unknown as [MediaSegmentTrack],
				},
			),
			'tracks must be a list of 1 track, received 2 tracks',
		],
		[
			'the trunVersion 2',
			segment([], { trunVersion: 2 as 1 }),
			'trunVersion must be an integer from 0 to 1, received 2',
		],
		[
			'a duration of 0 before the last sample',
			segment([sample(), sample({ duration: 0 }), sample()]),
			'duration must be an integer from 1 to 4294967295, received 0',
		],
		[
			'a duration of 0 in the first of two samples',
			segment([sample({ duration: 0 }), sample()]),
			'duration must be an integer from 1 to 4294967295, received 0',
		],
		[
			'a negative duration of the last sample',
			segment([sample({ duration: -1 })]),
			'duration must be an integer from 0 to 4294967295, received -1',
		],
		[
			'flags above 32 bits',
			segment([sample({ flags: 2 ** 32 })]),
			'flags must be an integer from 0 to 4294967295, received 4294967296',
		],
		[
			'a negative offset with version 0',
			segment([sample({ compositionTimeOffset: -1 })], { trunVersion: 0 }),
			'compositionTimeOffset must be an integer from 0 to 4294967295, received -1',
		],
		[
			'an offset above the field of version 1',
			segment([sample({ compositionTimeOffset: 2 ** 31 })]),
			'compositionTimeOffset must be an integer from -2147483648 to 2147483647, received 2147483648',
		],
		[
			'two samples with one composition time',
			segment([sample({ compositionTimeOffset: 6000 }), sample(), sample()]),
			'compositionTimeOffset must be a value that gives each sample its own composition time, received 0',
		],
		[
			'a sample with sync and flags',
			segment([sample({ sync: true, flags: KEY })]),
			'flags must be no value for a sample with sync, received 33554432',
		],
		[
			'a sample with sync false and flags',
			segment([sample({ sync: false, flags: 0 })]),
			'flags must be no value for a sample with sync, received 0',
		],
		[
			'a sample with data and nalUnits',
			segment([sample({ data: new Uint8Array(1), nalUnits: [new Uint8Array(1)] })]),
			'nalUnits must be no value for a sample with data, received 1 NAL units',
		],
		[
			'a sample with no data and no nalUnits',
			segment([sample({ data: undefined })]),
			'data must be the bytes of a sample with no nalUnits, received undefined',
		],
		[
			'a list of byte arrays in data',
			segment([sample({ data: [new Uint8Array(1)] as unknown as Uint8Array })]),
			'data must be a Uint8Array, received another type',
		],
		[
			'the constructor Uint8Array in data',
			segment([sample({ data: Uint8Array as unknown as Uint8Array })]),
			'data must be a Uint8Array, received another type',
		],
		[
			'an Int8Array in data',
			segment([sample({ data: new Int8Array(2) as unknown as Uint8Array })]),
			'data must be a Uint8Array, received another type',
		],
		[
			'a Uint8ClampedArray in data',
			segment([sample({ data: new Uint8ClampedArray(2) as unknown as Uint8Array })]),
			'data must be a Uint8Array, received another type',
		],
		[
			'an ArrayBuffer in data',
			segment([sample({ data: new ArrayBuffer(1) as unknown as Uint8Array })]),
			'data must be a Uint8Array, received another type',
		],
		[
			'an ArrayBuffer in nalUnits',
			segment([sample({ nalUnits: [new ArrayBuffer(1) as unknown as Uint8Array] })]),
			'item of nalUnits must be a Uint8Array, received another type',
		],
		[
			'a Uint16Array in data',
			segment([sample({ data: new Uint16Array(2) as unknown as Uint8Array })]),
			'data must be a Uint8Array, received another type',
		],
		[
			'a list of byte arrays in an item of nalUnits',
			segment([sample({ nalUnits: [[new Uint8Array(5)] as unknown as Uint8Array] })]),
			'item of nalUnits must be a Uint8Array, received another type',
		],
		[
			'a Uint8Array in place of the list nalUnits',
			segment([sample({ nalUnits: new Uint8Array(2) as unknown as Uint8Array[] })]),
			'item of nalUnits must be a Uint8Array, received another type',
		],
		[
			'a string in initializationVector',
			segment([sample({ initializationVector: 'a1b2c3d4e5f60718' as unknown as Uint8Array })]),
			'initializationVector must be a Uint8Array, received another type',
		],
		[
			'a Uint16Array in initializationVector',
			segment([sample({ initializationVector: new Uint16Array(8) as unknown as Uint8Array })]),
			'initializationVector must be a Uint8Array, received another type',
		],
		[
			'a box object in before',
			segment([], {}, { before: [{ type: 'styp' } as unknown as Uint8Array] }),
			'item of before must be a Uint8Array, received another type',
		],
		[
			'a Uint8Array in place of the list before',
			segment([], {}, { before: boxBytes('styp') as unknown as Uint8Array[] }),
			'item of before must be a Uint8Array, received another type',
		],
		[
			'a Uint16Array in before',
			segment(
				[],
				{},
				{ before: [new Uint16Array(boxBytes('free').buffer) as unknown as Uint8Array] },
			),
			'item of before must be a Uint8Array, received another type',
		],
	]

	for (const [name, input, message] of ERRORS) {
		it(`should throw a RangeError for ${name}`, function () {
			assert.throws(() => writeMediaSegment(input), new RangeError(message))
		})
	}

	for (const value of [-1, 2 ** 32, 1.5, NaN, '1' as unknown as number]) {
		it(`should throw a RangeError that names the field for the value ${value} of the type ${typeof value}`, function () {
			const max = 4294967295

			assert.throws(
				() => write([], { trackId: value }),
				new RangeError(`trackId must be an integer from 1 to ${max}, received ${value}`),
			)
			assert.throws(
				() => write([], {}, { sequenceNumber: value }),
				new RangeError(`sequenceNumber must be an integer from 0 to ${max}, received ${value}`),
			)

			for (const name of [
				'defaultSampleDuration',
				'defaultSampleSize',
				'defaultSampleFlags',
			] as const) {
				assert.throws(
					() => write([], { defaults: { [name]: value } }),
					new RangeError(`defaults.${name} must be an integer from 0 to ${max}, received ${value}`),
				)
			}
		})
	}

	it('should throw a RangeError for the trackId 0', function () {
		assert.throws(
			() => write([], { trackId: 0 }),
			new RangeError('trackId must be an integer from 1 to 4294967295, received 0'),
		)
	})

	for (const value of [-1, 1.5, 2 ** 53, NaN, Infinity, BigInt(-1), MAX_UINT64 + BigInt(1), '1']) {
		it(`should throw a RangeError for the baseMediaDecodeTime ${value} of the type ${typeof value}`, function () {
			assert.throws(
				() => write([], { baseMediaDecodeTime: value as number }),
				new RangeError(
					`baseMediaDecodeTime must be an integer from 0 to 2^64 - 1, and a number at most 2^53 - 1, received ${value}`,
				),
			)
		})
	}

	it('should throw a RangeError for an mdat box of more than 2^32 - 1 bytes', function () {
		const mib = new Uint8Array(2 ** 20)
		const samples = Array.from({ length: 4096 }, () => sample({ data: mib }))

		assert.throws(
			() => write(samples),
			new RangeError(
				'size of the mdat box must be an integer from 0 to 4294967295, received 4294967304',
			),
		)
	})

	it('should throw a RangeError for a moof box that is too large for the signed field data_offset', function () {
		// The senc box has 254 bytes for each sample. The list has the length 42 and gives one item.
		const items = [{ bytesOfClearData: 42, bytesOfProtectedData: 0 }]
		const subsamples = { length: 42, [Symbol.iterator]: () => items.values() }
		const protectedSample = sample({
			data: new Uint8Array(42),
			subsamples: subsamples as unknown as SampleEncryptionSubsample[],
		})
		const samples = Array<MediaSegmentSample>(8_500_000).fill(protectedSample)

		assert.throws(
			() => write(samples),
			new RangeError(
				'size of the moof box must be an integer from 0 to 2147483639, received 2159000153',
			),
		)
	})

	const LAYOUTS: [
		name: string,
		samples: MediaSegmentSample[],
		defaults: number,
		first: number,
		fields: number,
	][] = [
		['one sample', [sample()], 3, 0, 0],
		['equal samples', [sample(), sample(), sample()], 3, 0, 0],
		['different durations', [sample({ duration: 1 }), sample()], 2, 0, 1],
		['different sizes', [sample({ data: new Uint8Array(1) }), sample()], 2, 0, 1],
		['different first flags', [sample(), sample({ sync: false })], 3, 1, 0],
		['different flags', [sample(), sample({ sync: false }), sample()], 2, 0, 1],
		['an offset', [sample({ compositionTimeOffset: 1 }), sample()], 3, 0, 1],
		[
			'every field in the trun box',
			[1, 2, 3].map(n =>
				sample({ duration: n, flags: n, data: new Uint8Array(n), compositionTimeOffset: n }),
			),
			0,
			0,
			4,
		],
		[
			'first_sample_flags and three fields',
			[
				sample({ duration: 1, data: new Uint8Array(1), compositionTimeOffset: 1 }),
				sample({ duration: 2, data: new Uint8Array(2), compositionTimeOffset: 1, sync: false }),
			],
			1,
			1,
			3,
		],
	]

	for (const [name, samples, defaults, first, fields] of LAYOUTS) {
		it(`should write the moof box with the least number of bytes for ${name}`, function () {
			const bytes = write(samples)
			const { mdat, trun } = parse(bytes)
			const moofSize = new DataView(bytes.buffer).getUint32(0)

			assert.strictEqual(moofSize, 88 + 4 * (defaults + first + fields * samples.length))
			assert.strictEqual(bytes.length, moofSize + 8 + mdat.data.length)
			assert.strictEqual(trun.dataOffset, moofSize + 8)
		})
	}
})

describe('writeMediaSegment with protected samples', function () {
	const IV8 = new Uint8Array(8).fill(7)
	const IV16 = new Uint8Array(16).fill(7)

	function ranges(...counts: [clear: number, locked: number][]): SampleEncryptionSubsample[] {
		return counts.map(([bytesOfClearData, bytesOfProtectedData]) => ({
			bytesOfClearData,
			bytesOfProtectedData,
		}))
	}

	it('should write the bytes of saiz, saio, and senc after the trun box', function () {
		const bytes = write([
			sample({
				data: new Uint8Array([1, 2, 3, 4, 5]),
				initializationVector: new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]),
				subsamples: ranges([2, 3]),
			}),
			sample({
				data: new Uint8Array([6, 7, 8, 9, 10]),
				initializationVector: new Uint8Array([9, 10, 11, 12, 13, 14, 15, 16]),
				subsamples: ranges([5, 0]),
			}),
		])
		const boxes = [
			[0, 0, 0, 17, 0x73, 0x61, 0x69, 0x7a, 0, 0, 0, 0, 16, 0, 0, 0, 2], // saiz: a size of 16
			[0, 0, 0, 20, 0x73, 0x61, 0x69, 0x6f, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 153], // saio: offset 153
			[0, 0, 0, 48, 0x73, 0x65, 0x6e, 0x63, 0, 0, 0, 2, 0, 0, 0, 2], // senc: flags 0x000002
			[1, 2, 3, 4, 5, 6, 7, 8, 0, 1, 0, 2, 0, 0, 0, 3], // byte 153 of the moof box
			[9, 10, 11, 12, 13, 14, 15, 16, 0, 1, 0, 5, 0, 0, 0, 0],
			[0, 0, 0, 18, 0x6d, 0x64, 0x61, 0x74, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10], // mdat
		].flat()

		assert.deepStrictEqual(trafTypes(bytes), ['tfhd', 'tfdt', 'trun', 'saiz', 'saio', 'senc'])
		assert.deepStrictEqual(bytes.subarray(-boxes.length), new Uint8Array(boxes))
	})

	it('should write the size of each sample in saiz if the sizes differ', function () {
		const samples = [
			sample({
				data: new Uint8Array(40),
				initializationVector: IV16,
				subsamples: ranges([8, 16], [0, 16]),
			}),
			sample({
				data: new Uint8Array(40),
				initializationVector: IV16,
				subsamples: ranges([40, 0]),
			}),
		]
		const before = [boxBytes('free', new Uint8Array(24))]
		const bytes = write(samples, {}, { before })
		const { saiz, saio, senc } = parse(bytes)

		assert.ok(saiz && saio && senc)
		assert.strictEqual(saiz.defaultSampleInfoSize, 0)
		assert.deepStrictEqual(saiz.sampleInfoSize, [16 + 2 + 12, 16 + 2 + 6])
		assert.deepStrictEqual(
			decodeSencSamples(senc, 16),
			samples.map(({ initializationVector, subsamples }) => ({
				initializationVector,
				subsamples,
			})),
		)

		// The offset counts from the moof box and not from the start of the segment.
		const at = 32 + Number(saio.offset[0])

		assert.strictEqual(senc.data.byteOffset, at)
	})

	it('should write the size of each sample in saiz if a sample between equal samples differs', function () {
		const { saiz } = parse(
			write([
				sample({ subsamples: ranges([4, 0]) }),
				sample({ subsamples: ranges([2, 0], [2, 0]) }),
				sample({ subsamples: ranges([4, 0]) }),
			]),
		)

		assert.strictEqual(saiz?.defaultSampleInfoSize, 0)
		assert.deepStrictEqual(saiz?.sampleInfoSize, [8, 14, 8])
	})

	it('should write byte counts of more than 8 and 16 bits', function () {
		const subsamples = ranges([300, 70000], [0xffff, 0], [1, 2])
		const { senc } = parse(
			write([sample({ data: new Uint8Array(300 + 70000 + 0xffff + 3), subsamples })]),
		)

		assert.ok(senc)
		assert.deepStrictEqual(
			decodeSencSamples(senc, 0).map(info => info.subsamples),
			[subsamples],
		)
	})

	it('should write senc with the flags 0 for samples with an initialization vector only', function () {
		const { saiz, senc } = parse(write([sample({ initializationVector: IV16 })]))

		assert.strictEqual(senc?.flags, 0)
		assert.deepStrictEqual(senc?.data, IV16)
		assert.strictEqual(saiz?.defaultSampleInfoSize, 16)
		assert.strictEqual(saiz?.sampleCount, 1)
	})

	it('should write senc with no initialization vector for samples with subsamples only', function () {
		const { saiz, senc } = parse(write([sample({ subsamples: ranges([1, 3]) })]))

		assert.strictEqual(senc?.flags, 2)
		assert.deepStrictEqual(senc?.data, new Uint8Array([0, 1, 0, 1, 0, 0, 0, 3]))
		assert.strictEqual(saiz?.defaultSampleInfoSize, 8)
	})

	it('should write none of the three boxes for samples with neither value', function () {
		const subsamples = null as unknown as undefined

		assert.deepStrictEqual(write([sample({ subsamples })]), write([sample()]))
		assert.deepStrictEqual(trafTypes(write([sample()])), ['tfhd', 'tfdt', 'trun'])
	})

	it('should compare the byte counts of nalUnits with the length fields', function () {
		const nalUnits = [new Uint8Array(6), new Uint8Array(2)]

		assert.ok(write([sample({ nalUnits, subsamples: ranges([5, 5], [6, 0]) })]))
		assert.throws(
			() => write([sample({ nalUnits, subsamples: ranges([1, 5], [2, 0]) })]),
			new RangeError(
				'subsamples must be byte counts with the sum 16, the size of the sample, received 8',
			),
		)
	})

	for (const [size, most] of [
		[0, 42],
		[8, 40],
		[16, 39],
	]) {
		it(`should write at most ${most} subsamples for an initialization vector of ${size} bytes`, function () {
			const run = (count: number): Uint8Array =>
				write([
					sample({
						data: new Uint8Array(count),
						initializationVector: size ? new Uint8Array(size) : undefined,
						subsamples: ranges(...Array.from({ length: count }, (): [number, number] => [1, 0])),
					}),
				])

			assert.strictEqual(parse(run(most)).saiz?.defaultSampleInfoSize, size + 2 + 6 * most)

			for (const count of [0, most + 1]) {
				assert.throws(
					() => run(count),
					new RangeError(
						`subsamples.length must be an integer from 1 to ${most}, received ${count}`,
					),
				)
			}
		})
	}

	const WHOLE = ranges([0, 4])
	const ERRORS: [name: string, samples: SampleFields[], message: string][] = [
		[
			'an initialization vector of 12 bytes',
			[{ initializationVector: new Uint8Array(12) }],
			'initializationVector must be 8 or 16 bytes, received 12 bytes',
		],
		[
			'an initialization vector of 0 bytes',
			[{ initializationVector: new Uint8Array(0) }],
			'initializationVector must be 8 or 16 bytes, received 0 bytes',
		],
		[
			'initialization vectors of two lengths',
			[{ initializationVector: IV8 }, { initializationVector: IV16 }],
			'initializationVector must be 8 bytes in each sample, as in the first sample, received 16 bytes',
		],
		[
			'a second sample with no initialization vector',
			[{ initializationVector: IV8 }, {}],
			'initializationVector must be 8 bytes in each sample, as in the first sample, received undefined',
		],
		[
			'a second sample with an initialization vector',
			[{}, { initializationVector: IV8 }],
			'initializationVector must be missing in each sample, as in the first sample, received 8 bytes',
		],
		[
			'a second sample with no subsamples',
			[{ subsamples: WHOLE }, {}],
			'subsamples must be a list in each sample, as in the first sample, received undefined',
		],
		[
			'a second sample with subsamples',
			[{}, { subsamples: WHOLE }],
			'subsamples must be missing in each sample, as in the first sample, received 1 subsamples',
		],
		[
			'a bytesOfClearData above 16 bits',
			[{ subsamples: ranges([0x10000, 0]) }],
			'bytesOfClearData must be an integer from 0 to 65535, received 65536',
		],
		[
			'a bytesOfProtectedData above 32 bits',
			[{ subsamples: ranges([0, 2 ** 32]) }],
			'bytesOfProtectedData must be an integer from 0 to 4294967295, received 4294967296',
		],
		[
			'a subsample with 0 for both counts',
			[{ subsamples: [...WHOLE, ...ranges([0, 0])] }],
			'bytesOfClearData must be more than 0 for a bytesOfProtectedData of 0, received 0',
		],
		[
			'counts that do not give the size of the sample',
			[{ subsamples: ranges([4, 4]) }],
			'subsamples must be byte counts with the sum 4, the size of the sample, received 8',
		],
	]

	for (const [name, samples, message] of ERRORS) {
		it(`should throw a RangeError for ${name}`, function () {
			assert.throws(() => write(samples.map(sample)), new RangeError(message))
		})
	}
})
