import {
	assert,
	createDefaultReaderConfig,
	describe,
	isIsoBoxType,
	it,
	readIsoBoxes,
	readPasp,
} from '../util/box.ts'
import { boxBytes } from '../util/wideBoxes.ts'

describe('readPasp', function () {
	it('should read the two values', function () {
		// #region example
		// A pasp box with the values 4 and 3.
		const bytes = new Uint8Array([0, 0, 0, 16, 0x70, 0x61, 0x73, 0x70, 0, 0, 0, 4, 0, 0, 0, 3])
		const [box] = readIsoBoxes(bytes, { readers: { pasp: readPasp } })

		assert.ok(isIsoBoxType('pasp', box))
		// Each pixel is wider than it is high: 4:3.
		assert.strictEqual(box.hSpacing, 4)
		assert.strictEqual(box.vSpacing, 3)
		// #endregion example
	})

	it('should read a value of 0 and the largest value', function () {
		const bytes = boxBytes('pasp', [0, 4], [0xffffffff, 4])

		assert.deepStrictEqual(readIsoBoxes(bytes, createDefaultReaderConfig()), [
			{ type: 'pasp', hSpacing: 0, vSpacing: 0xffffffff },
		])
	})

	it('should throw a RangeError for a box that ends inside a field', function () {
		assert.throws(
			() => readIsoBoxes(boxBytes('pasp', [1, 4], [1, 2]), { readers: { pasp: readPasp } }),
			RangeError,
		)
	})
})
