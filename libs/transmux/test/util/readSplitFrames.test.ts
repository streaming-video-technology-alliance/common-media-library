import { deepEqual, equal, ok } from 'node:assert'
import { describe, it } from 'vite-plus/test'
import { createFrameReaderState } from '../../src/util/createFrameReaderState.ts'
import { readSplitFrames } from '../../src/util/readSplitFrames.ts'

// A test frame: byte 0 is the frame length, byte 1 is any value.
const readHeader = (data: Uint8Array, offset: number) => ({ frameLength: data[offset] ?? 0 })

const input = new Uint8Array([3, 1, 2, 5, 1, 2, 3, 4, 2, 9, 4, 7, 7, 7])

function read(chunks: Uint8Array[]): { frames: Uint8Array[]; length: number } {
	const state = createFrameReaderState()
	const frames: Uint8Array[] = []
	for (const data of chunks) {
		readSplitFrames(state, data, 2, readHeader, (_header, frame) => frames.push(frame))
	}
	return { frames, length: state.length }
}

describe('readSplitFrames', () => {
	it('returns the frames inside one call as views of the input', () => {
		const { frames, length } = read([input])
		deepEqual(
			frames.map(frame => Array.from(frame)),
			[
				[3, 1, 2],
				[5, 1, 2, 3, 4],
				[2, 9],
				[4, 7, 7, 7],
			],
		)
		ok(frames.every(frame => frame.buffer === input.buffer))
		equal(length, 0)
	})

	it('joins a frame that arrives in single bytes one time, when its last byte arrives', () => {
		const chunks = Array.from(input, (_value, index) => input.subarray(index, index + 1))
		const { frames } = read(chunks)
		deepEqual(
			frames.map(frame => Array.from(frame)),
			read([input]).frames.map(frame => Array.from(frame)),
		)
		ok(frames.every(frame => frame.buffer !== input.buffer))
	})

	it('keeps a partial header and a partial frame in the state', () => {
		equal(read([input.subarray(0, 1)]).length, 1)
		equal(read([input.subarray(0, 5)]).length, 2)
		equal(read([input.subarray(0, 8)]).length, 0)
	})
})
