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

// Moves the cursor to the first box at the path, from the list of boxes of one level
function seekFirstIsoBox(
	cursor: IsoBoxReadCursorState,
	path: readonly IsoBoxType[],
	level: number,
	at: number,
	end: number,
	parent: number | undefined,
	depth: number,
): boolean {
	const { view } = cursor
	const code = fourCcToUint32(path[level])

	for (let size; (size = readListBoxSize(view, at, end, depth)); at += size) {
		if (view.getUint32(at + 4) === code) {
			const pos = at + (view.getUint32(at) === 1 ? 16 : 8)

			if (level === path.length - 1) {
				cursor.start = at
				cursor.pos = pos
				cursor.end = at + size
				cursor.parent = parent
				cursor.depth = depth + 1

				return true
			}

			if (seekFirstIsoBox(cursor, path, level + 1, pos, at + size, at, depth + 1)) {
				return true
			}
		}
	}

	checkTruncated(cursor, at, end, depth)

	return false
}

/**
 * Finds a box by its path and returns a read cursor for that box. The function decodes no other box.
 *
 * The function treats the body of each box in the path as a list of boxes. It compares the type of each box with the path.
 * If a box of a type has no box at the rest of the path, the function searches the next box of that type.
 * So the result is the first cursor that `seekIsoBoxes` returns for the same input, if `seekIsoBoxes` does not throw.
 * In the cursor of the result, `start` is the first byte of the box header. `pos` is the first byte after the header, and `end` is the first byte after the box. `parent` is the first byte of the header of the parent box, or `undefined` for a box with no parent box.
 * For a `uuid` box, `pos` is the first byte of `usertype`.
 *
 * The function knows no box type. A box such as `meta` or `stsd` has fields before its child boxes.
 * For such a box, move `pos` past the fields, then call the function again with that cursor.
 * A `meta` box with the QuickTime layout has no fields before its child boxes.
 *
 * The search ends at the first box at the path, so the function does not read the boxes after that box.
 * With the `truncated` option `'throw'`, a truncated box after the result gives no error. To check every box of each list in the path, use `seekIsoBoxes`.
 *
 * @param data - The data, or a read cursor. The search starts at the position of a cursor, and the function does not move that cursor. The result keeps the readers map, the `int64` option, and the `truncated` option of a cursor.
 * @param path - The type of each box, from the outer box to the box to find. With an empty path, the result is a cursor at the position of the input. Each character of a type is one byte, so it must be U+00FF or below. The function does not check that rule, and the result is not defined for other characters.
 * @returns A new read cursor for the first box at the path. The result is `null` for a missing box. By default, the result is also `null` for a truncated box.
 *
 * @throws RangeError if a type in the path does not have 4 characters. The message has the type.
 * @throws RangeError if the cursor has the `truncated` option `'throw'` and the search reaches a truncated box. The message has the position of the box and the cause.
 *
 * @example
 * {@includeCode ../test/seekIsoBox.test.ts#example}
 *
 * @example
 * {@includeCode ../test/seekIsoBox.test.ts#cursor}
 *
 * @public
 */
export function seekIsoBox<V extends IsoInt64 = number>(
	data: IsoBoxReadCursor<V>,
	path: readonly IsoBoxType[],
): IsoBoxReadCursor<V> | null
/**
 * Finds a box by its path and returns a read cursor for that box. The function decodes no other box.
 *
 * @param data - The data.
 * @param path - The type of each box, from the outer box to the box to find.
 * @param config - The readers map, the `int64` option, and the `truncated` option of the result.
 * @returns A new read cursor for the first box at the path, or `null` for a missing box. By default, the result is also `null` for a truncated box.
 *
 * @public
 */
export function seekIsoBox<V extends IsoInt64 = number>(
	data: IsoBoxData,
	path: readonly IsoBoxType[],
	config?: IsoBoxReadConfig<V>,
): IsoBoxReadCursor<V> | null
export function seekIsoBox(
	data: IsoBoxData | IsoBoxReadCursor<IsoInt64>,
	path: readonly IsoBoxType[],
	config?: IsoBoxReadConfig<IsoInt64>,
): IsoBoxReadCursor<IsoInt64> | null {
	const cursor: IsoBoxReadCursorState =
		'pos' in data
			? createCursorAt(data, data.start, data.pos, data.end, data.parent)
			: createIsoBoxReadCursor(data, config)

	for (const type of path) {
		if (type.length !== 4) {
			throw new RangeError(`A four-character code must have 4 characters, received "${type}"`)
		}
	}

	const depth = cursor.depth || 0

	return !path.length ||
		seekFirstIsoBox(
			cursor,
			path,
			0,
			cursor.pos,
			cursor.end,
			depth ? cursor.start : undefined,
			depth,
		)
		? cursor
		: null
}
