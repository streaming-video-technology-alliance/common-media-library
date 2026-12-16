import assert from 'node:assert'
import { describe, it } from 'vite-plus/test'
import { createFrameReaderState } from '../../src/util/createFrameReaderState.ts'
import type { AdtsFrame } from '../../src/aac/AdtsFrame.ts'
import { readAdtsFrames } from '../../src/aac/readAdtsFrames.ts'
import { buildHeader } from './buildAdtsHeader.ts'

function buildFrame(payloadLength: number, seed: number, crc = false, index = 4): Uint8Array {
	const header = buildHeader({ crc, index, frameLength: payloadLength + (crc ? 9 : 7) })
	const frame = new Uint8Array(header.length + payloadLength)

	frame.set(header)
	for (let i = 0; i < payloadLength; i++) {
		frame[header.length + i] = (seed * 31 + i) & 0xff
	}
	return frame
}

function concat(parts: Uint8Array[]): Uint8Array {
	const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0))
	let offset = 0
	for (const part of parts) {
		out.set(part, offset)
		offset += part.length
	}
	return out
}

function readInChunks(data: Uint8Array, size: number): AdtsFrame[] {
	const state = createFrameReaderState()
	const frames: AdtsFrame[] = []
	for (let i = 0; i < data.length; i += size) {
		frames.push(...readAdtsFrames(state, data.subarray(i, i + size)))
	}
	assert.strictEqual(state.length, 0)
	return frames
}

function codeOf(fn: () => unknown): unknown {
	try {
		fn()
	} catch (error) {
		return (error as { code?: unknown }).code
	}
	return undefined
}

describe('readAdtsFrames', () => {
	const input = concat([
		buildFrame(120, 1),
		buildFrame(95, 2, true),
		buildFrame(0, 3),
		buildFrame(140, 4),
		buildFrame(61, 5, true),
	])

	it('reads frames and returns the payload as a view of the input', () => {
		const frames = readAdtsFrames(createFrameReaderState(), input)

		assert.strictEqual(frames.length, 5)
		assert.strictEqual(frames[0].payload.buffer, input.buffer)
		assert.strictEqual(frames[0].payload.length, 120)
		assert.strictEqual(frames[1].header.headerLength, 9)
		assert.strictEqual(frames[1].payload.length, 95)
		assert.strictEqual(frames[2].payload.length, 0)
		assert.strictEqual(frames[0].payload[3], (31 + 3) & 0xff)
	})

	it('gives the same frames for one call and for chunks of 1, 187, 188, and 189 bytes', () => {
		assert.ok(input.length >= 400)
		const expected = readAdtsFrames(createFrameReaderState(), input)

		for (const size of [1, 7, 187, 188, 189]) {
			const frames = readInChunks(input, size)

			assert.strictEqual(frames.length, expected.length, `chunk size ${size}`)
			frames.forEach((frame, i) => {
				assert.deepStrictEqual(frame.header, expected[i].header, `chunk size ${size}, frame ${i}`)
				assert.deepStrictEqual(
					[...frame.payload],
					[...expected[i].payload],
					`chunk size ${size}, frame ${i}`,
				)
			})
		}
	})

	it('completes a split frame in the next call', () => {
		const frame = buildFrame(100, 7)
		const state = createFrameReaderState()

		assert.strictEqual(readAdtsFrames(state, frame.subarray(0, 50)).length, 0)
		const frames = readAdtsFrames(state, frame.subarray(50))

		assert.strictEqual(frames.length, 1)
		assert.deepStrictEqual([...frames[0].payload], [...frame.subarray(7)])
	})

	it('reports a partial frame after a call that ends inside a frame', () => {
		const state = createFrameReaderState()
		const first = buildFrame(60, 1)
		const second = buildFrame(60, 2)

		assert.strictEqual(state.length, 0)
		assert.strictEqual(readAdtsFrames(state, concat([first, second.subarray(0, 30)])).length, 1)
		assert.ok(state.length > 0)
		assert.strictEqual(readAdtsFrames(state, second.subarray(30)).length, 1)
		assert.strictEqual(state.length, 0)
	})

	it('reports a partial header', () => {
		const state = createFrameReaderState()
		const frame = buildFrame(10, 1, true)

		assert.strictEqual(readAdtsFrames(state, frame.subarray(0, 8)).length, 0)
		assert.strictEqual(state.length, 8)
		assert.strictEqual(readAdtsFrames(state, frame.subarray(8)).length, 1)
	})

	it('reports no partial frame after a call that ends at a frame boundary', () => {
		const state = createFrameReaderState()

		assert.strictEqual(readAdtsFrames(state, input).length, 5)
		assert.strictEqual(state.length, 0)
	})

	it('reads a frame whose length equals the header length', () => {
		const state = createFrameReaderState()
		const frame = buildFrame(0, 1)

		assert.strictEqual(readAdtsFrames(state, frame.subarray(0, 3)).length, 0)
		assert.strictEqual(readAdtsFrames(state, frame.subarray(3)).length, 1)
		assert.strictEqual(state.length, 0)
	})

	it('throws for bytes without a syncword and does not scan', () => {
		const state = createFrameReaderState()

		assert.strictEqual(
			codeOf(() =>
				readAdtsFrames(state, concat([new Uint8Array([0, 1, 2, 3, 4, 5, 6]), buildFrame(10, 1)])),
			),
			'INVALID_AUDIO_HEADER',
		)
	})

	it('throws when the second call does not complete a valid header', () => {
		const state = createFrameReaderState()

		readAdtsFrames(state, new Uint8Array([0xff, 0xf1, 0x50]))
		assert.strictEqual(
			codeOf(() => readAdtsFrames(state, new Uint8Array([0x80, 0x00, 0x00, 0x00]))),
			'INVALID_AUDIO_HEADER',
		)
	})

	it('throws for an aac_frame_length of 0 in a frame', () => {
		const state = createFrameReaderState()

		assert.strictEqual(
			codeOf(() => readAdtsFrames(state, buildHeader({ frameLength: 0 }))),
			'INVALID_AUDIO_HEADER',
		)
	})
})
