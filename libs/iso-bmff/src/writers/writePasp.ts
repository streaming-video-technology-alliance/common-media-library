import type { PixelAspectRatioBox } from '../boxes/PixelAspectRatioBox.ts'
import type { IsoBoxWriteCursor } from '../IsoBoxWriteCursor.ts'
import { beginIsoBox } from '../beginIsoBox.ts'
import { checkInteger } from '../cursor/checkInteger.ts'
import { writeUint32 } from '../cursor/writeUint32.ts'
import { endIsoBox } from '../endIsoBox.ts'

/**
 * Write the `pasp` box (`PixelAspectRatioBox`).
 *
 * ISO/IEC 14496-12:2026 - 12.1.4
 *
 * @param cursor - The write cursor
 * @param box - The `PixelAspectRatioBox` fields to write
 *
 * @throws RangeError if `hSpacing` or `vSpacing` is not an integer from 1 to 2^32 - 1.
 *
 * @example
 * {@includeCode ../../test/writers/writePasp.test.ts#example}
 *
 * @public
 */
export function writePasp(cursor: IsoBoxWriteCursor, box: PixelAspectRatioBox): void {
	const start = beginIsoBox(cursor, 'pasp')

	writeUint32(cursor, checkInteger('hSpacing', box.hSpacing, 1, 0xffffffff))
	writeUint32(cursor, checkInteger('vSpacing', box.vSpacing, 1, 0xffffffff))

	endIsoBox(cursor, start)
}
