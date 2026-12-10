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
 * The reader returns `undefined` for a box with that layout: the body has 8 bytes or more, and bytes 4 to 7 of the body are `hdlr`.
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
	const { view, pos, end } = cursor

	// QuickTime File Format: the meta atom has no version and flags, so its first child, hdlr, starts the body.
	if (end - pos >= 8 && view.getUint32(pos + 4) === 0x68646c72) {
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
