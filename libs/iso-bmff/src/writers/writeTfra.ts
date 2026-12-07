import type { IsoBoxWriteCursor } from '../IsoBoxWriteCursor.ts'
import type { TrackFragmentRandomAccessBox } from '../boxes/TrackFragmentRandomAccessBox.ts'
import type { IsoInt64 } from '../IsoInt64.ts'
import { beginIsoFullBox } from '../beginIsoFullBox.ts'
import { writeUint8 } from '../cursor/writeUint8.ts'
import { writeUint16 } from '../cursor/writeUint16.ts'
import { writeUint24 } from '../cursor/writeUint24.ts'
import { writeUint32 } from '../cursor/writeUint32.ts'
import { writeWideUint } from '../cursor/writeWideUint.ts'
import { endIsoBox } from '../endIsoBox.ts'
import { checkUint } from '../cursor/checkUint.ts'

/**
 * Write the `tfra` box (`TrackFragmentRandomAccessBox`).
 *
 * ISO/IEC 14496-12:2015 - 8.8.10
 *
 * Each 64-bit integer field of the box is a `number` or a `bigint`.
 * The writer throws a `RangeError` for a `bigint` that does not fit the field.
 *
 * @param cursor - The write cursor
 * @param box - The `TrackFragmentRandomAccessBox` fields to write
 *
 * @throws RangeError if a value of the box does not fit its field.
 *
 * @public
 */
export function writeTfra(
	cursor: IsoBoxWriteCursor,
	box: TrackFragmentRandomAccessBox<IsoInt64>,
): void {
	const traf = checkUint('lengthSizeOfTrafNum', box.lengthSizeOfTrafNum, 3)
	const trun = checkUint('lengthSizeOfTrunNum', box.lengthSizeOfTrunNum, 3)
	const sample = checkUint('lengthSizeOfSampleNum', box.lengthSizeOfSampleNum, 3)
	const size = box.version === 1 ? 8 : 4
	const start = beginIsoFullBox(cursor, 'tfra', box.version, box.flags)

	const fields = [writeUint8, writeUint16, writeUint24, writeUint32]
	const writeTrafNumber = fields[traf]
	const writeTrunNumber = fields[trun]
	const writeSampleNumber = fields[sample]

	writeUint32(cursor, box.trackId)
	writeUint32(cursor, (traf << 4) | (trun << 2) | sample)
	writeUint32(cursor, box.entries.length)

	for (const entry of box.entries) {
		writeWideUint(cursor, entry.time, size)
		writeWideUint(cursor, entry.moofOffset, size)
		writeTrafNumber(cursor, entry.trafNumber)
		writeTrunNumber(cursor, entry.trunNumber)
		writeSampleNumber(cursor, entry.sampleNumber)
	}

	endIsoBox(cursor, start)
}
