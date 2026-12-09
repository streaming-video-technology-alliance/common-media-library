import { writeWith } from './util/writeWith.ts'
import {
	assert,
	createDefaultReaderConfig,
	createDefaultWriterConfig,
	createIsoBoxReadCursor,
	describe,
	isIsoBoxType,
	it,
	readBytes,
	readEmsg,
	readInt64AsBigInt,
	readIsoBoxes,
	readSubs,
	readTerminatedUtf8,
	readUint24,
	readUint32,
	readUint8,
	writeEmsg,
	writeIsoBoxes,
	writeSubs,
	type EventMessageBox,
	type FullBox,
	type IsoBoxReadCursor,
	type SubSampleInformationBox,
	type SubSampleInformationEntry,
	type SubSampleInformationSubsample,
	type SubSampleInformationSubsampleV2,
	type SubSampleReferenceTableEntry,
	type TrackFragmentBaseMediaDecodeTimeBox,
} from './util/box.ts'
import { expectType, type Equal } from './util/expectType.ts'

// The compile-time assertions of the RFC for a union on `version`. The type check of the repository is the test.
// Every `@ts-expect-error` line must fail to compile, and every other line must compile.
// The tests also run and assert the values of the same fields.

const SUBS: SubSampleInformationBox = {
	type: 'subs',
	version: 1,
	flags: 0,
	entries: [
		{
			sampleDelta: 1,
			subsamples: [
				{ subsampleSize: 70000, subsamplePriority: 3, discardable: 1, codecSpecificParameters: 5 },
			],
		},
	],
}

const SUBS_2: SubSampleInformationBox = {
	type: 'subs',
	version: 2,
	flags: 0,
	isSize16Bits: 1,
	isShortRef: 1,
	entries: [
		{
			sampleDelta: 1,
			subsamples: [
				{ subsampleSize: 6, referenceIdx: 2 },
				{ subsampleSize: 7, discardable: 1, cspLengthMinus1: 0 },
				{
					subsampleSize: 8,
					discardable: 0,
					cspLengthMinus1: 3,
					subsamplePriority: 9,
					codecSpecificParameters: 10,
				},
			],
		},
	],
}

const EMSG_FIELDS = {
	type: 'emsg',
	flags: 0,
	schemeIdUri: 'urn:example:event',
	value: '1',
	timescale: 1000,
	eventDuration: 2,
	id: 3,
	messageData: new Uint8Array([0xff]),
} as const

const EMSG_0: EventMessageBox = { ...EMSG_FIELDS, version: 0, presentationTimeDelta: 4 }
const EMSG_1: EventMessageBox = { ...EMSG_FIELDS, version: 1, presentationTime: 5 }

describe('SubSampleInformationBox', function () {
	it('should narrow a box of a list to the fields of its version with a test of version', function () {
		const bytes = writeIsoBoxes([SUBS, SUBS_2], createDefaultWriterConfig())
		const priorities: (number | undefined)[] = []
		const sizes: number[] = []

		for (const box of readIsoBoxes(bytes, createDefaultReaderConfig())) {
			assert.ok(isIsoBoxType('subs', box))
			expectType<Equal<typeof box, SubSampleInformationBox>>(true)
			expectType<Equal<typeof box.version, 0 | 1 | 2>>(true)

			const entry = box.entries[0]
			const subsample = entry.subsamples[0]

			expectType<Equal<typeof entry.sampleDelta, number>>(true)
			expectType<Equal<typeof subsample.subsampleSize, number>>(true)
			expectType<Equal<typeof subsample.subsamplePriority, number | undefined>>(true)
			expectType<Equal<typeof subsample.discardable, number | undefined>>(true)
			expectType<Equal<typeof subsample.codecSpecificParameters, number | undefined>>(true)
			assert.strictEqual(entry.sampleDelta, 1)
			sizes.push(subsample.subsampleSize)

			if (box.version !== 2) {
				const narrowed = box.entries[0].subsamples[0]

				expectType<Equal<typeof box.version, 0 | 1>>(true)
				expectType<Equal<typeof box.entries, SubSampleInformationEntry[]>>(true)
				expectType<Equal<typeof narrowed, SubSampleInformationSubsample>>(true)
				expectType<Equal<typeof narrowed.subsamplePriority, number>>(true)
				expectType<Equal<typeof narrowed.discardable, number>>(true)
				expectType<Equal<typeof narrowed.codecSpecificParameters, number>>(true)
				assert.deepStrictEqual(
					[narrowed.subsamplePriority, narrowed.discardable, narrowed.codecSpecificParameters],
					[3, 1, 5],
				)
			} else {
				expectType<Equal<typeof box.isSize16Bits, number>>(true)
				expectType<Equal<typeof box.isShortRef, number>>(true)
				expectType<
					Equal<typeof box.entries, SubSampleInformationEntry<SubSampleInformationSubsampleV2>[]>
				>(true)
				assert.deepStrictEqual([box.isSize16Bits, box.isShortRef], [1, 1])
				priorities.push(...box.entries[0].subsamples.map(item => item.subsamplePriority))
			}
		}

		assert.deepStrictEqual(sizes, [70000, 6])
		assert.deepStrictEqual(priorities, [undefined, undefined, 9])
	})

	it('should give readSubs the result type of every version', function () {
		type Result = ReturnType<typeof readSubs>

		expectType<Equal<Result, SubSampleInformationBox | undefined>>(true)
		expectType<Equal<NonNullable<Result>['version'], 0 | 1 | 2>>(true)

		const versions: number[] = []

		for (const source of [SUBS, SUBS_2]) {
			const cursor = createIsoBoxReadCursor(writeWith(writeSubs, source))

			cursor.pos = 8

			const box = readSubs(cursor)
			const subsample = box?.entries[0].subsamples[0]

			// A direct call needs the test of `version` before a field of versions 0 and 1.
			expectType<
				Equal<
					typeof subsample,
					SubSampleInformationSubsample | SubSampleInformationSubsampleV2 | undefined
				>
			>(true)
			expectType<Equal<NonNullable<typeof subsample>['discardable'], number | undefined>>(true)
			assert.ok(box && subsample)
			assert.strictEqual(subsample.subsampleSize, source === SUBS ? 70000 : 6)
			versions.push(box.version)

			if (box.version !== 2) {
				expectType<
					Equal<(typeof box.entries)[number]['subsamples'][number]['discardable'], number>
				>(true)
				assert.strictEqual(box.entries[0].subsamples[0].discardable, 1)
			}
		}

		assert.deepStrictEqual(versions, [1, 2])
	})

	it('should give a sub-sample of version 2 one of two forms', function () {
		const box = SUBS_2

		assert.ok(box.version === 2)

		const sizes: number[] = []
		const indexes: number[] = []
		const properties: SubSampleReferenceTableEntry[] = []

		for (const subsample of box.entries[0].subsamples) {
			expectType<Equal<typeof subsample.subsampleSize, number>>(true)
			sizes.push(subsample.subsampleSize)

			if (subsample.referenceIdx !== undefined) {
				expectType<Equal<typeof subsample.referenceIdx, number>>(true)
				expectType<Equal<typeof subsample.discardable, undefined>>(true)
				expectType<Equal<typeof subsample.cspLengthMinus1, undefined>>(true)
				indexes.push(subsample.referenceIdx)
			} else {
				expectType<Equal<typeof subsample.discardable, number>>(true)
				expectType<Equal<typeof subsample.cspLengthMinus1, number>>(true)
				expectType<Equal<typeof subsample.subsamplePriority, number | undefined>>(true)
				expectType<Equal<typeof subsample.codecSpecificParameters, number | undefined>>(true)
				properties.push(subsample)
			}
		}

		assert.deepStrictEqual(sizes, [6, 7, 8])
		assert.deepStrictEqual(indexes, [2])
		assert.strictEqual(properties.length, 2)
		assert.strictEqual(properties[0].subsamplePriority, undefined)
		assert.strictEqual(properties[1].codecSpecificParameters, 10)
	})

	it('should reject a box object with the fields of another version', function () {
		const subsample = {
			subsampleSize: 6,
			subsamplePriority: 0,
			discardable: 0,
			cspLengthMinus1: 3,
			codecSpecificParameters: 0,
		}
		const boxes: SubSampleInformationBox[] = [
			// @ts-expect-error A box object of version 1 has no `isSize16Bits` field.
			{ type: 'subs', version: 1, flags: 0, isSize16Bits: 1, isShortRef: 1, entries: [] },
			// @ts-expect-error A box object of version 2 needs `isSize16Bits` and `isShortRef`.
			{ type: 'subs', version: 2, flags: 0, entries: [] },
			// @ts-expect-error The syntax of the box has no version 3.
			{ type: 'subs', version: 3, flags: 0, entries: [] },
			{
				type: 'subs',
				version: 0,
				flags: 0,
				// @ts-expect-error A sub-sample of version 0 needs `subsamplePriority`, `discardable`, and `codecSpecificParameters`.
				entries: [{ sampleDelta: 1, subsamples: [{ subsampleSize: 6 }] }],
			},
			{
				type: 'subs',
				version: 2,
				flags: 0,
				isSize16Bits: 1,
				isShortRef: 1,
				// @ts-expect-error A sub-sample of version 2 has `referenceIdx` or `discardable`, not both.
				entries: [{ sampleDelta: 1, subsamples: [{ ...subsample, referenceIdx: 1 }] }],
			},
		]

		assert.strictEqual(boxes.length, 5)
	})

	it('should reject a box object in a variable with a literal type and a number version at the write call', function () {
		const untyped = { type: 'subs' as const, version: 1, flags: 0, entries: [] }
		const checked = {
			type: 'subs',
			version: 1,
			flags: 0,
			entries: [],
		} satisfies SubSampleInformationBox

		assert.deepStrictEqual(
			// @ts-expect-error The `version` of the variable is a `number`.
			writeWith(writeSubs, untyped),
			writeWith(writeSubs, checked),
		)
	})

	it('should reject a custom reader that returns the result of readUint8 as version', function () {
		function readWithGreater(cursor: IsoBoxReadCursor): SubSampleInformationBox | undefined {
			const version = readUint8(cursor)

			if (version > 1) {
				return
			}

			// @ts-expect-error A test with `>` does not narrow a `number` to 0 or 1.
			return { type: 'subs', version, flags: readUint24(cursor), entries: [] }
		}

		function readWithNotEqual(cursor: IsoBoxReadCursor): SubSampleInformationBox | undefined {
			const version = readUint8(cursor)

			if (version !== 0 && version !== 1) {
				return
			}

			return { type: 'subs', version, flags: readUint24(cursor), entries: [] }
		}

		const bytes = writeIsoBoxes([SUBS, SUBS_2], createDefaultWriterConfig())

		for (const reader of [readWithGreater, readWithNotEqual]) {
			const boxes = readIsoBoxes(bytes, { readers: { subs: reader } })

			assert.ok(isIsoBoxType('subs', boxes[0]))
			assert.strictEqual(boxes[0].version, 1)
			assert.strictEqual(isIsoBoxType('subs', boxes[1]), false)
		}
	})

	it('should keep FullBox, SubSampleInformationEntry, and every other box type with no type argument', function () {
		const full: FullBox = { version: 7, flags: 0 }
		const zero: FullBox<0> = { version: 0, flags: 0 }

		expectType<Equal<FullBox['version'], number>>(true)
		expectType<Equal<FullBox<0 | 1>['version'], 0 | 1>>(true)
		expectType<
			Equal<SubSampleInformationEntry['subsamples'][number], SubSampleInformationSubsample>
		>(true)
		expectType<Equal<TrackFragmentBaseMediaDecodeTimeBox['version'], number>>(true)
		assert.deepStrictEqual([full.version, zero.version], [7, 0])
	})
})

describe('EventMessageBox', function () {
	it('should select the time field of a box of a list with a test of version', function () {
		const bytes = writeIsoBoxes([EMSG_0, EMSG_1], createDefaultWriterConfig())
		const times: number[] = []

		for (const box of readIsoBoxes(bytes, createDefaultReaderConfig())) {
			assert.ok(isIsoBoxType('emsg', box))
			expectType<Equal<typeof box, EventMessageBox>>(true)
			expectType<Equal<typeof box.version, 0 | 1>>(true)
			expectType<Equal<typeof box.presentationTimeDelta, number | undefined>>(true)
			expectType<Equal<typeof box.presentationTime, number | undefined>>(true)

			if (box.version === 1) {
				expectType<Equal<typeof box.presentationTime, number>>(true)
				expectType<Equal<typeof box.presentationTimeDelta, undefined>>(true)
				times.push(box.presentationTime)
			} else {
				expectType<Equal<typeof box.version, 0>>(true)
				expectType<Equal<typeof box.presentationTimeDelta, number>>(true)
				expectType<Equal<typeof box.presentationTime, undefined>>(true)
				times.push(box.presentationTimeDelta)
			}
		}

		assert.deepStrictEqual(times, [4, 5])
	})

	it('should narrow a box with a test of a time field', function () {
		const [box] = readIsoBoxes(writeWith(writeEmsg, EMSG_1), { readers: { emsg: readEmsg } })

		assert.ok(isIsoBoxType('emsg', box))

		if (box.presentationTime !== undefined) {
			expectType<Equal<typeof box.version, 1>>(true)
			expectType<Equal<typeof box.presentationTime, number>>(true)
		}

		assert.strictEqual(box.presentationTimeDelta ?? box.presentationTime, 5)
	})

	it('should give presentationTime the type of the 64-bit fields', function () {
		type Wide = Extract<EventMessageBox<bigint>, { version: 1 }>

		expectType<Equal<Wide['presentationTime'], bigint>>(true)
		expectType<
			Equal<Extract<EventMessageBox<bigint>, { version: 0 }>['presentationTimeDelta'], number>
		>(true)

		const [box] = readIsoBoxes(writeWith(writeEmsg, EMSG_1), {
			int64: readInt64AsBigInt,
			readers: { emsg: readEmsg },
		})

		assert.ok(isIsoBoxType('emsg', box))
		expectType<Equal<typeof box, EventMessageBox<bigint>>>(true)
		assert.ok(box.version === 1)
		expectType<Equal<typeof box.presentationTime, bigint>>(true)
		assert.strictEqual(box.presentationTime, BigInt(5))
	})

	it('should reject a box object with no time field or with the time field of the other version', function () {
		const boxes: EventMessageBox[] = [
			// @ts-expect-error A box object of version 0 needs `presentationTimeDelta`.
			{ ...EMSG_FIELDS, version: 0 },
			// @ts-expect-error A box object of version 1 needs `presentationTime`.
			{ ...EMSG_FIELDS, version: 1 },
			// @ts-expect-error A box object of version 0 has no `presentationTime`.
			{ ...EMSG_FIELDS, version: 0, presentationTimeDelta: 4, presentationTime: 5 },
			// @ts-expect-error The syntax of the box has no version 2.
			{ ...EMSG_FIELDS, version: 2, presentationTimeDelta: 4 },
		]

		assert.strictEqual(boxes.length, 4)
	})

	it('should reject a box object in a variable with a literal type and a number version at the write call', function () {
		const untyped = { ...EMSG_FIELDS, version: 1, presentationTime: 5 }
		const checked = { ...EMSG_FIELDS, version: 1, presentationTime: 5 } satisfies EventMessageBox

		assert.deepStrictEqual(
			// @ts-expect-error The `version` of the variable is a `number`.
			writeWith(writeEmsg, untyped),
			writeWith(writeEmsg, checked),
		)
	})

	it('should reject a custom reader that returns the result of readUint8 as version', function () {
		function readFields(cursor: IsoBoxReadCursor) {
			return {
				type: 'emsg' as const,
				flags: readUint24(cursor),
				schemeIdUri: readTerminatedUtf8(cursor),
				value: readTerminatedUtf8(cursor),
				timescale: readUint32(cursor),
				presentationTimeDelta: readUint32(cursor),
				eventDuration: readUint32(cursor),
				id: readUint32(cursor),
				messageData: readBytes(cursor, cursor.end - cursor.pos),
			}
		}

		function readWithGreater(cursor: IsoBoxReadCursor): EventMessageBox | undefined {
			const version = readUint8(cursor)

			if (version > 0) {
				return
			}

			// @ts-expect-error A test with `>` does not narrow a `number` to 0.
			return { version, ...readFields(cursor) }
		}

		function readWithNotEqual(cursor: IsoBoxReadCursor): EventMessageBox | undefined {
			const version = readUint8(cursor)

			if (version !== 0) {
				return
			}

			return { version, ...readFields(cursor) }
		}

		const bytes = writeIsoBoxes([EMSG_0, EMSG_1], createDefaultWriterConfig())

		for (const reader of [readWithGreater, readWithNotEqual]) {
			const boxes = readIsoBoxes(bytes, { readers: { emsg: reader } })

			assert.ok(isIsoBoxType('emsg', boxes[0]))
			assert.strictEqual(boxes[0].presentationTimeDelta, 4)
			assert.strictEqual(isIsoBoxType('emsg', boxes[1]), false)
		}
	})
})
