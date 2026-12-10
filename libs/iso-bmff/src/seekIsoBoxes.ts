import type { IsoBoxReadCursorState } from './cursor/IsoBoxReadCursorState.ts'
import { checkTruncated } from './cursor/checkTruncated.ts'
import { createCursorAt } from './cursor/createCursorAt.ts'
import { readListBoxSize } from './cursor/readListBoxSize.ts'
import { createIsoBoxReadCursor } from './createIsoBoxReadCursor.ts'
import type { IsoBoxData } from './IsoBoxData.ts'
import type { IsoBoxReadConfig } from './IsoBoxReadConfig.ts'
import type { IsoBoxReadCursor } from './IsoBoxReadCursor.ts'
import type { IsoBoxType } from './IsoBoxType.ts'
import type { IsoInt64 } from './IsoInt64.ts'
import { fourCcToUint32 } from './utils/fourCcToUint32.ts'

// Adds a cursor for each box at the path, from the list of boxes of one level
function collectIsoBoxes(
	state: IsoBoxReadCursorState,
	codes: number[],
	level: number,
	at: number,
	end: number,
	parent: number | undefined,
	result: IsoBoxReadCursorState[],
): void {
	const { view } = state
	const code = codes[level]
	const depth = (state.depth || 0) + level

	for (let size; (size = readListBoxSize(view, at, end, depth)); at += size) {
		if (view.getUint32(at + 4) === code) {
			const pos = at + (view.getUint32(at) === 1 ? 16 : 8)

			if (level === codes.length - 1) {
				result.push(createCursorAt(state, at, pos, at + size, parent, depth + 1))
			} else {
				collectIsoBoxes(state, codes, level + 1, pos, at + size, at, result)
			}
		}
	}

	checkTruncated(state, at, end, depth)
}

/**
 * Finds every box at a path and returns a read cursor for each box. The function decodes no box.
 *
 * The function treats the body of each box in the path as a list of boxes. It compares the type of each box with the path.
 * The function searches every box of each type in the path, not only the first one. The result has the boxes in the order of the data.
 * The first cursor of the result is the box that `seekIsoBox` returns for the same input.
 * In each cursor of the result, `start` is the first byte of the box header. `pos` is the first byte after the header, and `end` is the first byte after the box. `parent` is the first byte of the header of the parent box, or `undefined` for a box with no parent box.
 * For a `uuid` box, `pos` is the first byte of `usertype`.
 *
 * The search of a list of boxes stops before a truncated box. If that list is the body of a box, the search continues after that box.
 * By default, a truncated box gives a shorter array and no error.
 *
 * The function knows no box type. A box such as `meta` or `stsd` has fields before its child boxes.
 * For such a box, move `pos` past the fields, then call the function again with that cursor.
 * A `meta` box with the QuickTime layout has no fields before its child boxes.
 *
 * @param data - The data, or a read cursor. The search starts at the position of a cursor, and the function does not move that cursor. Each cursor of the result keeps the readers map, the `int64` option, and the `truncated` option of the input cursor.
 * @param path - The type of each box, from the outer box to the boxes to find. With an empty path, the result has one cursor at the position of the input. Each character of a type is one byte, so it must be U+00FF or below. The function does not check that rule, and the result is not defined for other characters.
 * @returns A new read cursor for each box at the path. The result is an empty array if the data has no box at the path.
 *
 * @throws RangeError if a type in the path does not have 4 characters. The message has the type.
 * @throws RangeError if the cursor has the `truncated` option `'throw'` and the search reaches a truncated box. The message has the position of the box and the cause.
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
 * @param config - The readers map, the `int64` option, and the `truncated` option of each cursor of the result.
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

		codes.push(fourCcToUint32(type))
	}

	if (codes.length) {
		collectIsoBoxes(
			state,
			codes,
			0,
			state.pos,
			state.end,
			state.depth ? state.start : undefined,
			result,
		)
	} else {
		result.push(createCursorAt(state, state.start, state.pos, state.end, state.parent))
	}

	return result
}
