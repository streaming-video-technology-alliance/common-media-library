import type { SampleAuxiliaryInformationSizesBox } from '../boxes/SampleAuxiliaryInformationSizesBox.ts'
import type { IsoBoxWriteCursor } from '../IsoBoxWriteCursor.ts'
import { beginIsoFullBox } from '../beginIsoFullBox.ts'
import { failRange } from '../cursor/failRange.ts'
import { writeFourCc } from '../cursor/writeFourCc.ts'
import { writeUint8 } from '../cursor/writeUint8.ts'
import { writeUint16 } from '../cursor/writeUint16.ts'
import { writeUint32 } from '../cursor/writeUint32.ts'
import { endIsoBox } from '../endIsoBox.ts'

/**
 * Write the `saiz` box (`SampleAuxiliaryInformationSizesBox`).
 *
 * ISO/IEC 14496-12:2026 - 8.7.8
 *
 * The writer writes `auxInfoType` and `auxInfoTypeParameter` only if `flags` has bit 0x000001.
 *
 * @param cursor - The write cursor
 * @param box - The `SampleAuxiliaryInformationSizesBox` fields to write
 *
 * @throws RangeError if a value of the box does not fit its field. A size above 255 needs version 1 or 2.
 *
 * @example
 * {@includeCode ../../test/writers/writeSaiz.test.ts#example}
 *
 * @public
 */
export function writeSaiz(
	cursor: IsoBoxWriteCursor,
	box: SampleAuxiliaryInformationSizesBox,
): void {
	const { version, defaultSampleInfoSize, sampleInfoSize } = box
	const writeSize = version === 2 ? writeUint32 : version === 1 ? writeUint16 : writeUint8
	const start = beginIsoFullBox(cursor, 'saiz', version, box.flags)

	if (box.flags & 1) {
		writeFourCc(cursor, box.auxInfoType as string)
		writeUint32(cursor, box.auxInfoTypeParameter as number)
	}

	writeSize(cursor, defaultSampleInfoSize)

	if (defaultSampleInfoSize !== 0) {
		writeUint32(cursor, box.sampleCount as number)
	} else {
		if (!sampleInfoSize) {
			failRange('sampleInfoSize', 'an array', sampleInfoSize)
		}

		writeUint32(cursor, sampleInfoSize.length)

		for (const size of sampleInfoSize) {
			writeSize(cursor, size)
		}
	}

	endIsoBox(cursor, start)
}
