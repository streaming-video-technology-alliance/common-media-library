import {
	assert,
	createDefaultReaderConfig,
	createDefaultWriterConfig,
	describe,
	it,
	readIsoBoxes,
	writeIsoBox,
	writeIsoBoxes,
	writePasp,
} from '../util/box.ts'
import { boxBytes } from '../util/wideBoxes.ts'
import { writeWith } from '../util/writeWith.ts'

describe('writePasp', function () {
	it('should write the two values', function () {
		// #region example
		const bytes = writeIsoBox(
			{ type: 'pasp', hSpacing: 4, vSpacing: 3 },
			{ writers: { pasp: writePasp } },
		)

		assert.deepStrictEqual(
			bytes,
			new Uint8Array([0, 0, 0, 16, 0x70, 0x61, 0x73, 0x70, 0, 0, 0, 4, 0, 0, 0, 3]),
		)
		// #endregion example
	})

	it('should write the source bytes from a read with the default configurations', function () {
		const bytes = boxBytes('pasp', [1, 4], [0xffffffff, 4])

		assert.deepStrictEqual(
			writeIsoBoxes(readIsoBoxes(bytes, createDefaultReaderConfig()), createDefaultWriterConfig()),
			bytes,
		)
	})

	for (const value of [0, -1, 1.5, 2 ** 32]) {
		it(`should throw a RangeError for the value ${value}`, function () {
			assert.throws(
				() => writeWith(writePasp, { type: 'pasp', hSpacing: value, vSpacing: 1 }),
				new RangeError(`hSpacing must be an integer from 1 to 4294967295, received ${value}`),
			)
			assert.throws(
				() => writeWith(writePasp, { type: 'pasp', hSpacing: 1, vSpacing: value }),
				new RangeError(`vSpacing must be an integer from 1 to 4294967295, received ${value}`),
			)
		})
	}
})
