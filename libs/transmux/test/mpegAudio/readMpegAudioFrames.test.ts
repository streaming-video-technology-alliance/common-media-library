import { deepStrictEqual, equal, ok, throws } from 'node:assert'
import { describe, it } from 'vite-plus/test'
import { TransmuxError } from '../../src/TransmuxError.ts'
import { createFrameReaderState } from '../../src/util/createFrameReaderState.ts'
import type { MpegAudioFrame } from '../../src/mpegAudio/MpegAudioFrame.ts'
import { readMpegAudioFrames } from '../../src/mpegAudio/readMpegAudioFrames.ts'

function frame(header: number[], length: number, fill: number): Uint8Array {
	const out = new Uint8Array(length).fill(fill)
	out.set(header, 0)
	return out
}

// 417, 418, 384, 136, 417 and 208 bytes: 1980 bytes.
function stream(): Uint8Array {
	const parts = [
		frame([0xff, 0xfb, 0x90, 0x00], 417, 1),
		frame([0xff, 0xfb, 0x92, 0x00], 418, 2),
		frame([0xff, 0xfc, 0x84, 0x00], 384, 3),
		frame([0xff, 0xff, 0x40, 0x00], 136, 4),
		frame([0xff, 0xfb, 0x90, 0x00], 417, 5),
		frame([0xff, 0xf3, 0x80, 0x44], 208, 6),
	]
	const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
	let at = 0
	for (const part of parts) {
		out.set(part, at)
		at += part.length
	}
	return out
}

function readChunks(data: Uint8Array, size: number): MpegAudioFrame[] {
	const state = createFrameReaderState()
	const frames: MpegAudioFrame[] = []
	for (let i = 0; i < data.length; i += size) {
		frames.push(...readMpegAudioFrames(state, data.subarray(i, i + size)))
	}
	equal(state.length, 0)
	return frames
}

describe('readMpegAudioFrames', () => {
	it('reads all frames of one call as views of the input', () => {
		const data = stream()
		const frames = readMpegAudioFrames(createFrameReaderState(), data)
		deepStrictEqual(
			frames.map(f => f.data.length),
			[417, 418, 384, 136, 417, 208],
		)
		equal(frames[0]?.data.buffer, data.buffer)
		equal(frames[0]?.data.byteOffset, 0)
		equal(frames[1]?.data.byteOffset, 417)
	})

	it('gives the same frames for chunks of 1, 187, 188, and 189 bytes', () => {
		const data = stream()
		ok(data.length >= 1000)
		const whole = readChunks(data, data.length)
		equal(whole.length, 6)
		for (const size of [1, 187, 188, 189]) {
			const frames = readChunks(data, size)
			equal(frames.length, whole.length, `chunk ${size}`)
			frames.forEach((f, i) => {
				deepStrictEqual(f.header, whole[i]?.header)
				deepStrictEqual(f.data, whole[i]?.data)
			})
		}
	})

	it('reports a partial frame after a call that ends inside a frame', () => {
		const data = stream()
		const state = createFrameReaderState()
		equal(readMpegAudioFrames(state, data.subarray(0, 100)).length, 0)
		ok(state.length > 0)
		equal(readMpegAudioFrames(state, data.subarray(100, 417)).length, 1)
		equal(state.length, 0)
	})

	it('reports a partial header of fewer than 4 bytes', () => {
		const data = stream()
		const state = createFrameReaderState()
		equal(readMpegAudioFrames(state, data.subarray(0, 417 + 2)).length, 1)
		equal(state.length, 2)
		equal(readMpegAudioFrames(state, data.subarray(419, 419 + 1)).length, 0)
		equal(state.length, 3)
	})

	it('reports no partial frame after a call that ends at a frame boundary', () => {
		const data = stream()
		const state = createFrameReaderState()
		equal(readMpegAudioFrames(state, data.subarray(0, 417 + 418)).length, 2)
		equal(state.length, 0)
	})

	it('throws for bytes that do not start a frame', () => {
		const state = createFrameReaderState()
		const id3 = new Uint8Array([0x49, 0x44, 0x33, 0x04, 0, 0, 0, 0, 0, 0])
		throws(
			() => readMpegAudioFrames(state, id3),
			(e: unknown) => e instanceof TransmuxError && e.code === 'INVALID_AUDIO_HEADER',
		)
	})

	it('throws for a bad header in a completed partial header', () => {
		const state = createFrameReaderState()
		readMpegAudioFrames(state, new Uint8Array([0xff, 0xfb]))
		throws(
			() => readMpegAudioFrames(state, new Uint8Array([0xf0, 0x00])),
			(e: unknown) => e instanceof TransmuxError && e.code === 'INVALID_AUDIO_HEADER',
		)
	})
})
