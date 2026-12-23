import { strictEqual } from 'node:assert'
import { describe, it, vi } from 'vite-plus/test'
import { decodeFourCc } from '../src/cursor/decodeFourCc.ts'

function viewOf(type: string): DataView {
	return new DataView(new TextEncoder().encode(type).buffer)
}

describe('decodeFourCc with an empty cache', () => {
	it('should empty a full cache before it adds a code', () => {
		const fromCharCode = vi.spyOn(String, 'fromCharCode')
		const views = Array.from(
			{ length: 129 },
			(_, i) => new DataView(new Uint8Array([0x61, 0x62, i, 0x7a]).buffer),
		)
		const types = Array.from({ length: 129 }, (_, i) => `ab${String.fromCharCode(i)}z`)

		fromCharCode.mockClear()

		for (let pass = 0; pass < 2; pass++) {
			for (let i = 0; i < 128; i++) {
				strictEqual(decodeFourCc(views[i], 0), types[i])
			}

			strictEqual(fromCharCode.mock.calls.length, 128)
		}

		strictEqual(decodeFourCc(views[128], 0), types[128])
		strictEqual(decodeFourCc(views[128], 0), types[128])
		strictEqual(fromCharCode.mock.calls.length, 129)

		strictEqual(decodeFourCc(views[0], 0), types[0])
		strictEqual(decodeFourCc(views[127], 0), types[127])
		strictEqual(fromCharCode.mock.calls.length, 131)
	})

	it('should create the string of a repeated code once', () => {
		const fromCharCode = vi.spyOn(String, 'fromCharCode')

		for (const type of ['tfdt', 'mdat']) {
			const view = viewOf(type)

			strictEqual(decodeFourCc(view, 0), type)
			strictEqual(decodeFourCc(view, 0), type)
			strictEqual(decodeFourCc(view, 0), type)
		}

		strictEqual(fromCharCode.mock.calls.length, 2)
	})

	it('should keep the strings of two codes that alternate', () => {
		const fromCharCode = vi.spyOn(String, 'fromCharCode')
		const moof = viewOf('moof')
		const emsg = viewOf('emsg')

		for (let i = 0; i < 3; i++) {
			strictEqual(decodeFourCc(emsg, 0), 'emsg')
			strictEqual(decodeFourCc(moof, 0), 'moof')
		}

		strictEqual(fromCharCode.mock.calls.length, 2)
	})
})
