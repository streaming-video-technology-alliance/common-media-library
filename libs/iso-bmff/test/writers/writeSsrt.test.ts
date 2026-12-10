import {
	assert,
	createDefaultWriterConfig,
	describe,
	isIsoBoxType,
	it,
	readIsoBoxes,
	readSsrt,
	writeIsoBoxes,
	writeSsrt,
	type SubSampleReferenceTableBox,
	type SubSampleReferenceTableEntry,
} from '../util/box.ts'
import {
	CODEC_PARAMETER_CASES,
	codecParameterTable,
	emptyEntryTable,
	LONG_TABLE,
	SHORT_TABLE,
} from '../util/ssrtBoxes.ts'
import { boxBytes } from '../util/wideBoxes.ts'
import { writeWith } from '../util/writeWith.ts'

const EMPTY_ENTRY: SubSampleReferenceTableEntry = { discardable: 0, cspLengthMinus1: 0 }

function table(
	entries: SubSampleReferenceTableEntry[],
	isShortRef: number = 1,
): SubSampleReferenceTableBox {
	return { type: 'ssrt', version: 0, flags: 0, isShortRef, entries }
}

describe('writeSsrt', function () {
	it('should write an entry with a priority and codec parameters', function () {
		// #region example
		const box: SubSampleReferenceTableBox = {
			type: 'ssrt',
			version: 0,
			flags: 0,
			isShortRef: 1,
			entries: [
				{
					discardable: 1,
					cspLengthMinus1: 1,
					subsamplePriority: 7,
					codecSpecificParameters: 0x1234,
				},
			],
		}
		const bytes = writeIsoBoxes([box], { writers: { ssrt: writeSsrt } })

		// is_short_ref is 1 and entry_count is 1. The entry has a priority and 2 bytes of codec parameters.
		assert.deepStrictEqual(
			bytes,
			boxBytes('ssrt', [0, 1], [0, 3], [0x81, 1], [0xe8, 1], [7, 1], [0x1234, 2]),
		)
		// #endregion example
	})

	it('should write each optional field as present and as absent with a 7-bit entry count', function () {
		const bytes = writeWith(
			writeSsrt,
			table([
				{ discardable: 1, cspLengthMinus1: 0 },
				{
					discardable: 0,
					cspLengthMinus1: 3,
					subsamplePriority: 9,
					codecSpecificParameters: 0x8000000a,
				},
				{ discardable: 1, cspLengthMinus1: 2, subsamplePriority: 255 },
			]),
		)

		assert.deepStrictEqual(bytes, SHORT_TABLE)
	})

	it('should write a 15-bit entry count', function () {
		const bytes = writeWith(
			writeSsrt,
			table(
				[{ discardable: 0, cspLengthMinus1: 1, codecSpecificParameters: 0x1234 }, EMPTY_ENTRY],
				0,
			),
		)

		assert.deepStrictEqual(bytes, LONG_TABLE)
	})

	it('should write the same bytes for an optional field with the value undefined', function () {
		const bytes = writeWith(
			writeSsrt,
			table([
				{
					discardable: 1,
					cspLengthMinus1: 0,
					subsamplePriority: undefined,
					codecSpecificParameters: undefined,
				},
			]),
		)

		assert.deepStrictEqual(bytes, boxBytes('ssrt', [0, 1], [0, 3], [0x81, 1], [0x80, 1]))
	})

	it('should write a priority of 0 and codec parameters of 0', function () {
		const bytes = writeWith(
			writeSsrt,
			table([
				{ discardable: 0, cspLengthMinus1: 0, subsamplePriority: 0, codecSpecificParameters: 0 },
			]),
		)

		assert.deepStrictEqual(
			bytes,
			boxBytes('ssrt', [0, 1], [0, 3], [0x81, 1], [0x60, 1], [0, 1], [0, 1]),
		)
	})

	for (const [length, value] of CODEC_PARAMETER_CASES) {
		it(`should write codecSpecificParameters in ${length} bytes for cspLengthMinus1 ${length - 1}`, function () {
			const bytes = writeWith(
				writeSsrt,
				table([{ discardable: 0, cspLengthMinus1: length - 1, codecSpecificParameters: value }]),
			)

			assert.deepStrictEqual(bytes, codecParameterTable(length, value))
		})
	}

	for (const [count, isShortRef] of [
		[0, 1],
		[127, 1],
		[0, 0],
		[300, 0],
		[32767, 0],
	] as const) {
		it(`should write ${count} entries with an isShortRef of ${isShortRef}`, function () {
			const entries = Array.from({ length: count }, () => EMPTY_ENTRY)

			assert.deepStrictEqual(
				writeWith(writeSsrt, table(entries, isShortRef)),
				emptyEntryTable(count, isShortRef),
			)
		})
	}

	it('should write the flags of the box object', function () {
		const bytes = writeWith(writeSsrt, { ...table([]), flags: 0xabcdef })

		assert.deepStrictEqual(bytes, boxBytes('ssrt', [0, 1], [0xabcdef, 3], [0x80, 1]))
	})

	it('should write the version of the box object with the layout of version 0', function () {
		const bytes = writeWith(writeSsrt, { ...table([EMPTY_ENTRY]), version: 1 })

		assert.deepStrictEqual(bytes, boxBytes('ssrt', [1, 1], [0, 3], [0x81, 1], [0, 1]))
	})

	it('should write the box with writeIsoBoxes and the default writer configuration', function () {
		const box = table([{ discardable: 1, cspLengthMinus1: 0, subsamplePriority: 3 }])

		assert.deepStrictEqual(
			writeIsoBoxes([box], createDefaultWriterConfig()),
			writeWith(writeSsrt, box),
		)
	})

	it('should read the written box as the same box object', function () {
		const box = table([
			{ discardable: 1, cspLengthMinus1: 2, subsamplePriority: 4, codecSpecificParameters: 5 },
		])
		const [read] = readIsoBoxes(writeWith(writeSsrt, box), { readers: { ssrt: readSsrt } })

		assert.ok(isIsoBoxType('ssrt', read))
		assert.deepStrictEqual(read, box)
	})

	for (const [name, box, message] of [
		[
			'version above 255',
			{ ...table([]), version: 256 },
			'writeUint8: value must be an integer from 0 to 255, received 256',
		],
		[
			'flags above 16777215',
			{ ...table([]), flags: 0x1000000 },
			'writeUint24: value must be an integer from 0 to 16777215, received 16777216',
		],
		['isShortRef above 1', table([], 2), 'isShortRef must be an integer from 0 to 1, received 2'],
		[
			'128 entries and an isShortRef of 1',
			table(
				Array.from({ length: 128 }, () => EMPTY_ENTRY),
				1,
			),
			'ssrt entries.length must be an integer from 0 to 127, received 128',
		],
		[
			'32768 entries and an isShortRef of 0',
			table(
				Array.from({ length: 32768 }, () => EMPTY_ENTRY),
				0,
			),
			'ssrt entries.length must be an integer from 0 to 32767, received 32768',
		],
		[
			'discardable above 1',
			table([{ discardable: 2, cspLengthMinus1: 0 }]),
			'discardable must be an integer from 0 to 1, received 2',
		],
		[
			'cspLengthMinus1 above 3',
			table([{ discardable: 0, cspLengthMinus1: 4 }]),
			'cspLengthMinus1 must be an integer from 0 to 3, received 4',
		],
		[
			'subsamplePriority above 255',
			table([{ discardable: 0, cspLengthMinus1: 0, subsamplePriority: 256 }]),
			'subsamplePriority must be an integer from 0 to 255, received 256',
		],
		[
			'a negative subsamplePriority',
			table([{ discardable: 0, cspLengthMinus1: 0, subsamplePriority: -1 }]),
			'subsamplePriority must be an integer from 0 to 255, received -1',
		],
		[
			'codecSpecificParameters above 1 byte',
			table([{ discardable: 0, cspLengthMinus1: 0, codecSpecificParameters: 256 }]),
			'codecSpecificParameters must be an integer from 0 to 255, received 256',
		],
		[
			'codecSpecificParameters above 2 bytes',
			table([{ discardable: 0, cspLengthMinus1: 1, codecSpecificParameters: 65536 }]),
			'codecSpecificParameters must be an integer from 0 to 65535, received 65536',
		],
		[
			'codecSpecificParameters above 3 bytes',
			table([{ discardable: 0, cspLengthMinus1: 2, codecSpecificParameters: 16777216 }]),
			'codecSpecificParameters must be an integer from 0 to 16777215, received 16777216',
		],
		[
			'codecSpecificParameters above 4 bytes',
			table([{ discardable: 0, cspLengthMinus1: 3, codecSpecificParameters: 4294967296 }]),
			'codecSpecificParameters must be an integer from 0 to 4294967295, received 4294967296',
		],
		[
			'a negative codecSpecificParameters',
			table([{ discardable: 0, cspLengthMinus1: 3, codecSpecificParameters: -1 }]),
			'codecSpecificParameters must be an integer from 0 to 4294967295, received -1',
		],
	] as const) {
		it(`should throw a RangeError for a box object with ${name}`, function () {
			assert.throws(() => writeWith(writeSsrt, box), { name: 'RangeError', message })
		})
	}

	it('should throw a RangeError for an entry with no discardable and no cspLengthMinus1', function () {
		assert.throws(
			// @ts-expect-error An entry needs `discardable` and `cspLengthMinus1`.
			() => writeWith(writeSsrt, table([{}])),
			{
				name: 'RangeError',
				message: 'cspLengthMinus1 must be an integer from 0 to 3, received undefined',
			},
		)
	})

	it('should throw a RangeError for an entry with no discardable', function () {
		assert.throws(
			// @ts-expect-error An entry needs `discardable`.
			() => writeWith(writeSsrt, table([{ cspLengthMinus1: 0 }])),
			{
				name: 'RangeError',
				message: 'discardable must be an integer from 0 to 1, received undefined',
			},
		)
	})

	it('should throw a RangeError for a box object with no isShortRef', function () {
		assert.throws(
			// @ts-expect-error The box type needs `isShortRef`.
			() => writeWith(writeSsrt, { type: 'ssrt', version: 0, flags: 0, entries: [] }),
			{
				name: 'RangeError',
				message: 'isShortRef must be an integer from 0 to 1, received undefined',
			},
		)
	})
})
