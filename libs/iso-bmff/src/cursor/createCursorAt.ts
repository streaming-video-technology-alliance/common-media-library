import type { IsoBoxReadCursorState } from './IsoBoxReadCursorState.ts'

/**
 * Creates a read cursor for a range of the data of another cursor.
 * The new cursor has the readers, the 64-bit integer reader, and the nesting depth of `state`.
 *
 * @param state - The cursor to copy.
 * @param start - The first byte of the box.
 * @param pos - The position of the new cursor.
 * @param end - The byte after the last byte of the box.
 * @returns The new cursor.
 *
 * @internal
 */
export function createCursorAt(
	state: IsoBoxReadCursorState,
	start: number,
	pos: number,
	end: number,
): IsoBoxReadCursorState {
	const cursor: IsoBoxReadCursorState = {
		view: state.view,
		start,
		pos,
		end,
		readers: state.readers,
		int64: state.int64,
	}

	if (state.depth) {
		cursor.depth = state.depth
	}

	if (state.truncated) {
		cursor.truncated = state.truncated
	}

	return cursor
}
