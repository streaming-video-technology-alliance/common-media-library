import type { IsoBoxWriteCursor } from '../IsoBoxWriteCursor.ts'
import type { SubSampleReferenceTableBox } from '../boxes/SubSampleReferenceTableBox.ts'
import { checkUint } from '../cursor/checkUint.ts'
import { beginIsoFullBox } from '../beginIsoFullBox.ts'
import { writeUint8 } from '../cursor/writeUint8.ts'
import { writeUint16 } from '../cursor/writeUint16.ts'
import { writeUint24 } from '../cursor/writeUint24.ts'
import { writeUint32 } from '../cursor/writeUint32.ts'
import { endIsoBox } from '../endIsoBox.ts'

/**
 * Write the `ssrt` box (`SubSampleReferenceTableBox`).
 *
 * ISO/IEC 14496-12:2026 - 8.7.10
 *
 * The writer writes the length of `entries` as the entry count.
 * The entry count has 7 bits if `isShortRef` is 1. The entry count has 15 bits if `isShortRef` is 0.
 * The writer writes `subsamplePriority` and `codecSpecificParameters` of an entry only if the field is not `undefined`.
 * The writer writes 0 in the reserved bits.
 *
 * @param cursor - The write cursor
 * @param box - The `SubSampleReferenceTableBox` fields to write
 *
 * @throws RangeError if a value of the box does not fit its field.
 * @throws RangeError if the box has more than 127 entries with an `isShortRef` of 1.
 * @throws RangeError if the box has more than 32767 entries.
 *
 * @example
 * {@includeCode ../../test/writers/writeSsrt.test.ts#example}
 *
 * @public
 */
export function writeSsrt(cursor: IsoBoxWriteCursor, box: SubSampleReferenceTableBox): void {
	const { entries } = box
	const fields = [writeUint8, writeUint16, writeUint24, writeUint32]
	const start = beginIsoFullBox(cursor, 'ssrt', box.version, box.flags)

	if (checkUint('isShortRef', box.isShortRef, 1)) {
		writeUint8(cursor, 0x80 | checkUint('ssrt entries.length', entries.length, 0x7f))
	} else {
		writeUint16(cursor, checkUint('ssrt entries.length', entries.length, 0x7fff))
	}

	for (const entry of entries) {
		const { subsamplePriority, codecSpecificParameters } = entry
		const cspLengthMinus1 = checkUint('cspLengthMinus1', entry.cspLengthMinus1, 3)

		writeUint8(
			cursor,
			(checkUint('discardable', entry.discardable, 1) << 7) |
				(subsamplePriority !== undefined ? 0x40 : 0) |
				(codecSpecificParameters !== undefined ? 0x20 : 0) |
				(cspLengthMinus1 << 3),
		)

		if (subsamplePriority !== undefined) {
			writeUint8(cursor, checkUint('subsamplePriority', subsamplePriority, 0xff))
		}

		if (codecSpecificParameters !== undefined) {
			checkUint(
				'codecSpecificParameters',
				codecSpecificParameters,
				0xffffffff >>> (24 - 8 * cspLengthMinus1),
			)

			fields[cspLengthMinus1](cursor, codecSpecificParameters)
		}
	}

	endIsoBox(cursor, start)
}
