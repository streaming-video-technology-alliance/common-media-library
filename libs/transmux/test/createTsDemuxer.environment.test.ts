import { deepEqual, equal, ok } from 'node:assert'
import fs from 'node:fs'
import { describe, it } from 'vite-plus/test'

// RFC 826 contract rule 18. This file removes globals, so it runs in its own worker.

const fixture = new Uint8Array(
	fs.readFileSync(new URL('./fixtures/h264-aac.mpegts', import.meta.url)),
)

describe('createTsDemuxer runtime', () => {
	it('rule 18: reads a segment with no BigInt and no 64-bit DataView method', async () => {
		const names = ['BigInt', 'BigInt64Array', 'BigUint64Array'] as const
		const methods = ['getBigInt64', 'getBigUint64', 'setBigInt64', 'setBigUint64'] as const
		for (const name of names) {
			Reflect.deleteProperty(globalThis, name)
		}
		for (const method of methods) {
			Reflect.deleteProperty(DataView.prototype, method)
		}

		equal(typeof (globalThis as Record<string, unknown>)['BigInt'], 'undefined')

		const { aacCodec, avcCodec, createTsDemuxer } = await import('@svta/cml-transmux')
		const result = createTsDemuxer({ codecs: [avcCodec, aacCodec] }).flush(fixture)

		deepEqual(
			result.tracks.map(track => [track.type, track.samples.length]),
			[
				['video', 50],
				['audio', 95],
			],
		)
		ok(result.tracks.every(track => track.config))
	})

	it('rule 18: the bundle of the package has no BigInt', () => {
		const dist = new URL('../dist/', import.meta.url)
		const files = fs.readdirSync(dist).filter(file => file.endsWith('.js'))

		ok(files.length > 0)
		for (const file of files) {
			const source = fs.readFileSync(new URL(file, dist), 'utf8')
			equal(/BigInt|BigUint|\b\d+n\b/.test(source), false, file)
		}
	})
})
