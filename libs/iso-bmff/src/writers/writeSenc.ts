import type { SampleEncryptionBox } from '../boxes/SampleEncryptionBox.ts'
import type { IsoBoxWriteCursor } from '../IsoBoxWriteCursor.ts'
import { beginIsoFullBox } from '../beginIsoFullBox.ts'
import { writeBytes } from '../cursor/writeBytes.ts'
import { writeUint32 } from '../cursor/writeUint32.ts'
import { endIsoBox } from '../endIsoBox.ts'

/**
 * Write the `senc` box (`SampleEncryptionBox`).
 *
 * ISO/IEC 23001-7:2016 - 7.2
 *
 * `encodeSencSamples` creates the box from a list of samples.
 * The writer does not compare `sampleCount` with `data`.
 * The writer writes the layout of version 0 for every `version` and every `flags`. To write a box with another layout, pass a raw box to `writeIsoBoxes`.
 *
 * @param cursor - The write cursor
 * @param box - The `SampleEncryptionBox` fields to write
 *
 * @throws RangeError if a value of the box does not fit its field.
 *
 * @example
 * {@includeCode ../../test/writers/writeSenc.test.ts#example}
 *
 * @public
 */
export function writeSenc(cursor: IsoBoxWriteCursor, box: SampleEncryptionBox): void {
	const start = beginIsoFullBox(cursor, 'senc', box.version, box.flags)

	writeUint32(cursor, box.sampleCount)
	writeBytes(cursor, box.data)
	endIsoBox(cursor, start)
}
