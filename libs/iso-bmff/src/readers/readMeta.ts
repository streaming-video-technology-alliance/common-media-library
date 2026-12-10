import type { MetaBox } from '../boxes/MetaBox.ts'
import type { IsoBoxReadCursor } from '../IsoBoxReadCursor.ts'
import { readUint24 } from '../cursor/readUint24.ts'
import { readUint8 } from '../cursor/readUint8.ts'
import { readChildBoxes } from '../readChildBoxes.ts'
import type { IsoInt64 } from '../IsoInt64.ts'

/**
 * Read the `meta` box (`MetaBox`).
 *
 * The QuickTime file format defines a `meta` box with no `version` and `flags`. The package reads no vendor format.
 * The reader returns `undefined` for a box with that layout, and does not move the cursor.
 * `readIsoBoxes` and `readChildBoxes` then return a raw box.
 *
 * The reader finds that layout in a body with 8 bytes or more, with two conditions.
 * The first 4 bytes of the body are not 0. The next 4 bytes are not the size of a child box that fits in the body.
 *
 * The 64-bit integer fields of the child boxes have the type that the `int64` function of the cursor returns.
 * With no option, they are numbers.
 *
 * @param cursor - The read cursor at the first byte after the box header
 *
 * @returns A parsed `MetaBox`, or `undefined` for a box version other than 0 and for a box with the QuickTime layout
 *
 * @example
 * {@includeCode ../../test/readers/readMeta.test.ts#example}
 *
 * @public
 */
export function readMeta<V extends IsoInt64>(cursor: IsoBoxReadCursor<V>): MetaBox<V> | undefined {
	const { view, pos } = cursor
	const size = cursor.end - pos

	// QuickTime File Format: the meta box has no version and flags, so the size and the type of the first child box start the body.
	if (size >= 8 && view.getUint32(pos) && view.getUint32(pos + 4) > size - 4) {
		return
	}

	if (readUint8(cursor)) {
		return
	}

	return {
		type: 'meta',
		version: 0,
		flags: readUint24(cursor),
		boxes: readChildBoxes(cursor),
	}
}
