import { writeWith } from '../util/writeWith.ts'
import {
	assert,
	createDefaultWriterConfig,
	describe,
	it,
	writeIsoBoxes,
	writeSubs,
	type SubSampleInformationBox,
	type SubSampleInformationSubsampleV2,
} from '../util/box.ts'
import {
	CODEC_PARAMETER_CASES,
	codecParameterBox,
	VERSION_2_ENTRIES,
	VERSION_2_LONG,
	VERSION_2_SHORT,
} from '../util/subsBoxes.ts'
import { boxBytes } from '../util/wideBoxes.ts'

describe('writeSubs', function () {
	it('should write the length of each list as its count', function () {
		const bytes = writeWith(writeSubs, {
			type: 'subs',
			version: 0,
			flags: 0,
			entries: [
				{
					sampleDelta: 1,
					subsamples: [
						{ subsampleSize: 6, subsamplePriority: 0, discardable: 0, codecSpecificParameters: 0 },
					],
				},
			],
		})

		assert.deepStrictEqual(
			bytes,
			boxBytes('subs', [0, 1], [0, 3], [1, 4], [1, 4], [1, 2], [6, 2], [0, 1], [0, 1], [0, 4]),
		)
	})

	it('should write a distinct value in each field of a version 1 box', function () {
		const bytes = writeWith(writeSubs, {
			type: 'subs',
			version: 1,
			flags: 0,
			entries: [
				{
					sampleDelta: 2,
					subsamples: [
						{
							subsampleSize: 70000,
							subsamplePriority: 3,
							discardable: 4,
							codecSpecificParameters: 5,
						},
					],
				},
			],
		})

		assert.deepStrictEqual(
			bytes,
			boxBytes('subs', [1, 1], [0, 3], [1, 4], [2, 4], [1, 2], [70000, 4], [3, 1], [4, 1], [5, 4]),
		)
	})

	function writeSubsamples(count: number): Uint8Array<ArrayBuffer> {
		const subsample = {
			subsampleSize: 1,
			subsamplePriority: 0,
			discardable: 0,
			codecSpecificParameters: 0,
		}

		return writeWith(writeSubs, {
			type: 'subs',
			version: 0,
			flags: 0,
			entries: [{ sampleDelta: 1, subsamples: Array.from({ length: count }, () => subsample) }],
		})
	}

	it('should write 65535 subsamples in one entry', function () {
		const bytes = writeSubsamples(65535)

		// A version 0 box with one entry has 22 bytes before the subsamples and 8 bytes for each subsample.
		assert.strictEqual(bytes.length, 22 + 65535 * 8)
		assert.strictEqual(new DataView(bytes.buffer).getUint16(20), 65535)
	})

	it('should throw a RangeError for more than 65535 subsamples in one entry', function () {
		assert.throws(() => writeSubsamples(65536), {
			name: 'RangeError',
			message: 'subs subsamples.length must be an integer from 0 to 65535, received 65536',
		})
	})

	function version2(
		subsamples: SubSampleInformationSubsampleV2[],
		isSize16Bits = 1,
		isShortRef = 1,
	): SubSampleInformationBox {
		return {
			type: 'subs',
			version: 2,
			flags: 0,
			isSize16Bits,
			isShortRef,
			entries: [{ sampleDelta: 1, subsamples }],
		}
	}

	function references(count: number): SubSampleInformationSubsampleV2[] {
		return Array.from({ length: count }, () => ({ subsampleSize: 1, referenceIdx: 0 }))
	}

	it('should write each form of a sub-sample of a version 2 box', function () {
		const bytes = writeWith(
			writeSubs,
			version2([
				{ subsampleSize: 6, referenceIdx: 5 },
				{ subsampleSize: 7, discardable: 1, cspLengthMinus1: 0 },
				{
					subsampleSize: 8,
					discardable: 0,
					cspLengthMinus1: 3,
					subsamplePriority: 9,
					codecSpecificParameters: 0x8000000a,
				},
			]),
		)

		assert.deepStrictEqual(bytes, VERSION_2_SHORT)
	})

	it('should write 32-bit sizes and a 15-bit reference index in a version 2 box', function () {
		const bytes = writeWith(
			writeSubs,
			version2(
				[
					{ subsampleSize: 70000, referenceIdx: 300 },
					{
						subsampleSize: 70001,
						discardable: 0,
						cspLengthMinus1: 1,
						codecSpecificParameters: 0x1234,
					},
					{ subsampleSize: 70002, discardable: 1, cspLengthMinus1: 2, subsamplePriority: 255 },
				],
				0,
				0,
			),
		)

		assert.deepStrictEqual(bytes, VERSION_2_LONG)
	})

	it('should write 32-bit sizes and a 7-bit reference index in a version 2 box', function () {
		const bytes = writeWith(writeSubs, version2([{ subsampleSize: 70000, referenceIdx: 0 }], 0, 1))

		assert.deepStrictEqual(
			bytes,
			boxBytes('subs', [2, 1], [0, 3], [1, 4], [0x40, 1], [1, 4], [1, 2], [70000, 4], [0x80, 1]),
		)
	})

	it('should write each entry of a version 2 box, and the value 0 of a field', function () {
		const bytes = writeWith(writeSubs, {
			type: 'subs',
			version: 2,
			flags: 0,
			isSize16Bits: 1,
			isShortRef: 0,
			entries: [
				{ sampleDelta: 0x80000002, subsamples: [{ subsampleSize: 6, referenceIdx: 0 }] },
				{
					sampleDelta: 3,
					subsamples: [
						{
							subsampleSize: 7,
							discardable: 1,
							cspLengthMinus1: 0,
							subsamplePriority: 0,
							codecSpecificParameters: 0,
						},
					],
				},
			],
		})

		assert.deepStrictEqual(bytes, VERSION_2_ENTRIES)
	})

	it('should write 65535 sub-samples in one entry of a version 2 box', function () {
		const bytes = writeWith(writeSubs, version2(references(65535)))

		// A version 2 box with one entry has 23 bytes before the sub-samples.
		// A reference with a 16-bit size and a 7-bit reference index has 3 bytes.
		assert.strictEqual(bytes.length, 23 + 65535 * 3)
		assert.strictEqual(new DataView(bytes.buffer).getUint16(21), 65535)
	})

	for (const [length, value] of CODEC_PARAMETER_CASES) {
		it(`should write codecSpecificParameters in ${length} bytes for cspLengthMinus1 ${length - 1}`, function () {
			const bytes = writeWith(
				writeSubs,
				version2([
					{
						subsampleSize: 6,
						discardable: 0,
						cspLengthMinus1: length - 1,
						codecSpecificParameters: value,
					},
				]),
			)

			assert.deepStrictEqual(bytes, codecParameterBox(length, value))
		})
	}

	it('should write a version 2 box with no entry', function () {
		const bytes = writeWith(writeSubs, {
			type: 'subs',
			version: 2,
			flags: 0,
			isSize16Bits: 0,
			isShortRef: 0,
			entries: [],
		})

		assert.deepStrictEqual(bytes, boxBytes('subs', [2, 1], [0, 3], [0, 4], [0, 1]))
	})

	it('should write a version 2 box with writeIsoBoxes and the default writer configuration', function () {
		const box = version2([{ subsampleSize: 6, referenceIdx: 5 }])

		assert.deepStrictEqual(
			writeIsoBoxes([box], createDefaultWriterConfig()),
			writeWith(writeSubs, box),
		)
	})

	for (const [name, box, message] of [
		[
			'isSize16Bits above 1',
			version2([], 2),
			'isSize16Bits must be an integer from 0 to 1, received 2',
		],
		[
			'isShortRef above 1',
			version2([], 1, 2),
			'isShortRef must be an integer from 0 to 1, received 2',
		],
		[
			'a 7-bit referenceIdx above 127',
			version2([{ subsampleSize: 6, referenceIdx: 128 }]),
			'referenceIdx must be an integer from 0 to 127, received 128',
		],
		[
			'a 15-bit referenceIdx above 32767',
			version2([{ subsampleSize: 6, referenceIdx: 32768 }], 1, 0),
			'referenceIdx must be an integer from 0 to 32767, received 32768',
		],
		[
			'discardable above 1',
			version2([{ subsampleSize: 6, discardable: 2, cspLengthMinus1: 0 }]),
			'discardable must be an integer from 0 to 1, received 2',
		],
		[
			'cspLengthMinus1 above 3',
			version2([{ subsampleSize: 6, discardable: 0, cspLengthMinus1: 4 }]),
			'cspLengthMinus1 must be an integer from 0 to 3, received 4',
		],
		[
			'subsamplePriority above 255',
			version2([{ subsampleSize: 6, discardable: 0, cspLengthMinus1: 0, subsamplePriority: 256 }]),
			'subsamplePriority must be an integer from 0 to 255, received 256',
		],
		[
			'codecSpecificParameters above the bytes of cspLengthMinus1',
			version2([
				{ subsampleSize: 6, discardable: 0, cspLengthMinus1: 1, codecSpecificParameters: 65536 },
			]),
			'codecSpecificParameters must be an integer from 0 to 65535, received 65536',
		],
		[
			'more than 65535 sub-samples in one entry',
			version2(references(65536)),
			'subs subsamples.length must be an integer from 0 to 65535, received 65536',
		],
	] as const) {
		it(`should throw a RangeError for a version 2 box object with ${name}`, function () {
			assert.throws(() => writeWith(writeSubs, box), { name: 'RangeError', message })
		})
	}

	for (const version of [0, 1] as const) {
		it(`should name subsamplePriority in the RangeError for a version ${version} box object`, function () {
			assert.throws(
				() =>
					writeWith(writeSubs, {
						type: 'subs',
						version,
						flags: 0,
						entries: [
							{
								sampleDelta: 1,
								subsamples: [
									{
										subsampleSize: 6,
										subsamplePriority: 256,
										discardable: 0,
										codecSpecificParameters: 0,
									},
								],
							},
						],
					}),
				{
					name: 'RangeError',
					message: 'subsamplePriority must be an integer from 0 to 255, received 256',
				},
			)
		})
	}

	it('should throw a RangeError for a 16-bit subsampleSize above 65535 in a version 2 box object', function () {
		assert.throws(
			() => writeWith(writeSubs, version2([{ subsampleSize: 65536, referenceIdx: 1 }])),
			(error: unknown) => error instanceof RangeError && error.message.endsWith('received 65536'),
		)
	})

	it('should throw a RangeError for a version 2 sub-sample with no referenceIdx and no discardable', function () {
		assert.throws(
			// @ts-expect-error A sub-sample of version 2 needs `referenceIdx`, or `discardable` and `cspLengthMinus1`.
			() => writeWith(writeSubs, version2([{ subsampleSize: 6 }])),
			{
				name: 'RangeError',
				message: 'cspLengthMinus1 must be an integer from 0 to 3, received undefined',
			},
		)
	})

	it('should write the layout of version 0 for a box object of version 3', function () {
		const bytes = writeWith(writeSubs, {
			type: 'subs',
			// @ts-expect-error The syntax of the box has no version 3.
			version: 3,
			flags: 0,
			entries: [
				{
					sampleDelta: 1,
					subsamples: [
						{ subsampleSize: 6, subsamplePriority: 2, discardable: 1, codecSpecificParameters: 3 },
					],
				},
			],
		})

		assert.deepStrictEqual(
			bytes,
			boxBytes('subs', [3, 1], [0, 3], [1, 4], [1, 4], [1, 2], [6, 2], [2, 1], [1, 1], [3, 4]),
		)
	})
})
