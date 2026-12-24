import {
	assert,
	describe,
	it,
	writeAvcC,
	writeInitSegment,
	writeMediaSegment,
	type InitSegment,
	type MediaSegment,
} from './util/box.ts'
import { boxBytes } from './util/wideBoxes.ts'

const WRITERS = { writers: { avcC: writeAvcC } }

function inputs(): { init: InitSegment; media: MediaSegment } {
	const sps = new Uint8Array([0x67, 0x4d, 0x40, 0x1f, 0xab])
	const pps = new Uint8Array([0x68, 0xce, 0x3c, 0x80])
	const frame = new Uint8Array(64).fill(7)
	const init: InitSegment = {
		tracks: [
			{
				handlerType: 'vide',
				trackId: 1,
				timescale: 90000,
				sampleEntryType: 'avc1',
				width: 1280,
				height: 720,
				pixelAspectRatio: { hSpacing: 4, vSpacing: 3 },
				boxes: [
					{
						type: 'avcC',
						configurationVersion: 1,
						avcProfileIndication: 77,
						profileCompatibility: 0,
						avcLevelIndication: 31,
						lengthSizeMinusOne: 3,
						sequenceParameterSetNalUnit: [sps],
						pictureParameterSetNalUnit: [pps],
					},
				],
			},
		],
		boxes: [boxBytes('free', new Uint8Array(4))],
	}
	const media: MediaSegment = {
		sequenceNumber: 1,
		before: [boxBytes('free', new Uint8Array(4))],
		tracks: [
			{
				trackId: 1,
				baseMediaDecodeTime: 900000,
				samples: [
					{
						nalUnits: [sps, frame],
						duration: 3000,
						initializationVector: new Uint8Array(8),
						subsamples: [{ bytesOfClearData: 13, bytesOfProtectedData: 64 }],
					},
					{
						data: frame.subarray(8, 16),
						duration: 3000,
						sync: false,
						compositionTimeOffset: -6000,
						initializationVector: new Uint8Array(8),
						subsamples: [{ bytesOfClearData: 8, bytesOfProtectedData: 0 }],
					},
				],
			},
		],
	}

	return { init, media }
}

function results({ init, media } = inputs()): Uint8Array<ArrayBuffer>[] {
	return [writeInitSegment(init, WRITERS), writeMediaSegment(media)]
}

describe('writeInitSegment and writeMediaSegment', function () {
	it('should return a result that owns its buffer', function () {
		for (const bytes of results()) {
			assert.strictEqual(bytes.byteOffset, 0)
			assert.strictEqual(bytes.byteLength, bytes.buffer.byteLength)
		}
	})

	it('should return a buffer that a caller can transfer', function () {
		for (const bytes of results()) {
			const copy = bytes.slice()
			const moved = structuredClone(bytes.buffer, { transfer: [bytes.buffer] })

			assert.strictEqual(bytes.buffer.byteLength, 0)
			assert.deepStrictEqual(new Uint8Array(moved), copy)
		}
	})

	it('should share no memory with the input', function () {
		const input = inputs()

		for (const bytes of results(input)) {
			bytes.fill(0xff)
		}

		assert.deepStrictEqual(input, inputs())
	})

	it('should not change the input and should keep no state', function () {
		const input = inputs()

		assert.deepStrictEqual(results(input), results(input))
		assert.deepStrictEqual(input, inputs())
	})
})
