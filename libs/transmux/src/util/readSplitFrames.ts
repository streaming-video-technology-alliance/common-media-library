import type { FrameReaderState } from './FrameReaderState.ts'
import { joinPieces } from './joinPieces.ts'

function keep(state: FrameReaderState, bytes: Uint8Array): void {
	if (bytes.length > 0) {
		state.pieces.push(bytes)
		state.length += bytes.length
	}
}

/**
 * Calls `onFrame` for each audio frame that is complete after `data`.
 *
 * A frame inside `data` is a view of `data`. A frame that starts in an earlier call is joined into one new array,
 * one time, when its last byte arrives. The bytes after the last complete frame stay in `state` as views of `data`,
 * so the caller must not change `data` before the frame is complete. A PES payload of the package meets that rule.
 *
 * @param state - The state of the reader. The caller owns it.
 * @param data - The next bytes of the stream.
 * @param headerLength - The number of bytes that `readHeader` needs to know the frame length.
 * @param readHeader - Reads the header at an offset. It throws for an invalid header.
 * @param onFrame - Receives the header and the bytes of each frame, from its first header byte.
 *
 * @internal
 */
export function readSplitFrames<H extends { readonly frameLength: number }>(
	state: FrameReaderState,
	data: Uint8Array,
	headerLength: number,
	readHeader: (data: Uint8Array, offset: number) => H,
	onFrame: (header: H, frame: Uint8Array) => void,
): void {
	let offset = 0

	if (state.length > 0) {
		if (state.length + data.length < headerLength) {
			keep(state, data)
			return
		}

		const first = state.pieces[0]
		const head =
			first && first.length >= headerLength
				? first
				: joinPieces([...state.pieces, data], headerLength)
		const header = readHeader(head, 0)
		const needed = header.frameLength - state.length

		if (data.length < needed) {
			keep(state, data)
			return
		}

		state.pieces.push(data.subarray(0, needed))
		const frame = joinPieces(state.pieces, header.frameLength)
		state.pieces = []
		state.length = 0
		onFrame(header, frame)
		offset = needed
	}

	while (data.length - offset >= headerLength) {
		const header = readHeader(data, offset)
		const end = offset + header.frameLength

		if (end > data.length) {
			break
		}

		onFrame(header, data.subarray(offset, end))
		offset = end
	}

	keep(state, data.subarray(offset))
}
