import {
	assert,
	createDefaultReaderConfig,
	describe,
	filterBoxes,
	isIsoBoxType,
	it,
	readIsoBoxes,
	readSubs,
	writeSubs,
} from '../util/box.ts'
import {
	CODEC_PARAMETER_CASES,
	codecParameterBox,
	VERSION_2_ENTRIES,
	VERSION_2_LONG,
	VERSION_2_SHORT,
} from '../util/subsBoxes.ts'
import { writeWith } from '../util/writeWith.ts'
import { boxBytes } from '../util/wideBoxes.ts'

describe('readSubs', function () {
	it('should correctly parse the box from sample data', function () {
		const boxes = filterBoxes('subsample.m4s', 'subs', { readers: { subs: readSubs } })

		assert.strictEqual(boxes.length, 1)
		assert.strictEqual(boxes[0].type, 'subs')

		const { entries } = boxes[0]
		assert.strictEqual(entries.length, 1)

		const entry = entries[0]
		assert.strictEqual(entry.sampleDelta, 1)
		assert.strictEqual(entry.subsamples.length, 3)
		assert.strictEqual(entry.subsamples.length, 3)

		const subsample = entry.subsamples[0]
		assert.strictEqual(subsample.subsampleSize, 5)
		assert.strictEqual(subsample.subsamplePriority, 0)
		assert.strictEqual(subsample.discardable, 0)
		assert.strictEqual(subsample.codecSpecificParameters, 0)
	})

	it('should read a distinct value in each field of a version 1 box', function () {
		// The 32-bit values have the top bit set, so a signed read gives a negative number.
		const bytes = boxBytes(
			'subs',
			[1, 1],
			[0, 3],
			[1, 4],
			[0x80000001, 4],
			[1, 2],
			[0x80000002, 4],
			[3, 1],
			[4, 1],
			[0x80000005, 4],
		)
		const [box] = readIsoBoxes(bytes, { readers: { subs: readSubs } })

		assert.ok(isIsoBoxType('subs', box))
		assert.deepStrictEqual(box.entries, [
			{
				sampleDelta: 0x80000001,
				subsamples: [
					{
						subsampleSize: 0x80000002,
						subsamplePriority: 3,
						discardable: 4,
						codecSpecificParameters: 0x80000005,
					},
				],
			},
		])
	})

	it('should read each form of a sub-sample of a version 2 box', function () {
		const [box] = readIsoBoxes(VERSION_2_SHORT, { readers: { subs: readSubs } })

		assert.deepStrictEqual(box, {
			type: 'subs',
			version: 2,
			flags: 0,
			isSize16Bits: 1,
			isShortRef: 1,
			entries: [
				{
					sampleDelta: 1,
					subsamples: [
						{
							subsampleSize: 6,
							referenceIdx: 5,
							discardable: undefined,
							cspLengthMinus1: undefined,
							subsamplePriority: undefined,
							codecSpecificParameters: undefined,
						},
						{
							subsampleSize: 7,
							referenceIdx: undefined,
							discardable: 1,
							cspLengthMinus1: 0,
							subsamplePriority: undefined,
							codecSpecificParameters: undefined,
						},
						{
							subsampleSize: 8,
							referenceIdx: undefined,
							discardable: 0,
							cspLengthMinus1: 3,
							subsamplePriority: 9,
							codecSpecificParameters: 0x8000000a,
						},
					],
				},
			],
		})
	})

	it('should read 32-bit sizes and a 15-bit reference index in a version 2 box', function () {
		const [box] = readIsoBoxes(VERSION_2_LONG, { readers: { subs: readSubs } })

		assert.ok(isIsoBoxType('subs', box))
		assert.ok(box.version === 2)
		assert.deepStrictEqual([box.isSize16Bits, box.isShortRef], [0, 0])
		assert.deepStrictEqual(box.entries[0].subsamples, [
			{
				subsampleSize: 70000,
				referenceIdx: 300,
				discardable: undefined,
				cspLengthMinus1: undefined,
				subsamplePriority: undefined,
				codecSpecificParameters: undefined,
			},
			{
				subsampleSize: 70001,
				referenceIdx: undefined,
				discardable: 0,
				cspLengthMinus1: 1,
				subsamplePriority: undefined,
				codecSpecificParameters: 0x1234,
			},
			{
				subsampleSize: 70002,
				referenceIdx: undefined,
				discardable: 1,
				cspLengthMinus1: 2,
				subsamplePriority: 255,
				codecSpecificParameters: undefined,
			},
		])
	})

	it('should read each entry of a version 2 box, and the value 0 of a field', function () {
		const [box] = readIsoBoxes(VERSION_2_ENTRIES, { readers: { subs: readSubs } })

		assert.deepStrictEqual(box, {
			type: 'subs',
			version: 2,
			flags: 0,
			isSize16Bits: 1,
			isShortRef: 0,
			entries: [
				{
					sampleDelta: 0x80000002,
					subsamples: [
						{
							subsampleSize: 6,
							referenceIdx: 0,
							discardable: undefined,
							cspLengthMinus1: undefined,
							subsamplePriority: undefined,
							codecSpecificParameters: undefined,
						},
					],
				},
				{
					sampleDelta: 3,
					subsamples: [
						{
							subsampleSize: 7,
							referenceIdx: undefined,
							discardable: 1,
							cspLengthMinus1: 0,
							subsamplePriority: 0,
							codecSpecificParameters: 0,
						},
					],
				},
			],
		})
	})

	it('should read every key of a version 2 sub-sample in one order', function () {
		const [box] = readIsoBoxes(VERSION_2_SHORT, { readers: { subs: readSubs } })

		assert.ok(isIsoBoxType('subs', box))

		for (const subsample of box.entries[0].subsamples) {
			assert.deepStrictEqual(Object.keys(subsample), [
				'subsampleSize',
				'referenceIdx',
				'discardable',
				'cspLengthMinus1',
				'subsamplePriority',
				'codecSpecificParameters',
			])
		}
	})

	for (const [length, value] of CODEC_PARAMETER_CASES) {
		it(`should read codecSpecificParameters of ${length} bytes in a version 2 box`, function () {
			const [box] = readIsoBoxes(codecParameterBox(length, value), {
				readers: { subs: readSubs },
			})

			assert.ok(isIsoBoxType('subs', box))
			assert.ok(box.version === 2)
			assert.strictEqual(box.entries[0].subsamples[0].cspLengthMinus1, length - 1)
			assert.strictEqual(box.entries[0].subsamples[0].codecSpecificParameters, value)
		})
	}

	for (const [name, source] of [
		['16-bit sizes and a 7-bit reference index', VERSION_2_SHORT],
		['32-bit sizes and a 15-bit reference index', VERSION_2_LONG],
		['16-bit sizes and a 15-bit reference index', VERSION_2_ENTRIES],
	] as const) {
		it(`should write the source bytes after a read of a version 2 box with ${name}`, function () {
			const [box] = readIsoBoxes(source, createDefaultReaderConfig())

			assert.ok(isIsoBoxType('subs', box))
			assert.deepStrictEqual(writeWith(writeSubs, box), source)
		})
	}

	it('should not return the reserved bits of a version 2 box', function () {
		// The 6 reserved bits after is_short_ref and the 2 reserved bits of the sub-sample are 1.
		const bytes = boxBytes(
			'subs',
			[2, 1],
			[0, 3],
			[1, 4],
			[0xff, 1],
			[1, 4],
			[1, 2],
			[6, 2],
			[0x43, 1],
		)
		const [box] = readIsoBoxes(bytes, { readers: { subs: readSubs } })

		assert.ok(isIsoBoxType('subs', box))
		assert.ok(box.version === 2)
		assert.deepStrictEqual([box.isSize16Bits, box.isShortRef], [1, 1])
		assert.deepStrictEqual(box.entries[0].subsamples[0], {
			subsampleSize: 6,
			referenceIdx: undefined,
			discardable: 1,
			cspLengthMinus1: 0,
			subsamplePriority: undefined,
			codecSpecificParameters: undefined,
		})
		assert.deepStrictEqual(
			writeWith(writeSubs, box),
			boxBytes('subs', [2, 1], [0, 3], [1, 4], [0xc0, 1], [1, 4], [1, 2], [6, 2], [0x40, 1]),
		)
	})

	it('should read a version 2 box with no entry', function () {
		const [box] = readIsoBoxes(boxBytes('subs', [2, 1], [5, 3], [0, 4], [0x80, 1]), {
			readers: { subs: readSubs },
		})

		assert.deepStrictEqual(box, {
			type: 'subs',
			version: 2,
			flags: 5,
			isSize16Bits: 1,
			isShortRef: 0,
			entries: [],
		})
	})

	it('should throw a RangeError for a version 2 box that ends inside a sub-sample', function () {
		const bytes = VERSION_2_SHORT.slice(0, VERSION_2_SHORT.length - 1)

		new DataView(bytes.buffer).setUint32(0, bytes.length)

		assert.throws(() => readIsoBoxes(bytes, { readers: { subs: readSubs } }), RangeError)
	})
})
