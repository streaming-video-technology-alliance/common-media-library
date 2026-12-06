import { equal, throws } from 'node:assert'
import { afterAll, beforeAll, describe, it } from 'vite-plus/test'
import { bomBytes, decodeUtf8Cases } from './decodeUtf8Cases.ts'

// This file must not import @svta/cml-utils statically: the module has to be
// evaluated for the first time after TextDecoder has been removed to simulate a
// runtime without TextDecoder.

const NativeTextDecoder = globalThis.TextDecoder

describe('decodeUtf8 in a runtime without TextDecoder', () => {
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

	for (const { name, bytes, expected } of decodeUtf8Cases) {
		it(`decodes ${name} like TextDecoder`, () => {
			const data = new Uint8Array(bytes)
			equal(new NativeTextDecoder().decode(data), expected)
			equal(utils.decodeUtf8(data), expected)
			equal(utils.decodeUtf8(new DataView(data.buffer)), expected)
		})
	}

	it('decodes every 1-byte and 2-byte input like TextDecoder', () => {
		const native = new NativeTextDecoder()
		const data = new Uint8Array(2)

		for (let first = 0; first < 256; first++) {
			data[0] = first
			equal(utils.decodeUtf8(data.subarray(0, 1)), native.decode(data.subarray(0, 1)))

			for (let second = 0; second < 256; second++) {
				data[1] = second
				equal(utils.decodeUtf8(data), native.decode(data))
			}
		}
	})

	it('removes a leading byte order mark', () => {
		const data = new Uint8Array(bomBytes)
		equal(utils.decodeUtf8(data), 'hi')
		equal(utils.decodeUtf8(data), new NativeTextDecoder().decode(data))
	})

	it('keeps a leading byte order mark when ignoreBOM is true', () => {
		const data = new Uint8Array(bomBytes)
		equal(utils.decodeUtf8(data, { ignoreBOM: true }), '\ufeffhi')
		equal(
			utils.decodeUtf8(data, { ignoreBOM: true }),
			new NativeTextDecoder('utf-8', { ignoreBOM: true }).decode(data),
		)
	})

	it('removes a byte order mark from a subarray and from a DataView with a byte offset', () => {
		const data = new Uint8Array([0x78, ...bomBytes, 0x78])
		equal(utils.decodeUtf8(data.subarray(1, 6)), 'hi')
		equal(utils.decodeUtf8(new DataView(data.buffer, 1, 5)), 'hi')
	})

	it('decodeText removes a byte order mark when the encoding is UTF-8', () => {
		const data = new Uint8Array(bomBytes)
		equal(utils.decodeText(data, { encoding: utils.UTF_8 }), 'hi')
		equal(utils.decodeText(data, { encoding: utils.UTF_8 }), utils.decodeUtf8(data))
	})

	for (const { name, bytes, expected } of decodeUtf8Cases) {
		it(`decodes ${name} like TextDecoder when fatal is true`, () => {
			const data = new Uint8Array(bytes)
			const native = new NativeTextDecoder('utf-8', { fatal: true })

			if (expected.includes('\ufffd')) {
				throws(() => native.decode(data), TypeError)
				throws(() => utils.decodeUtf8(data, { fatal: true }), TypeError)
			} else {
				equal(native.decode(data), expected)
				equal(utils.decodeUtf8(data, { fatal: true }), expected)
			}
		})
	}

	it('applies fatal and ignoreBOM together', () => {
		const data = new Uint8Array(bomBytes)
		equal(utils.decodeUtf8(data, { fatal: true }), 'hi')
		equal(utils.decodeUtf8(data, { fatal: true, ignoreBOM: true }), '\ufeffhi')
	})

	it('reads only the bytes of a DataView with a byte offset', () => {
		const data = new Uint8Array([0x78, 0x68, 0x65, 0x6c, 0x6c, 0x6f, 0x78])
		equal(utils.decodeUtf8(new DataView(data.buffer, 1, 5)), 'hello')
	})

	it('decodeText removes a detected byte order mark', () => {
		equal(utils.decodeText(new Uint8Array(bomBytes)), 'hi')
	})
})
