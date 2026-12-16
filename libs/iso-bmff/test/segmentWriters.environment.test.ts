import assert from 'node:assert'
import {
	findIsoBox,
	isIsoBoxType,
	readIsoBoxes,
	readTfdt,
	readTraf,
	writeInitSegment,
	writeMediaSegment,
	writeMp4a,
} from '@svta/cml-iso-bmff'
import { describe, it } from 'vite-plus/test'

describe('writeInitSegment and writeMediaSegment in a runtime without BigInt', function () {
	it('rule 3: should call neither BigInt nor a DataView method for bigint values', function () {
		const NativeBigInt = globalThis.BigInt
		const proto = DataView.prototype
		const methods = ['getBigInt64', 'getBigUint64', 'setBigInt64', 'setBigUint64'] as const
		const originals = methods.map(name => proto[name])
		const fail = () => {
			throw new Error('a bigint function was called')
		}

		// @ts-expect-error - simulate a runtime where each bigint function throws
		globalThis.BigInt = fail
		methods.forEach(name => {
			proto[name] = fail
		})

		try {
			const init = writeInitSegment(
				{
					trackId: 1,
					timescale: 48000,
					handlerType: 'soun',
					sampleEntry: {
						type: 'mp4a',
						dataReferenceIndex: 1,
						channelCount: 2,
						sampleSize: 16,
						sampleRate: 48000,
						boxes: [],
					},
				},
				{ writers: { mp4a: writeMp4a } },
			)
			const media = writeMediaSegment({
				trackId: 1,
				sequenceNumber: 1,
				baseMediaDecodeTime: 2 ** 53 - 1,
				samples: [{ sampleDuration: 1024, sampleFlags: 0, data: new Uint8Array(4) }],
			})

			globalThis.BigInt = NativeBigInt
			methods.forEach((name, i) => {
				proto[name] = originals[i] as never
			})

			const boxes = readIsoBoxes(media, { readers: { traf: readTraf, tfdt: readTfdt } })
			const tfdt = findIsoBox(boxes, box => isIsoBoxType('tfdt', box))

			assert.ok(init.length > 0)
			assert.ok(tfdt)
			assert.strictEqual(tfdt.baseMediaDecodeTime, 2 ** 53 - 1)
		} finally {
			globalThis.BigInt = NativeBigInt
			methods.forEach((name, i) => {
				proto[name] = originals[i] as never
			})
		}
	})
})
