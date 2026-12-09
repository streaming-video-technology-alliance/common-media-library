import { writeWith } from '../util/writeWith.ts'
import {
	assert,
	createDefaultWriterConfig,
	createIsoBoxWriteCursor,
	describe,
	it,
	writeIsoBoxes,
	writeSubs,
	type SubSampleInformationBox,
	type SubSampleInformationSubsampleV2,
} from '../util/box.ts'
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

	const NO_LAYOUT = { name: 'RangeError', message: 'writeSubs: no layout for version 2' }

	function version2(subsamples: SubSampleInformationSubsampleV2[]): SubSampleInformationBox {
		return {
			type: 'subs',
			version: 2,
			flags: 0,
			isSize16Bits: 1,
			isShortRef: 1,
			entries: subsamples.length ? [{ sampleDelta: 1, subsamples }] : [],
		}
	}

	for (const [name, subsamples] of [
		['a sub-sample with referenceIdx', [{ subsampleSize: 6, referenceIdx: 1 }]],
		[
			'a sub-sample with discardable and cspLengthMinus1',
			[{ subsampleSize: 6, discardable: 1, cspLengthMinus1: 0 }],
		],
		[
			'a sub-sample with every optional field',
			[
				{
					subsampleSize: 6,
					discardable: 1,
					cspLengthMinus1: 3,
					subsamplePriority: 2,
					codecSpecificParameters: 3,
				},
			],
		],
		['no sub-sample', []],
	] satisfies [string, SubSampleInformationSubsampleV2[]][]) {
		it(`should throw a RangeError for a version 2 box object with ${name}`, function () {
			assert.throws(() => writeWith(writeSubs, version2(subsamples)), NO_LAYOUT)
		})
	}

	it('should write no byte before the RangeError for a version 2 box object', function () {
		const cursor = createIsoBoxWriteCursor()

		assert.throws(() => writeSubs(cursor, version2([])), NO_LAYOUT)
		assert.strictEqual(cursor.pos, 0)
	})

	it('should throw the RangeError for a version 2 box object in writeIsoBoxes', function () {
		assert.throws(() => writeIsoBoxes([version2([])], createDefaultWriterConfig()), NO_LAYOUT)
	})
})
