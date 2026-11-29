import type { IsoBoxReadCursorState } from './cursor/IsoBoxReadCursorState.ts'
import { createIsoBoxReadCursor } from './createIsoBoxReadCursor.ts'
import type { IsoBoxData } from './IsoBoxData.ts'
import type { IsoBoxReadConfig } from './IsoBoxReadConfig.ts'
import type { IsoBoxReadCursor } from './IsoBoxReadCursor.ts'
import type { IsoBoxType } from './IsoBoxType.ts'
import type { IsoInt64 } from './IsoInt64.ts'
import { readIsoBoxSize } from './readIsoBoxSize.ts'

// Moves the cursor to the first box at the path, from the list of boxes of one level
function seekFirstIsoBox(
	cursor: IsoBoxReadCursorState,
	path: readonly IsoBoxType[],
	level: number,
	at: number,
	end: number,
): boolean {
	const { view } = cursor
	const type = path[level]
	const code =
		((type.charCodeAt(0) << 24) |
			(type.charCodeAt(1) << 16) |
			(type.charCodeAt(2) << 8) |
			type.charCodeAt(3)) >>>
		0

	for (let size; (size = readIsoBoxSize(view, at, end)); at += size) {
		if (view.getUint32(at + 4) === code) {
			const pos = at + (view.getUint32(at) === 1 ? 16 : 8)

			if (level === path.length - 1) {
				cursor.start = at
				cursor.pos = pos
				cursor.end = at + size

				return true
			}

			if (seekFirstIsoBox(cursor, path, level + 1, pos, at + size)) {
				return true
			}
		}
	}

	return false
}

/**
 * Finds a box by its path and returns a read cursor for that box. The function decodes no other box.
 *
 * The function treats the body of each box in the path as a list of boxes. It compares the type of each box with the path.
 * If a box of a type has no box at the rest of the path, the function searches the next box of that type.
 * So the result is the first cursor that `seekIsoBoxes` returns for the same input.
 * In the cursor of the result, `start` is the first byte of the box header. `pos` is the first byte after the header, and `end` is the first byte after the box.
 * For a `uuid` box, `pos` is the first byte of `usertype`.
 *
 * The function knows no box type. A box such as `meta` or `stsd` has fields before its child boxes.
 * For such a box, move `pos` past the fields, then call the function again with that cursor.
 *
 * @param data - The data, or a read cursor. The search starts at the position of a cursor, and the function does not move that cursor. The result keeps the readers map and the `int64` option of a cursor.
 * @param path - The type of each box, from the outer box to the box to find. With an empty path, the result is a cursor at the position of the input. Each character of a type is one byte, so it must be U+00FF or below. The function does not check that rule, and the result is not defined for other characters.
 * @returns A new read cursor for the first box at the path. The result is `null` for a missing box and for a truncated box.
 *
 * @throws RangeError if a type in the path does not have 4 characters. The message has the type.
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
 * @param config - The readers map and the `int64` option of the result.
 * @returns A new read cursor for the first box at the path, or `null` for a missing box and for a truncated box.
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
			? {
					view: data.view,
					start: data.start,
					pos: data.pos,
					end: data.end,
					readers: data.readers,
					int64: data.int64,
				}
			: createIsoBoxReadCursor(data, config)

	if ((data as IsoBoxReadCursorState).depth) {
		cursor.depth = (data as IsoBoxReadCursorState).depth
	}

	for (const type of path) {
		if (type.length !== 4) {
			throw new RangeError(`A four-character code must have 4 characters, received "${type}"`)
		}
	}

	return !path.length || seekFirstIsoBox(cursor, path, 0, cursor.pos, cursor.end) ? cursor : null
}
