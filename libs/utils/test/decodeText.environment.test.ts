import { equal } from 'node:assert'
import { afterAll, beforeAll, describe, it } from 'vite-plus/test'
import { decodeTextTests } from './decodeTextTests.ts'

// This file must not import @svta/cml-utils statically: the module has to be
// evaluated for the first time after TextDecoder has been removed to simulate a
// runtime without TextDecoder.

const NativeTextDecoder = globalThis.TextDecoder

describe('decodeText in a runtime without TextDecoder', () => {
	let utils: typeof import('@svta/cml-utils')

	beforeAll(async () => {
		// @ts-expect-error - simulate a runtime without TextDecoder
		delete globalThis.TextDecoder
		utils = await import('@svta/cml-utils')
	})

	afterAll(() => {
		globalThis.TextDecoder = NativeTextDecoder
	})

	it('has no TextDecoder', () => {
		equal(typeof TextDecoder, 'undefined')
	})

	decodeTextTests(() => utils)
})
