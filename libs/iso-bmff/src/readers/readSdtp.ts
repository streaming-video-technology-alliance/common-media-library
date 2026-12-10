import type { SampleDependencyTypeBox } from '../boxes/SampleDependencyTypeBox.ts'
import type { IsoBoxReadCursor } from '../IsoBoxReadCursor.ts'
import type { IsoInt64 } from '../IsoInt64.ts'
import { readUint8 } from '../cursor/readUint8.ts'
import { readUint24 } from '../cursor/readUint24.ts'
import { readBytes } from '../cursor/readBytes.ts'

/**
 * Read the `sdtp` box (`SampleDependencyTypeBox`).
 *
 * @param cursor - The read cursor at the first byte after the box header
 *
 * @returns A parsed `SampleDependencyTypeBox`, or `undefined` for a box version other than 0
 *
 * @public
 */
export function readSdtp(cursor: IsoBoxReadCursor<IsoInt64>): SampleDependencyTypeBox | undefined {
	if (readUint8(cursor)) {
		return
	}

	return {
		type: 'sdtp',
		version: 0,
		flags: readUint24(cursor),
		sampleDependencyTable: readBytes(cursor, cursor.end - cursor.pos),
	}
}
