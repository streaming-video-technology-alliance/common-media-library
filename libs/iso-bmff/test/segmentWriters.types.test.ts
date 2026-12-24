import {
	assert,
	describe,
	it,
	writeInitSegment,
	writeMediaSegment,
	type InitSegmentTrack,
	type MediaSegmentSample,
} from './util/box.ts'

// The compile-time rules of the input of the two segment writers. The type check of the repo is the test.
// Every `@ts-expect-error` line must fail to compile.

const DATA = new Uint8Array(1)

function writeSample(sample: MediaSegmentSample): Uint8Array {
	return writeMediaSegment({
		sequenceNumber: 1,
		tracks: [{ trackId: 1, baseMediaDecodeTime: 0, samples: [sample] }],
	})
}

function writeTrack(track: InitSegmentTrack): Uint8Array {
	return writeInitSegment({ tracks: [track] })
}

describe('types of the segment writers', function () {
	it('should reject a sample with data and nalUnits', function () {
		// @ts-expect-error A sample has one of the two fields.
		assert.throws(() => writeSample({ duration: 1, data: DATA, nalUnits: [DATA] }), RangeError)
	})

	it('should reject a sample with neither data nor nalUnits', function () {
		// @ts-expect-error A sample has one of the two fields.
		assert.throws(() => writeSample({ duration: 1 }), RangeError)
	})

	it('should reject a sample with sync and flags', function () {
		// @ts-expect-error A sample has at most one of the two fields.
		assert.throws(() => writeSample({ duration: 1, data: DATA, sync: true, flags: 0 }), RangeError)
	})

	it('should reject a list in data', function () {
		const list = [DATA]

		// @ts-expect-error `data` is one byte array.
		assert.throws(() => writeSample({ duration: 1, data: list }), RangeError)
	})

	it('should reject a video track with an audio entry type', function () {
		const base = { handlerType: 'vide', trackId: 1, timescale: 1, width: 1, height: 1 } as const

		// @ts-expect-error `enca` is an audio entry type. The function has no check at run time.
		assert.ok(writeTrack({ ...base, sampleEntryType: 'enca', boxes: [] }))
		assert.ok(writeTrack({ ...base, sampleEntryType: 'encv', boxes: [] }))
	})

	it('should reject an audio track with a visual entry type', function () {
		const fields = { trackId: 1, timescale: 1, channelCount: 2, sampleRate: 1 }
		const base = { ...fields, handlerType: 'soun' } as const

		// @ts-expect-error `encv` is a visual entry type. The function has no check at run time.
		assert.ok(writeTrack({ ...base, sampleEntryType: 'encv', boxes: [] }))
		assert.ok(writeTrack({ ...base, sampleEntryType: 'enca', boxes: [] }))
	})
})
