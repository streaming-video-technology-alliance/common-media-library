import {
	assert,
	createDefaultReaderConfig,
	describe,
	isIsoBoxType,
	it,
	readIsoBoxes,
	readSaiz,
	type IsoBoxMap,
	type SampleAuxiliaryInformationSizesBox,
} from '../util/box.ts'
import { expectType, type Equal } from '../util/expectType.ts'
import { boxBytes } from '../util/wideBoxes.ts'

const CENC = new Uint8Array([0x63, 0x65, 0x6e, 0x63])

// Each row: the version of the box, the number of bytes of a size, and the largest size.
const VERSIONS = [
	[0, 1, 0xff],
	[1, 2, 0xffff],
	[2, 4, 0xffffffff],
] as const

describe('readSaiz', function () {
	it('should read the size of each sample', function () {
		// #region example
		// A saiz box of version 0 with a default_sample_info_size of 0 and a sample_count of 3.
		const bytes = new Uint8Array([
			0, 0, 0, 20, 0x73, 0x61, 0x69, 0x7a, 0, 0, 0, 0, 0, 0, 0, 0, 3, 16, 22, 16,
		])
		const [box] = readIsoBoxes(bytes, { readers: { saiz: readSaiz } })

		assert.ok(isIsoBoxType('saiz', box))
		// The number of samples is `sampleCount`, or the length of `sampleInfoSize`.
		assert.strictEqual(box.sampleInfoSize ? box.sampleInfoSize.length : box.sampleCount, 3)
		assert.deepStrictEqual(box.sampleInfoSize, [16, 22, 16])
		// #endregion example
	})

	for (const [version, size, max] of VERSIONS) {
		it(`should read a list of sizes of a version ${version} box`, function () {
			const bytes = boxBytes(
				'saiz',
				[version, 1],
				[0, 3],
				[0, size],
				[2, 4],
				[max, size],
				[0, size],
			)
			const [box] = readIsoBoxes(bytes, { readers: { saiz: readSaiz } })

			assert.deepStrictEqual(box, {
				type: 'saiz',
				version,
				flags: 0,
				auxInfoType: undefined,
				auxInfoTypeParameter: undefined,
				defaultSampleInfoSize: 0,
				sampleCount: undefined,
				sampleInfoSize: [max, 0],
			})
		})

		it(`should read the type and one size for every sample of a version ${version} box`, function () {
			const bytes = boxBytes('saiz', [version, 1], [1, 3], CENC, [7, 4], [max, size], [9, 4])
			const [box] = readIsoBoxes(bytes, createDefaultReaderConfig())

			assert.deepStrictEqual(box, {
				type: 'saiz',
				version,
				flags: 1,
				auxInfoType: 'cenc',
				auxInfoTypeParameter: 7,
				defaultSampleInfoSize: max,
				sampleCount: 9,
				sampleInfoSize: undefined,
			})
		})
	}

	it('should have the saiz key in IsoBoxMap', function () {
		expectType<Equal<IsoBoxMap['saiz'], SampleAuxiliaryInformationSizesBox>>(true)
	})

	it('should throw a RangeError for a count above the data of the box', function () {
		const bytes = boxBytes('saiz', [0, 1], [0, 3], [0, 1], [0xffffffff, 4], [1, 1])

		assert.throws(() => readIsoBoxes(bytes, { readers: { saiz: readSaiz } }), RangeError)
	})
})
