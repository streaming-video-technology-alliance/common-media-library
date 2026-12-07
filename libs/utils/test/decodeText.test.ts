import * as utils from '@svta/cml-utils'
import { decodeText, UTF_8 } from '@svta/cml-utils'
import { equal } from 'node:assert'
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

	decodeTextTests(() => utils)
})
