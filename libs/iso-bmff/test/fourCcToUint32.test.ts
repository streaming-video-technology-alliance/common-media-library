import { fourCcToUint32 } from '../src/utils/fourCcToUint32.ts'
import { assert, describe, it } from './util/box.ts'

describe('fourCcToUint32', function () {
	it('should convert a four-character code to an integer', function () {
		// #region example
		const code = fourCcToUint32('ftyp')

		assert.strictEqual(code, 0x66747970)
		// #endregion example
	})

	it('should put each character in its own byte', function () {
		assert.strictEqual(fourCcToUint32('mp4a'), 0x6d703461)
		assert.strictEqual(fourCcToUint32('fLaC'), 0x664c6143)
		assert.strictEqual(fourCcToUint32('url '), 0x75726c20)
	})

	it('should return an unsigned integer for a first byte above 0x7f', function () {
		assert.strictEqual(fourCcToUint32('©too'), 0xa9746f6f)
	})
})
