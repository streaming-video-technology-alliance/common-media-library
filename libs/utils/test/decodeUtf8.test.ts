import { decodeText, decodeUtf8, UTF_8 } from '@svta/cml-utils'
import { equal, throws } from 'node:assert'
import { describe, it } from 'vite-plus/test'
import { bomBytes, decodeUtf8Cases } from './decodeUtf8Cases.ts'

describe('decodeUtf8', () => {
	it('decodes UTF-8 bytes to a string', () => {
		// #region example
		const bytes = new Uint8Array([0x68, 0x69, 0x20, 0xf0, 0x9f, 0x98, 0x80])

		equal(decodeUtf8(bytes), 'hi 😀')
		// #endregion example
	})

	for (const { name, bytes, expected } of decodeUtf8Cases) {
		it(`decodes ${name} like TextDecoder`, () => {
			const data = new Uint8Array(bytes)
			equal(new TextDecoder().decode(data), expected)
			equal(decodeUtf8(data), expected)
			equal(decodeUtf8(new DataView(data.buffer)), expected)
		})
	}

	it('removes a leading byte order mark like decodeText', () => {
		const data = new Uint8Array(bomBytes)
		equal(decodeUtf8(data), 'hi')
		equal(decodeUtf8(data), decodeText(data, { encoding: UTF_8 }))
	})

	it('keeps a leading byte order mark when ignoreBom is true', () => {
		const data = new Uint8Array(bomBytes)
		equal(decodeUtf8(data, { ignoreBom: true }), '\ufeffhi')
		equal(
			decodeUtf8(data, { ignoreBom: true }),
			new TextDecoder('utf-8', { ignoreBOM: true }).decode(data),
		)
	})

	it('throws on invalid UTF-8 when fatal is true', () => {
		const data = new Uint8Array([0x61, 0xff, 0x62])
		throws(() => decodeUtf8(data, { fatal: true }), TypeError)
		throws(() => new TextDecoder('utf-8', { fatal: true }).decode(data), TypeError)
	})

	it('applies fatal and ignoreBom together', () => {
		const data = new Uint8Array(bomBytes)
		equal(decodeUtf8(data, { fatal: true, ignoreBom: true }), '\ufeffhi')
		throws(() => decodeUtf8(new Uint8Array([0xff]), { fatal: true, ignoreBom: true }), TypeError)
	})

	it('decodes valid UTF-8 when fatal is true', () => {
		const data = new Uint8Array([0x68, 0x69])
		equal(decodeUtf8(data, { fatal: true }), 'hi')
	})

	it('gives the same result when calls alternate between options', () => {
		const text = new Uint8Array([0x68, 0x69])
		const bom = new Uint8Array(bomBytes)
		const invalid = new Uint8Array([0xff])

		for (let i = 0; i < 3; i++) {
			equal(decodeUtf8(text), 'hi')
			equal(decodeUtf8(bom, { ignoreBom: true }), '\ufeffhi')
			equal(decodeUtf8(text, { fatal: true }), 'hi')
			throws(() => decodeUtf8(invalid, { fatal: true }), TypeError)
			equal(decodeUtf8(invalid), '\ufffd')
		}
	})

	it('does not carry an incomplete byte sequence into the next call', () => {
		const incomplete = new Uint8Array([0x68, 0x69, 0xe2, 0x82])
		const rest = new Uint8Array([0xac, 0x68, 0x69])

		equal(decodeUtf8(incomplete), 'hi\ufffd')
		equal(decodeUtf8(rest), '\ufffdhi')
	})

	it('reads only the bytes of a DataView with a byte offset', () => {
		const data = new Uint8Array([0x78, 0x68, 0x65, 0x6c, 0x6c, 0x6f, 0x78])
		equal(decodeUtf8(new DataView(data.buffer, 1, 5)), 'hello')
	})

	it('reads only the bytes of a Uint8Array with a byte offset', () => {
		const data = new Uint8Array([0x78, 0x68, 0x65, 0x6c, 0x6c, 0x6f, 0x78])
		equal(decodeUtf8(data.subarray(1, 6)), 'hello')
	})
})
