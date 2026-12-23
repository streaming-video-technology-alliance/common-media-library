import {
	assert,
	createDefaultReaderConfig,
	createDefaultWriterConfig,
	describe,
	it,
	readIsoBoxes,
	writeIsoBox,
	writeIsoBoxes,
	writeSaiz,
	type SampleAuxiliaryInformationSizesBox,
} from '../util/box.ts'
import { boxBytes } from '../util/wideBoxes.ts'
import { writeWith } from '../util/writeWith.ts'

const CENC = new Uint8Array([0x63, 0x65, 0x6e, 0x63])
const BOX = { type: 'saiz' as const, version: 0, flags: 0, defaultSampleInfoSize: 0 }

// Each row: the version of the box, the number of bytes of a size, and the largest size.
const VERSIONS = [
	[0, 1, 0xff],
	[1, 2, 0xffff],
	[2, 4, 0xffffffff],
] as const

describe('writeSaiz', function () {
	it('should write the size of each sample', function () {
		// #region example
		const bytes = writeIsoBox(
			{
				type: 'saiz',
				version: 0,
				flags: 0,
				defaultSampleInfoSize: 0,
				sampleInfoSize: [16, 22, 16],
			},
			{ writers: { saiz: writeSaiz } },
		)

		assert.deepStrictEqual(
			bytes,
			new Uint8Array([0, 0, 0, 20, 0x73, 0x61, 0x69, 0x7a, 0, 0, 0, 0, 0, 0, 0, 0, 3, 16, 22, 16]),
		)
		// #endregion example
	})

	for (const [version, size, max] of VERSIONS) {
		it(`should write the source bytes of a version ${version} box from a read`, function () {
			for (const bytes of [
				boxBytes('saiz', [version, 1], [0, 3], [0, size], [2, 4], [max, size], [0, size]),
				boxBytes('saiz', [version, 1], [1, 3], CENC, [7, 4], [max, size], [9, 4]),
				boxBytes('saiz', [version, 1], [0, 3], [0, size], [0, 4]),
				// A flag other than 0x000001 adds no fields.
				boxBytes('saiz', [version, 1], [2, 3], [0, size], [1, 4], [max, size]),
			]) {
				assert.deepStrictEqual(
					writeIsoBoxes(
						readIsoBoxes(bytes, createDefaultReaderConfig()),
						createDefaultWriterConfig(),
					),
					bytes,
				)
			}
		})

		it(`should throw a RangeError for a size above ${max} in a version ${version} box`, function () {
			const box = { ...BOX, version }

			assert.throws(() => writeWith(writeSaiz, { ...box, sampleInfoSize: [max + 1] }), RangeError)
			assert.throws(
				() => writeWith(writeSaiz, { ...box, defaultSampleInfoSize: max + 1, sampleCount: 1 }),
				RangeError,
			)
		})
	}

	it('should not write the type of a box with no flag 0x000001', function () {
		const box: SampleAuxiliaryInformationSizesBox = { ...BOX, sampleInfoSize: [8] }

		assert.deepStrictEqual(
			writeWith(writeSaiz, { ...box, auxInfoType: 'cenc', auxInfoTypeParameter: 7 }),
			writeWith(writeSaiz, box),
		)
	})

	it('should throw a RangeError for a box with flag 0x000001 and a missing field', function () {
		const box: SampleAuxiliaryInformationSizesBox = { ...BOX, flags: 1, sampleInfoSize: [8] }

		assert.throws(() => writeWith(writeSaiz, box), RangeError)
		assert.throws(() => writeWith(writeSaiz, { ...box, auxInfoType: 'cenc' }), RangeError)
		assert.throws(() => writeWith(writeSaiz, { ...box, auxInfoTypeParameter: 0 }), RangeError)
	})

	it('should throw a RangeError for a box with no list and no count', function () {
		assert.throws(
			// @ts-expect-error A box with a `defaultSampleInfoSize` of 0 needs `sampleInfoSize`.
			() => writeWith(writeSaiz, BOX),
			new RangeError('sampleInfoSize must be an array, received undefined'),
		)
		assert.throws(
			// @ts-expect-error A box with no `sampleInfoSize` needs `sampleCount`.
			() => writeWith(writeSaiz, { ...BOX, defaultSampleInfoSize: 8 }),
			RangeError,
		)
	})
})
