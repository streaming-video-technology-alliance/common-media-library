import { decodeFourCc } from '../src/cursor/decodeFourCc.ts'
import { assert, describe, it } from './util/box.ts'

type Code = [number, number, number, number]

function decode(code: Code): string {
	return decodeFourCc(new DataView(new Uint8Array(code).buffer), 0)
}

function codeOf(type: string): Code {
	return [type.charCodeAt(0), type.charCodeAt(1), type.charCodeAt(2), type.charCodeAt(3)]
}

// 512 codes for a cache of 128 slots, so many codes share a slot.
const CODES: Code[] = Array.from({ length: 512 }, (_, i) => [0x61 + (i >> 6), 0x62, i & 0x3f, 0x7a])

describe('decodeFourCc', function () {
	it('should decode the four-character code at a byte offset', function () {
		// #region example
		// The header of an `ftyp` box of 16 bytes.
		const view = new DataView(new Uint8Array([0, 0, 0, 16, 0x66, 0x74, 0x79, 0x70]).buffer)

		const type = decodeFourCc(view, 4)

		assert.strictEqual(type, 'ftyp')
		// #endregion example
	})

	it('should return an equal string for a repeated code', function () {
		const first = decode(codeOf('tfdt'))
		const second = decode(codeOf('tfdt'))

		assert.strictEqual(first, 'tfdt')
		assert.strictEqual(second, first)
	})

	it('should return the string of each of two codes that share a slot', function () {
		// Slot 28 for both codes.
		const moof = codeOf('moof')
		const emsg = codeOf('emsg')

		assert.deepStrictEqual(
			[decode(moof), decode(emsg), decode(moof), decode(moof), decode(emsg)],
			['moof', 'emsg', 'moof', 'moof', 'emsg'],
		)

		// Slot 58 for both codes, with the other code first.
		const traf = codeOf('traf')
		const meta = codeOf('meta')

		assert.deepStrictEqual(
			[decode(meta), decode(traf), decode(meta), decode(meta), decode(traf)],
			['meta', 'traf', 'meta', 'meta', 'traf'],
		)
	})

	it('should return the string of each code when the codes outnumber the slots', function () {
		const expected = CODES.map(code => String.fromCharCode(...code))

		assert.deepStrictEqual(CODES.map(decode), expected)
		assert.deepStrictEqual(CODES.map(decode), expected)
		assert.deepStrictEqual(CODES.toReversed().map(decode), expected.toReversed())

		for (const code of CODES) {
			assert.strictEqual(decode(code), decode(code))
		}
	})

	it('should return four null characters for the code 0', function () {
		const zero: Code = [0, 0, 0, 0]

		assert.strictEqual(decode(zero), '\0\0\0\0')
		assert.strictEqual(decode(zero), '\0\0\0\0')
		assert.strictEqual(decode(zero).length, 4)
	})

	it('should return one character for each byte above 0x7f', function () {
		const codes: Code[] = [
			[0xa9, 0x74, 0x6f, 0x6f],
			[0xff, 0xff, 0xff, 0xff],
			[0x80, 0x00, 0xff, 0x7f],
			[0x00, 0x00, 0x00, 0x80],
		]

		for (const code of codes) {
			assert.strictEqual(decode(code), String.fromCharCode(...code))
			assert.strictEqual(decode(code), String.fromCharCode(...code))
		}

		assert.strictEqual(decode([0xa9, 0x74, 0x6f, 0x6f]), '©too')
	})

	it('should read from the byte offset of the view', function () {
		const bytes = new Uint8Array([0xff, 0xff, 0x6d, 0x64, 0x61, 0x74, 0x75, 0x72, 0x6c, 0x20])
		const view = new DataView(bytes.buffer, 2)

		assert.strictEqual(decodeFourCc(view, 0), 'mdat')
		assert.strictEqual(decodeFourCc(view, 4), 'url ')
		assert.strictEqual(decodeFourCc(view, 0), 'mdat')
	})

	it('should throw a RangeError for a code that passes the end of the view', function () {
		const view = new DataView(new Uint8Array([0x6d, 0x6f, 0x6f, 0x66, 0x00]).buffer)

		assert.throws(() => decodeFourCc(view, 2), RangeError)
		assert.strictEqual(decodeFourCc(view, 0), 'moof')
	})
})
