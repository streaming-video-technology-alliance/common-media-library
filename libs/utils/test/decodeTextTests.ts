import { equal } from 'node:assert'
import { it } from 'vite-plus/test'
import { bomBytes } from './decodeUtf8Cases.ts'
import { strToCodes } from './strToCodes.ts'

/**
 * Registers the decodeText tests. The caller provides the module, so a file
 * can import the module after it removes TextDecoder.
 */
export function decodeTextTests(utils: () => typeof import('@svta/cml-utils')): void {
	it('converts UTF-16 ArrayBuffer to string', () => {
		const str = 'hello world with UTF-16 characters: 😀🚀🌟'
		const utf16 = utils().stringToUint16(str)

		equal(utils().decodeText(utf16, { encoding: utils().UTF_16 }), str)
	})

	it('handles empty strings', () => {
		const emptyUtf8 = new Uint8Array(0)
		equal(utils().decodeText(emptyUtf8.buffer, { encoding: utils().UTF_8 }), '')

		const emptyUtf16 = new Uint16Array(0)
		equal(utils().decodeText(emptyUtf16.buffer, { encoding: utils().UTF_16 }), '')
	})

	it('handles special characters in UTF-8', () => {
		const str = 'Special chars: !@#$%^&*()_+{}|:"<>?'
		const utf8 = new TextEncoder().encode(str)
		equal(utils().decodeText(utf8.buffer, { encoding: utils().UTF_8 }), str)
	})

	it('auto detects UTF-8 encoding, no BOM', () => {
		const data = new Uint8Array([0x68, 0x65, 0x6c, 0x6c, 0x6f, 0x20, 0x77, 0x6f, 0x72, 0x6c, 0x64])
		const str = 'hello world'
		equal(utils().decodeText(data.buffer), str)
	})

	it('auto detects UTF-8 encoding, with BOM', () => {
		const data = new Uint8Array([
			0xef, 0xbb, 0xbf, 0x68, 0x65, 0x6c, 0x6c, 0x6f, 0x20, 0x77, 0x6f, 0x72, 0x6c, 0x64,
		])
		equal(utils().decodeText(data.buffer), 'hello world')
	})

	it('handles multi-byte UTF-8 characters', () => {
		const str = 'aZ!©₿😀🚀🌟'
		const utf8Bytes = new TextEncoder().encode(str)
		equal(utils().decodeText(utf8Bytes.buffer, { encoding: utils().UTF_8 }), str)
	})

	it('auto detects UTF-16 big endian encoding', () => {
		const data = new Uint8Array([
			0xfe, 0xff, 0x00, 0x68, 0x00, 0x65, 0x00, 0x6c, 0x00, 0x6c, 0x00, 0x6f, 0x00, 0x20, 0x00,
			0x77, 0x00, 0x6f, 0x00, 0x72, 0x00, 0x6c, 0x00, 0x64,
		])
		equal(utils().decodeText(data.buffer), 'hello world')
	})

	it('auto detects UTF-16 little endian encoding', () => {
		const data = new Uint8Array([
			0xff, 0xfe, 0x68, 0x00, 0x65, 0x00, 0x6c, 0x00, 0x6c, 0x00, 0x6f, 0x00, 0x20, 0x00, 0x77,
			0x00, 0x6f, 0x00, 0x72, 0x00, 0x6c, 0x00, 0x64, 0x00,
		])
		equal(utils().decodeText(data.buffer), 'hello world')
	})

	it('Handles UTF-8 DataView with byte offset and length', () => {
		const data = new Uint8Array([0x68, 0x65, 0x6c, 0x6c, 0x6f, 0x20, 0x77, 0x6f, 0x72, 0x6c, 0x64])
		const view = new DataView(data.buffer, 3, 5)
		equal(utils().decodeText(view), 'lo wo')
	})

	it('Handles UTF-16 DataView with byte offset and length', () => {
		const data = new Uint8Array([
			0xff, 0xfe, 0x68, 0x00, 0x65, 0x00, 0x6c, 0x00, 0x6c, 0x00, 0x6f, 0x00, 0x20, 0x00, 0x77,
			0x00, 0x6f, 0x00, 0x72, 0x00, 0x6c, 0x00, 0x64, 0x00,
		])
		const view = new DataView(data.buffer, 8, 10)
		equal(utils().decodeText(view, { encoding: utils().UTF_16 }), 'lo wo')
	})

	it('Handles Uint8Array with byte offset and length', () => {
		const data = new Uint8Array([0x68, 0x65, 0x6c, 0x6c, 0x6f, 0x20, 0x77, 0x6f, 0x72, 0x6c, 0x64])
		const view = data.subarray(3, 8)
		equal(utils().decodeText(view), 'lo wo')
	})

	it('removes a leading byte order mark when the encoding is UTF-8', () => {
		const data = new Uint8Array([0x78, ...bomBytes, 0x78])
		equal(utils().decodeText(data.subarray(1, 6), { encoding: utils().UTF_8 }), 'hi')
		equal(utils().decodeText(new DataView(data.buffer, 1, 5), { encoding: utils().UTF_8 }), 'hi')
	})

	it('removes only one leading byte order mark', () => {
		const data = new Uint8Array([0xef, 0xbb, 0xbf, ...bomBytes])
		equal(utils().decodeText(data, { encoding: utils().UTF_8 }), '\ufeffhi')
		equal(utils().decodeText(data), '\ufeffhi')
	})

	it('gives the same result when calls alternate between encodings', () => {
		const str = 'hello world'
		const utf8 = new Uint8Array(strToCodes(str))
		const utf16 = utils().stringToUint16(str)

		for (let i = 0; i < 3; i++) {
			equal(utils().decodeText(utf8, { encoding: utils().UTF_8 }), str)
			equal(utils().decodeText(utf16, { encoding: utils().UTF_16 }), str)
		}
	})

	it('does not carry an incomplete byte sequence into the next call', () => {
		const incomplete = new Uint8Array([0x68, 0x69, 0xe2, 0x82])
		const rest = new Uint8Array([0xac, 0x68, 0x69])

		equal(utils().decodeText(incomplete, { encoding: utils().UTF_8 }), 'hi\ufffd')
		equal(utils().decodeText(rest, { encoding: utils().UTF_8 }), '\ufffdhi')
	})
}
