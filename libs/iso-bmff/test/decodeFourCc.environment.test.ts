import { strictEqual } from 'node:assert'
import { describe, it, vi } from 'vite-plus/test'
import { decodeFourCc } from '../src/cursor/decodeFourCc.ts'

function viewOf(type: string): DataView {
	return new DataView(new TextEncoder().encode(type).buffer)
}

describe('decodeFourCc with an empty cache', () => {
	it('should return four null characters for the code 0 in the first call', () => {
		strictEqual(decodeFourCc(new DataView(new ArrayBuffer(4)), 0), '\0\0\0\0')
	})

	it('should return four null characters for the code 0 after another code takes its slot', () => {
		// Slot 0 for both codes.
		strictEqual(decodeFourCc(viewOf('schi'), 0), 'schi')
		strictEqual(decodeFourCc(new DataView(new ArrayBuffer(4)), 0), '\0\0\0\0')
		strictEqual(decodeFourCc(viewOf('schi'), 0), 'schi')
	})

	it('should create the string of a repeated code once', () => {
		const fromCharCode = vi.spyOn(String, 'fromCharCode')

		// Slot 6 and slot 78.
		for (const type of ['tfdt', 'mdat']) {
			const view = viewOf(type)

			strictEqual(decodeFourCc(view, 0), type)
			strictEqual(decodeFourCc(view, 0), type)
			strictEqual(decodeFourCc(view, 0), type)
		}

		strictEqual(fromCharCode.mock.calls.length, 2)
	})

	it('should create the string again after another code takes the slot', () => {
		const fromCharCode = vi.spyOn(String, 'fromCharCode')
		// Slot 28 for both codes.
		const moof = viewOf('moof')
		const emsg = viewOf('emsg')

		strictEqual(decodeFourCc(moof, 0), 'moof')
		strictEqual(decodeFourCc(moof, 0), 'moof')
		strictEqual(fromCharCode.mock.calls.length, 1)

		strictEqual(decodeFourCc(emsg, 0), 'emsg')
		strictEqual(decodeFourCc(emsg, 0), 'emsg')
		strictEqual(fromCharCode.mock.calls.length, 2)

		strictEqual(decodeFourCc(moof, 0), 'moof')
		strictEqual(fromCharCode.mock.calls.length, 3)
	})
})
