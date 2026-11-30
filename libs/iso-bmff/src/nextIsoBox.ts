import { checkTruncated } from './cursor/checkTruncated.ts'
import { decodeFourCc } from './cursor/decodeFourCc.ts'
import type { IsoBoxReadCursor } from './IsoBoxReadCursor.ts'
import type { IsoBoxType } from './IsoBoxType.ts'
import type { IsoInt64 } from './IsoInt64.ts'
import { readIsoBoxSize } from './readIsoBoxSize.ts'

/**
 * Returns the type of the box at the position of a cursor, and moves the position to the first byte after that box.
 *
 * The function parses no content of the box. The bytes from the old position to the new position are the complete box.
 *
 * @param cursor - The cursor at the first byte of a box.
 * @returns The type of the box. The result is `null` at `cursor.end`. By default, the result is also `null` before a truncated box. With a `null` result, the position does not move.
 *
 * @throws RangeError if the cursor has the `truncated` option `'throw'` and the box is truncated. The position does not move. The message has the position of the box and the end of its list.
 *
 * @example
 * {@includeCode ../test/nextIsoBox.test.ts#example}
 *
 * @public
 */
export function nextIsoBox(cursor: IsoBoxReadCursor<IsoInt64>): IsoBoxType | null {
	const at = cursor.pos
	const size = readIsoBoxSize(cursor.view, at, cursor.end)

	if (!size) {
		checkTruncated(cursor, at, cursor.end)
		return null
	}

	cursor.pos = at + size

	return decodeFourCc(cursor.view, at + 4)
}
