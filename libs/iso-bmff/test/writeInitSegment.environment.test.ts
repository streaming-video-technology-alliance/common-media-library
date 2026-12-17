import assert from 'node:assert'
import { writeInitSegment, writeMp4a } from '@svta/cml-iso-bmff'
import { describe, it } from 'vite-plus/test'

describe('writeInitSegment in a runtime without TextEncoder', function () {
	it('rule 7: should need TextEncoder, as writeHdlr does', function () {
		const NativeTextEncoder = globalThis.TextEncoder
		const write = () =>
			writeInitSegment(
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

		// @ts-expect-error - simulate a runtime without TextEncoder
		delete globalThis.TextEncoder

		try {
			assert.throws(write, ReferenceError)
		} finally {
			globalThis.TextEncoder = NativeTextEncoder
		}

		assert.ok(write().length > 0)
	})
})
