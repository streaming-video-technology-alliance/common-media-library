import type { IsoBoxReadCursorState } from './cursor/IsoBoxReadCursorState.ts'
import { createIsoBoxReadCursor } from './createIsoBoxReadCursor.ts'
import type { IsoBoxData } from './IsoBoxData.ts'
import type { IsoBoxReadConfig } from './IsoBoxReadConfig.ts'
import type { IsoBoxReadCursor } from './IsoBoxReadCursor.ts'
import type { IsoBoxType } from './IsoBoxType.ts'
import type { IsoInt64 } from './IsoInt64.ts'
import { readIsoBoxSize } from './readIsoBoxSize.ts'

function createCursorAt(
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

	return cursor
}

// Adds a cursor for each box at the path, from the list of boxes of one level
function collectIsoBoxes(
	state: IsoBoxReadCursorState,
	codes: number[],
	level: number,
	at: number,
	end: number,
	result: IsoBoxReadCursorState[],
): void {
	const { view } = state
	const code = codes[level]

	for (let size; (size = readIsoBoxSize(view, at, end)); at += size) {
		if (view.getUint32(at + 4) === code) {
			const pos = at + (view.getUint32(at) === 1 ? 16 : 8)

			if (level === codes.length - 1) {
				result.push(createCursorAt(state, at, pos, at + size))
			} else {
				collectIsoBoxes(state, codes, level + 1, pos, at + size, result)
			}
		}
	}
}

/**
 * Finds every box at a path and returns a read cursor for each box. The function decodes no box.
 *
 * The function treats the body of each box in the path as a list of boxes. It compares the type of each box with the path.
 * The function searches every box of each type in the path, not only the first one. The result has the boxes in the order of the data.
 * The first cursor of the result is the box that `seekIsoBox` returns for the same input.
 * In each cursor of the result, `start` is the first byte of the box header. `pos` is the first byte after the header, and `end` is the first byte after the box.
 * For a `uuid` box, `pos` is the first byte of `usertype`.
 *
 * The search of a list of boxes stops before a truncated box. If that list is the body of a box, the search continues after that box.
 * A truncated box gives a shorter array and no error.
 *
 * The function knows no box type. A box such as `meta` or `stsd` has fields before its child boxes.
 * For such a box, move `pos` past the fields, then call the function again with that cursor.
 *
 * @param data - The data, or a read cursor. The search starts at the position of a cursor, and the function does not move that cursor. Each cursor of the result keeps the readers map and the `int64` option of the input cursor.
 * @param path - The type of each box, from the outer box to the boxes to find. With an empty path, the result has one cursor at the position of the input. Each character of a type is one byte, so it must be U+00FF or below. The function does not check that rule, and the result is not defined for other characters.
 * @returns A new read cursor for each box at the path. The result is an empty array if the data has no box at the path.
 *
 * @throws RangeError if a type in the path does not have 4 characters. The message has the type.
 *
 * @example
 * {@includeCode ../test/seekIsoBoxes.test.ts#example}
 *
 * @public
 */
export function seekIsoBoxes<V extends IsoInt64 = number>(
	data: IsoBoxReadCursor<V>,
	path: readonly IsoBoxType[],
): IsoBoxReadCursor<V>[]
/**
 * Finds every box at a path and returns a read cursor for each box. The function decodes no box.
 *
 * @param data - The data.
 * @param path - The type of each box, from the outer box to the boxes to find.
 * @param config - The readers map and the `int64` option of each cursor of the result.
 * @returns A new read cursor for each box at the path. The result is an empty array if the data has no box at the path.
 *
 * @public
 */
export function seekIsoBoxes<V extends IsoInt64 = number>(
	data: IsoBoxData,
	path: readonly IsoBoxType[],
	config?: IsoBoxReadConfig<V>,
): IsoBoxReadCursor<V>[]
export function seekIsoBoxes(
	data: IsoBoxData | IsoBoxReadCursor<IsoInt64>,
	path: readonly IsoBoxType[],
	config?: IsoBoxReadConfig<IsoInt64>,
): IsoBoxReadCursor<IsoInt64>[] {
	const state = (
		'pos' in data ? data : createIsoBoxReadCursor(data, config)
	) as IsoBoxReadCursorState
	const result: IsoBoxReadCursorState[] = []
	const codes: number[] = []

	for (const type of path) {
		if (type.length !== 4) {
			throw new RangeError(`A four-character code must have 4 characters, received "${type}"`)
		}

		codes.push(
			((type.charCodeAt(0) << 24) |
				(type.charCodeAt(1) << 16) |
				(type.charCodeAt(2) << 8) |
				type.charCodeAt(3)) >>>
				0,
		)
	}

	if (codes.length) {
		collectIsoBoxes(state, codes, 0, state.pos, state.end, result)
	} else {
		result.push(createCursorAt(state, state.start, state.pos, state.end))
	}

	return result
}
