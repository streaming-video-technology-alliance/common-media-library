import type { IsoBoxReadCursorState } from './cursor/IsoBoxReadCursorState.ts'
import { checkTruncated } from './cursor/checkTruncated.ts'
import { createCursorAt } from './cursor/createCursorAt.ts'
import { decodeFourCc } from './cursor/decodeFourCc.ts'
import { readListBoxSize } from './cursor/readListBoxSize.ts'
import type { IsoBoxReadCursor } from './IsoBoxReadCursor.ts'
import type { IsoBoxType } from './IsoBoxType.ts'
import type { IsoInt64 } from './IsoInt64.ts'

function* iterate<V extends IsoInt64>(
	state: IsoBoxReadCursorState,
	at: number,
	end: number,
	parent: number | undefined,
	depth: number,
): Generator<readonly [type: IsoBoxType, cursor: IsoBoxReadCursor<V>], void, undefined> {
	const { view } = state

	for (;;) {
		const size = readListBoxSize(view, at, end, depth)

		if (!size) {
			checkTruncated(state, at, end, depth)
			return
		}

		const pos = at + (view.getUint32(at) === 1 ? 16 : 8)
		const child = createCursorAt(state, at, pos, at + size, parent, depth + 1)

		yield [decodeFourCc(view, at + 4), child as IsoBoxReadCursor<V>]

		at += size
	}
}

/**
 * Iterates over the boxes from the position of a cursor to its end, and yields a read cursor for each box.
 *
 * The function parses no content of a box. For each box, the result has the type of the box and a new cursor for that box.
 * In that cursor, `start` is the first byte of the box header, `pos` is the first byte after the header, and `end` is the first byte after the box. `parent` is the first byte of the header of the parent box, or `undefined` for a box with no parent box.
 * For a `uuid` box, `pos` is the first byte of `usertype`. The cursor has the readers map, the `int64` option, and the `truncated` option of the input.
 *
 * The function reads `pos` and `end` of the input cursor when it is called, and does not move the input cursor.
 * A later move of the input cursor does not change the iteration. Each cursor of the result is independent, so a move of one cursor moves no other.
 * The iteration stops before a truncated box: the data ends inside the box, or the size is below the header size.
 * In the child list of a box, a box with `size` 0 is also a truncated box.
 * The `end` of the last cursor is then the first byte of that box.
 *
 * Use the function to read some boxes of a list, to read the position of a box, or to read a box that `seekIsoBox` does not find, such as the second `traf` box of a `moof` box.
 * `readChildBoxes` reads every box of the list. `nextIsoBox` steps over one box and creates no cursor.
 *
 * @param cursor - The cursor at the first byte of the first box.
 * @returns An iterator of the type and the cursor of each box.
 *
 * @throws RangeError from `next()` if the input cursor has the `truncated` option `'throw'` and the iteration reaches a truncated box. The message has the position of the box and the cause.
 *
 * @example
 * {@includeCode ../test/iterateChildBoxes.test.ts#example}
 *
 * @public
 */
export function iterateChildBoxes<V extends IsoInt64 = number>(
	cursor: IsoBoxReadCursor<V>,
): Generator<readonly [type: IsoBoxType, cursor: IsoBoxReadCursor<V>], void, undefined> {
	const state = cursor as IsoBoxReadCursorState

	const depth = state.depth || 0

	return iterate(state, state.pos, state.end, depth ? state.start : undefined, depth)
}
