import { strictEqual } from 'node:assert'
import { describe, it } from 'vite-plus/test'
import { decodeFourCc } from '../src/cursor/decodeFourCc.ts'

describe('decodeFourCc with an empty cache', () => {
	it('should return four null characters for the code 0 in the first call', () => {
		const view = new DataView(new ArrayBuffer(8))

		strictEqual(decodeFourCc(view, 0), '\0\0\0\0')
		strictEqual(decodeFourCc(view, 4), '\0\0\0\0')
	})
})
