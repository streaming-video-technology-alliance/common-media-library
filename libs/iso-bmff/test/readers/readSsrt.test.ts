import {
	assert,
	createDefaultReaderConfig,
	describe,
	isIsoBoxType,
	it,
	readIsoBoxes,
	readSsrt,
	seekIsoBox,
	writeSsrt,
	type IsoBoxMap,
	type SubSampleReferenceTableBox,
	type SubSampleReferenceTableEntry,
} from '../util/box.ts'
import { expectType, type Equal } from '../util/expectType.ts'
import {
	CODEC_PARAMETER_CASES,
	codecParameterTable,
	emptyEntryTable,
	LONG_TABLE,
	SHORT_TABLE,
} from '../util/ssrtBoxes.ts'
import { boxBytes } from '../util/wideBoxes.ts'
import { writeWith } from '../util/writeWith.ts'

const EMPTY_ENTRY = {
	discardable: 0,
	cspLengthMinus1: 0,
	subsamplePriority: undefined,
	codecSpecificParameters: undefined,
}

describe('readSsrt', function () {
	it('should read an entry with a priority and codec parameters', function () {
		// #region example
		// is_short_ref is 1 and entry_count is 1. The entry has a priority and 2 bytes of codec parameters.
		const bytes = boxBytes('ssrt', [0, 1], [0, 3], [0x81, 1], [0xe8, 1], [7, 1], [0x1234, 2])
		const [box] = readIsoBoxes(bytes, { readers: { ssrt: readSsrt } })

		assert.ok(isIsoBoxType('ssrt', box))
		assert.strictEqual(box.isShortRef, 1)
		assert.deepStrictEqual(box.entries, [
			{ discardable: 1, cspLengthMinus1: 1, subsamplePriority: 7, codecSpecificParameters: 0x1234 },
		])
		// #endregion example
	})

	it('should read each optional field as present and as absent with a 7-bit entry count', function () {
		const [box] = readIsoBoxes(SHORT_TABLE, { readers: { ssrt: readSsrt } })

		assert.deepStrictEqual(box, {
			type: 'ssrt',
			version: 0,
			flags: 0,
			isShortRef: 1,
			entries: [
				{
					discardable: 1,
					cspLengthMinus1: 0,
					subsamplePriority: undefined,
					codecSpecificParameters: undefined,
				},
				{
					discardable: 0,
					cspLengthMinus1: 3,
					subsamplePriority: 9,
					codecSpecificParameters: 0x8000000a,
				},
				{
					discardable: 1,
					cspLengthMinus1: 2,
					subsamplePriority: 255,
					codecSpecificParameters: undefined,
				},
			],
		})
	})

	it('should read a 15-bit entry count', function () {
		const [box] = readIsoBoxes(LONG_TABLE, { readers: { ssrt: readSsrt } })

		assert.deepStrictEqual(box, {
			type: 'ssrt',
			version: 0,
			flags: 0,
			isShortRef: 0,
			entries: [
				{
					discardable: 0,
					cspLengthMinus1: 1,
					subsamplePriority: undefined,
					codecSpecificParameters: 0x1234,
				},
				EMPTY_ENTRY,
			],
		})
	})

	for (const [count, isShortRef] of [
		[127, 1],
		[300, 0],
		[32767, 0],
	] as const) {
		it(`should read ${count} entries with an is_short_ref of ${isShortRef}`, function () {
			const [box] = readIsoBoxes(emptyEntryTable(count, isShortRef), {
				readers: { ssrt: readSsrt },
			})

			assert.ok(isIsoBoxType('ssrt', box))
			assert.strictEqual(box.isShortRef, isShortRef)
			assert.strictEqual(box.entries.length, count)
			assert.deepStrictEqual(box.entries[count - 1], EMPTY_ENTRY)
		})
	}

	for (const [name, bytes, isShortRef] of [
		['a 7-bit entry count', boxBytes('ssrt', [0, 1], [5, 3], [0x80, 1]), 1],
		['a 15-bit entry count', boxBytes('ssrt', [0, 1], [5, 3], [0, 2]), 0],
	] as const) {
		it(`should read a box with no entry and ${name}`, function () {
			const [box] = readIsoBoxes(bytes, { readers: { ssrt: readSsrt } })

			assert.deepStrictEqual(box, { type: 'ssrt', version: 0, flags: 5, isShortRef, entries: [] })
		})
	}

	it('should read every key of an entry in one order', function () {
		const [box] = readIsoBoxes(SHORT_TABLE, { readers: { ssrt: readSsrt } })

		assert.ok(isIsoBoxType('ssrt', box))

		for (const entry of box.entries) {
			assert.deepStrictEqual(Object.keys(entry), [
				'discardable',
				'cspLengthMinus1',
				'subsamplePriority',
				'codecSpecificParameters',
			])
		}
	})

	for (const [length, value] of CODEC_PARAMETER_CASES) {
		it(`should read codecSpecificParameters of ${length} bytes`, function () {
			const [box] = readIsoBoxes(codecParameterTable(length, value), {
				readers: { ssrt: readSsrt },
			})

			assert.ok(isIsoBoxType('ssrt', box))
			assert.deepStrictEqual(box.entries, [
				{
					discardable: 0,
					cspLengthMinus1: length - 1,
					subsamplePriority: undefined,
					codecSpecificParameters: value,
				},
			])
		})
	}

	it('should read cspLengthMinus1 of an entry with no codec parameters', function () {
		const bytes = boxBytes(
			'ssrt',
			[0, 1],
			[0, 3],
			[0x84, 1],
			[0, 1],
			[0x08, 1],
			[0x10, 1],
			[0x18, 1],
		)
		const [box] = readIsoBoxes(bytes, { readers: { ssrt: readSsrt } })

		assert.ok(isIsoBoxType('ssrt', box))
		assert.deepStrictEqual(
			box.entries.map(entry => [entry.cspLengthMinus1, entry.codecSpecificParameters]),
			[
				[0, undefined],
				[1, undefined],
				[2, undefined],
				[3, undefined],
			],
		)
		assert.deepStrictEqual(writeWith(writeSsrt, box), bytes)
	})

	for (const [name, source] of [
		['a 7-bit entry count', SHORT_TABLE],
		['a 15-bit entry count', LONG_TABLE],
	] as const) {
		it(`should write the source bytes after a read of a box with ${name}`, function () {
			const [box] = readIsoBoxes(source, createDefaultReaderConfig())

			assert.ok(isIsoBoxType('ssrt', box))
			assert.deepStrictEqual(writeWith(writeSsrt, box), source)
		})
	}

	it('should not return the reserved bits of an entry', function () {
		// The 3 reserved bits of the entry are 1.
		const bytes = boxBytes('ssrt', [0, 1], [0, 3], [0x81, 1], [0x87, 1])
		const [box] = readIsoBoxes(bytes, { readers: { ssrt: readSsrt } })

		assert.ok(isIsoBoxType('ssrt', box))
		assert.deepStrictEqual(box.entries, [{ ...EMPTY_ENTRY, discardable: 1 }])
		assert.deepStrictEqual(
			writeWith(writeSsrt, box),
			boxBytes('ssrt', [0, 1], [0, 3], [0x81, 1], [0x80, 1]),
		)
	})

	it('should read the flags of the box', function () {
		const [box] = readIsoBoxes(boxBytes('ssrt', [0, 1], [0xabcdef, 3], [0x80, 1]), {
			readers: { ssrt: readSsrt },
		})

		assert.ok(isIsoBoxType('ssrt', box))
		assert.strictEqual(box.flags, 0xabcdef)
	})

	it('should read the box with the default reader configuration', function () {
		const [box] = readIsoBoxes(SHORT_TABLE, createDefaultReaderConfig())

		assert.deepStrictEqual(box, readIsoBoxes(SHORT_TABLE, { readers: { ssrt: readSsrt } })[0])
		assert.ok(isIsoBoxType('ssrt', box))
	})

	it('should read the box as a raw box with no reader', function () {
		const [box] = readIsoBoxes(SHORT_TABLE)

		assert.deepStrictEqual(box, { type: 'ssrt', bytes: SHORT_TABLE, headerSize: 8 })
	})

	for (const [name, source] of [
		['inside the codec parameters', SHORT_TABLE.slice(0, 17)],
		['before the priority', SHORT_TABLE.slice(0, SHORT_TABLE.length - 1)],
		['before an entry', emptyEntryTable(3, 1).slice(0, 15)],
		['inside the 15-bit entry count', LONG_TABLE.slice(0, 13)],
		['before the entry count', LONG_TABLE.slice(0, 12)],
	] as const) {
		it(`should throw a RangeError for a box that ends ${name}`, function () {
			const bytes = source.slice()

			new DataView(bytes.buffer).setUint32(0, bytes.length)

			assert.throws(
				() => readIsoBoxes(bytes, { readers: { ssrt: readSsrt } }),
				/^RangeError: Cannot read \d+ bytes at position/,
			)
		})
	}

	it('should return undefined from a direct call for a box of version 1', function () {
		const bytes = SHORT_TABLE.slice()

		bytes[8] = 1

		const cursor = seekIsoBox(bytes, ['ssrt'])

		assert.ok(cursor)
		assert.strictEqual(readSsrt(cursor), undefined)
		assert.deepStrictEqual(readIsoBoxes(bytes, createDefaultReaderConfig()), [
			{ type: 'ssrt', bytes, headerSize: 8 },
		])
	})

	it('should have the type SubSampleReferenceTableBox', function () {
		type Box = SubSampleReferenceTableBox

		expectType<Equal<ReturnType<typeof readSsrt>, Box | undefined>>(true)
		expectType<Equal<IsoBoxMap['ssrt'], Box>>(true)
		expectType<Equal<IsoBoxMap<bigint>['ssrt'], Box>>(true)
		expectType<Equal<Box['type'], 'ssrt'>>(true)
		expectType<Equal<Box['version'], number>>(true)
		expectType<Equal<Box['flags'], number>>(true)
		expectType<Equal<Box['isShortRef'], number>>(true)
		expectType<Equal<Box['entries'], SubSampleReferenceTableEntry[]>>(true)

		const box: Box = { type: 'ssrt', version: 0, flags: 0, isShortRef: 1, entries: [] }

		assert.deepStrictEqual(Object.keys(box), ['type', 'version', 'flags', 'isShortRef', 'entries'])
	})
})
