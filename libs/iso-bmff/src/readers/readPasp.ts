import type { PixelAspectRatioBox } from '../boxes/PixelAspectRatioBox.ts'
import type { IsoBoxReadCursor } from '../IsoBoxReadCursor.ts'
import type { IsoInt64 } from '../IsoInt64.ts'
import { readUint32 } from '../cursor/readUint32.ts'

/**
 * Read the `pasp` box (`PixelAspectRatioBox`).
 *
 * ISO/IEC 14496-12:2026 - 12.1.4
 *
 * The reader accepts a value of 0, which the standard does not permit. `writePasp` throws for that value.
 *
 * @param cursor - The read cursor at the first byte after the box header
 *
 * @returns A parsed `PixelAspectRatioBox`
 *
 * @example
 * {@includeCode ../../test/readers/readPasp.test.ts#example}
 *
 * @public
 */
export function readPasp(cursor: IsoBoxReadCursor<IsoInt64>): PixelAspectRatioBox {
	return { type: 'pasp', hSpacing: readUint32(cursor), vSpacing: readUint32(cursor) }
}
