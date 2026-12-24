import assert from 'node:assert'
import { writeEsds, writeInitSegment, writeMediaSegment } from '@svta/cml-iso-bmff'
import { describe, it } from 'vite-plus/test'

describe('writeInitSegment and writeMediaSegment in a runtime without BigInt and TextEncoder', function () {
	it('should write both segments for a baseMediaDecodeTime of the type number', function () {
		const NativeBigInt = globalThis.BigInt
		const NativeTextEncoder = globalThis.TextEncoder
		const proto = DataView.prototype
		const methods = ['getBigInt64', 'getBigUint64', 'setBigInt64', 'setBigUint64'] as const
		const originals = methods.map(name => proto[name])
		const fail = () => {
			throw new Error('a bigint method was called')
		}
		let init: Uint8Array
		let media: Uint8Array

		// @ts-expect-error - simulate a runtime without BigInt
		delete globalThis.BigInt
		// @ts-expect-error - simulate a runtime without TextEncoder
		delete globalThis.TextEncoder

		methods.forEach(name => {
			proto[name] = fail
		})

		try {
			init = writeInitSegment(
				{
					tracks: [
						{
							handlerType: 'soun',
							trackId: 1,
							timescale: 48000,
							sampleEntryType: 'mp4a',
							channelCount: 2,
							sampleRate: 48000,
							boxes: [
								{
									type: 'esds',
									version: 0,
									flags: 0,
									objectTypeIndication: 0x40,
									streamType: 5,
									bufferSizeDb: 0,
									maxBitrate: 0,
									avgBitrate: 0,
								},
							],
						},
					],
				},
				{ writers: { esds: writeEsds } },
			)
			media = writeMediaSegment({
				sequenceNumber: 1,
				tracks: [
					{
						trackId: 1,
						baseMediaDecodeTime: 2 ** 53 - 1,
						samples: [{ data: new Uint8Array(4), duration: 1024 }],
					},
				],
			})
		} finally {
			globalThis.BigInt = NativeBigInt
			globalThis.TextEncoder = NativeTextEncoder
			methods.forEach((name, i) => {
				proto[name] = originals[i] as never
			})
		}

		assert.ok(init.length > 0)
		// The time of the tfdt box: moof header 8, mfhd 16, traf header 8, tfhd 28, tfdt header 12
		assert.strictEqual(new DataView(media.buffer).getBigUint64(72), BigInt(2 ** 53 - 1))
	})
})
