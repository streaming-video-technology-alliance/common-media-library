import * as utils from '@svta/cml-utils'
import { decodeText, UTF_8 } from '@svta/cml-utils'
import { equal, throws } from 'node:assert'
import { describe, it } from 'vite-plus/test'
import { decodeTextTests } from './decodeTextTests.ts'
import { strToCodes } from './strToCodes.ts'

describe('decodeText', () => {
	it('converts UTF-8 ArrayBuffer to string', () => {
		// #region example
		const str = 'hello world'
		const utf8 = new Uint8Array(strToCodes(str))
		equal(decodeText(utf8.buffer, { encoding: UTF_8 }), str)
		// #endregion example
	})

	it('throws a RangeError for an encoding that TextDecoder does not support', () => {
		const data = new Uint8Array([0x68, 0x69])
		throws(() => decodeText(data, { encoding: 'constructor' as never }), RangeError)
	})

	decodeTextTests(() => utils)
})
