import type { IsoBoxReadCursorState } from './cursor/IsoBoxReadCursorState.ts'
import { checkTruncated } from './cursor/checkTruncated.ts'
import { decodeFourCc } from './cursor/decodeFourCc.ts'
import { readListBoxSize } from './cursor/readListBoxSize.ts'
import type { IsoBoxReadCursor } from './IsoBoxReadCursor.ts'
import type { IsoInt64 } from './IsoInt64.ts'
import type { IsoRawBox } from './IsoRawBox.ts'
import type { ParsedIsoBox } from './ParsedIsoBox.ts'
import { CONTAINERS } from './utils/CONTAINERS.ts'

const CONTAINER_SET: ReadonlySet<string> = /* @__PURE__ */ new Set(CONTAINERS)

/**
 * Reads the boxes from the position of a cursor to its end.
 *
 * For each box, the function calls the reader of `cursor.readers` with the cursor at the first byte after the box header.
 * For a `uuid` box, the position is the first byte of `usertype`.
 * After the reader, the function moves the cursor to the end of the box, so a reader can stop before the end of its box.
 * A box with no reader and a type in `CONTAINERS` gets its child boxes in `boxes`. Any other box with no reader is a raw box.
 * A box is also a raw box if its reader returns `undefined`.
 * A built-in reader returns `undefined` for a box version that the syntax of the box does not define.
 * A reader of an audio sample entry returns `undefined` for an entry with a layout that ISO/IEC 14496-12 does not define.
 *
 * The function stops before a truncated box: the data ends inside the box, or the size is below the header size.
 * In the child list of a box, a box with `size` 0 is also a truncated box.
 * The position of the cursor is then the first byte of that box.
 * After an error, the position of the cursor is the first byte of the box that failed, and `start` and `end` do not change.
 *
 * In the cursor of a reader, `parent` is the first byte of the header of the box of this cursor. The value is `undefined` if this cursor is a new cursor, or a cursor that the package did not create.
 * After the function returns or throws, `parent` of this cursor has its value from before the call.
 *
 * @param cursor - The cursor at the first byte of the first box.
 * @param count - The maximum number of boxes. With no count, the function reads every box to `cursor.end`. With a count, the function does not read the bytes after the last box of the count.
 * @returns The boxes.
 *
 * @throws RangeError if `count` is negative or `NaN`.
 * @throws RangeError if the cursor has the `truncated` option `'throw'` and the function reaches a truncated box. The message has the position of the box and the cause.
 * @throws RangeError if a reader throws a `RangeError`.
 * @throws RangeError if a box is deeper than 128 levels. The message has the box type and the limit. The count of levels starts at the first box of the data, also for a cursor from `seekIsoBox`, `seekIsoBoxes`, or `iterateChildBoxes`.
 *
 * @example
 * {@includeCode ../test/readChildBoxes.test.ts#example}
 *
 * @public
 */
export function readChildBoxes<V extends IsoInt64 = number>(
	cursor: IsoBoxReadCursor<V>,
	count?: number,
): ParsedIsoBox<V>[] {
	const state = cursor as IsoBoxReadCursorState
	const { view, start, end, readers, parent } = state
	const depth = state.depth || 0
	const childParent = depth ? start : undefined
	const max = count ?? Infinity
	const boxes: ParsedIsoBox<V>[] = []

	if (!(max >= 0)) {
		throw new RangeError(`readChildBoxes: count must be 0 or more, received ${count}`)
	}

	while (boxes.length < max) {
		const boxStart = state.pos
		const size = readListBoxSize(view, boxStart, end, depth)

		if (!size) {
			checkTruncated(state, boxStart, end, depth)
			break
		}

		const boxEnd = boxStart + size
		const header = view.getUint32(boxStart) === 1 ? 16 : 8

		const type = decodeFourCc(view, boxStart + 4)
		const reader = readers?.[type] || readers?.[type.trim()] // url and urn boxes have a trailing space in their type field
		let box: ParsedIsoBox<V>

		try {
			if (depth >= 128) {
				throw new RangeError(`The box ${type} is deeper than the limit of 128 levels`)
			}

			state.pos = boxStart + header
			state.start = boxStart
			state.end = boxEnd
			state.parent = childParent
			state.depth = depth + 1

			box = reader?.(state, type) as ParsedIsoBox<V>

			if (!reader && CONTAINER_SET.has(type)) {
				box = { type, boxes: readChildBoxes(state) } as ParsedIsoBox<V>
			} else if (!box) {
				const bytes = new Uint8Array(view.buffer, view.byteOffset + boxStart, size)
				const raw: IsoRawBox = { type, bytes, headerSize: header }

				if (type === 'uuid') {
					raw.headerSize = header + 16
					raw.userType = bytes.subarray(header, header + 16)
				}

				box = raw
			}
		} finally {
			state.pos = boxStart
			state.start = start
			state.end = end
			state.parent = parent
			state.depth = depth
		}

		state.pos = boxEnd
		boxes.push(box)
	}

	return boxes
}
