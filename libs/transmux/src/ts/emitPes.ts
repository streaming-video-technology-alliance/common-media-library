import type { PesCallback } from './PesCallback.ts'
import type { PesState } from './PesState.ts'

/**
 * Copies the PES packet in progress into one new buffer, calls `onPes`, and empties `state`.
 * This copy is the one copy of each payload byte before the `mdat` box.
 *
 * @internal
 */
export function emitPes(state: PesState, onPes: PesCallback): void {
	const { pieces, expected } = state
	const length = expected > 0 ? Math.min(expected, state.length) : state.length
	const truncated = expected < 0 || (expected > 0 && state.length < expected)
	const pes = new Uint8Array(length)
	let offset = 0

	for (const piece of pieces) {
		const size = Math.min(piece.length, length - offset)
		pes.set(size === piece.length ? piece : piece.subarray(0, size), offset)
		offset += size
	}

	state.pieces = []
	state.length = 0
	state.expected = -1
	onPes(pes, truncated)
}
