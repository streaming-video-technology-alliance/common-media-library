import type { IsoBoxReadCursorState } from './cursor/IsoBoxReadCursorState.ts'
import { createIsoBoxReadCursor } from './createIsoBoxReadCursor.ts'
import type { IsoBoxData } from './IsoBoxData.ts'
import type { IsoBoxReadConfig } from './IsoBoxReadConfig.ts'
import type { IsoBoxReadCursor } from './IsoBoxReadCursor.ts'
import type { IsoBoxType } from './IsoBoxType.ts'
import type { IsoInt64 } from './IsoInt64.ts'
import { readIsoBoxSize } from './readIsoBoxSize.ts'

/**
 * Finds every box at a path and returns a read cursor for each box. The function decodes no box.
 *
 * The function treats the body of each box in the path as a list of boxes. It compares the type of each box with the path.
 * The function searches every box of each type in the path, not only the first one. The result has the boxes in the order of the data.
 * In each cursor of the result, `start` is the first byte of the box header. `pos` is the first byte after the header, and `end` is the first byte after the box.
 * For a `uuid` box, `pos` is the first byte of `usertype`.
 *
 * The search of a list of boxes stops before a truncated box. The search then continues after the box that has that list.
 *
 * The function knows no box type. A box such as `meta` or `stsd` has fields before its child boxes.
 * For such a box, move `pos` past the fields, then call the function again with that cursor.
 *
 * @param data - The data, or a read cursor. The search starts at the position of a cursor, and the function does not move that cursor. Each cursor of the result keeps the readers map and the `int64` option of a cursor.
 * @param path - The type of each box, from the outer box to the boxes to find. With an empty path, the result has one cursor at the position of the input.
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
	const { view, readers, int64 } = state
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

	const last = codes.length - 1

	if (last < 0) {
		result.push({ view, start: state.start, pos: state.pos, end: state.end, readers, int64 })
	} else {
		// The position and the end of the list of boxes at each level of the path
		const positions = [state.pos]
		const ends = [state.end]
		let level = 0

		while (level >= 0) {
			const at = positions[level]
			const size = readIsoBoxSize(view, at, ends[level])

			if (!size) {
				level--
				continue
			}

			positions[level] = at + size

			if (view.getUint32(at + 4) === codes[level]) {
				const pos = at + (view.getUint32(at) === 1 ? 16 : 8)

				if (level === last) {
					result.push({ view, start: at, pos, end: at + size, readers, int64 })
				} else {
					positions[++level] = pos
					ends[level] = at + size
				}
			}
		}
	}

	return result
}
