import type { IsoBoxReadCursorState } from './IsoBoxReadCursorState.ts'

/**
 * Creates a read cursor for a range of the data of another cursor.
 * The new cursor has the readers, the 64-bit integer reader, and the `truncated` option of `state`.
 * The new cursor has the depth of the last argument. With no last argument, it has the depth of `state`.
 *
 * @param state - The cursor to copy.
 * @param start - The first byte of the box.
 * @param pos - The position of the new cursor.
 * @param end - The byte after the last byte of the box.
 * @param depth - The number of parent boxes of the box at `pos`. The default is the depth of `state`.
 * @returns The new cursor.
 *
 * @internal
 */
export function createCursorAt(
	state: IsoBoxReadCursorState,
	start: number,
	pos: number,
	end: number,
	depth: number = state.depth || 0,
): IsoBoxReadCursorState {
	return {
		view: state.view,
		start,
		pos,
		end,
		readers: state.readers,
		int64: state.int64,
		truncated: state.truncated,
		depth,
	}
}
