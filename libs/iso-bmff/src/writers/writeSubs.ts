import type { IsoBoxWriteCursor } from '../IsoBoxWriteCursor.ts'
import type { SubSampleInformationBox } from '../boxes/SubSampleInformationBox.ts'
import { checkUint } from '../cursor/checkUint.ts'
import { beginIsoFullBox } from '../beginIsoFullBox.ts'
import { writeUint8 } from '../cursor/writeUint8.ts'
import { writeUint16 } from '../cursor/writeUint16.ts'
import { writeUint32 } from '../cursor/writeUint32.ts'
import { endIsoBox } from '../endIsoBox.ts'

/**
 * Write the `subs` box (`SubSampleInformationBox`).
 *
 * ISO/IEC 14496-12:2026 - 8.7.7
 *
 * The writer has the layout of version 0 and version 1 only.
 *
 * @param cursor - The write cursor
 * @param box - The `SubSampleInformationBox` fields to write
 *
 * @throws RangeError if the box object has version 2.
 * @throws RangeError if a value of the box does not fit its field.
 * @throws RangeError if an entry has more than 65535 subsamples.
 *
 * @public
 */
export function writeSubs(cursor: IsoBoxWriteCursor, box: SubSampleInformationBox): void {
	if (box.version === 2) {
		throw new RangeError('writeSubs: no layout for version 2')
	}

	const start = beginIsoFullBox(cursor, 'subs', box.version, box.flags)
	const writeSubsampleSize = box.version === 1 ? writeUint32 : writeUint16

	writeUint32(cursor, box.entries.length)

	for (const { sampleDelta, subsamples } of box.entries) {
		checkUint('subs subsamples.length', subsamples.length, 0xffff)

		writeUint32(cursor, sampleDelta)
		writeUint16(cursor, subsamples.length)

		for (const subsample of subsamples) {
			writeSubsampleSize(cursor, subsample.subsampleSize)
			writeUint8(cursor, subsample.subsamplePriority)
			writeUint8(cursor, subsample.discardable)
			writeUint32(cursor, subsample.codecSpecificParameters)
		}
	}

	endIsoBox(cursor, start)
}
