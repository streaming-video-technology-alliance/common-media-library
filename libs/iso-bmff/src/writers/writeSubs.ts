import type { IsoBoxWriteCursor } from '../IsoBoxWriteCursor.ts'
import type { SubSampleInformationBox } from '../boxes/SubSampleInformationBox.ts'
import { checkUint } from '../cursor/checkUint.ts'
import { beginIsoFullBox } from '../beginIsoFullBox.ts'
import { writeUint8 } from '../cursor/writeUint8.ts'
import { writeUint16 } from '../cursor/writeUint16.ts'
import { writeUint24 } from '../cursor/writeUint24.ts'
import { writeUint32 } from '../cursor/writeUint32.ts'
import { endIsoBox } from '../endIsoBox.ts'

/**
 * Write the `subs` box (`SubSampleInformationBox`).
 *
 * ISO/IEC 14496-12:2026 - 8.7.7
 *
 * For a box object of version 2, a sub-sample with `referenceIdx` writes only the size and the index.
 * Each other sub-sample writes `subsamplePriority` and `codecSpecificParameters` only if the field is not `undefined`.
 * The writer writes 0 in the reserved bits.
 *
 * @param cursor - The write cursor
 * @param box - The `SubSampleInformationBox` fields to write
 *
 * @throws RangeError if a value of the box does not fit its field.
 * @throws RangeError if an entry has more than 65535 subsamples.
 *
 * @public
 */
export function writeSubs(cursor: IsoBoxWriteCursor, box: SubSampleInformationBox): void {
	const start = beginIsoFullBox(cursor, 'subs', box.version, box.flags)

	writeUint32(cursor, box.entries.length)

	if (box.version === 2) {
		const { isSize16Bits, isShortRef } = box
		const writeSubsampleSize = isSize16Bits ? writeUint16 : writeUint32
		const fields = [writeUint8, writeUint16, writeUint24, writeUint32]

		writeUint8(
			cursor,
			(checkUint('isSize16Bits', isSize16Bits, 1) << 7) |
				(checkUint('isShortRef', isShortRef, 1) << 6),
		)

		for (const { sampleDelta, subsamples } of box.entries) {
			checkUint('subs subsamples.length', subsamples.length, 0xffff)

			writeUint32(cursor, sampleDelta)
			writeUint16(cursor, subsamples.length)

			for (const subsample of subsamples) {
				const { referenceIdx, subsamplePriority, codecSpecificParameters } = subsample

				writeSubsampleSize(cursor, subsample.subsampleSize)

				if (referenceIdx !== undefined) {
					if (isShortRef) {
						writeUint8(cursor, 0x80 | checkUint('referenceIdx', referenceIdx, 0x7f))
					} else {
						writeUint16(cursor, 0x8000 | checkUint('referenceIdx', referenceIdx, 0x7fff))
					}

					continue
				}

				const cspLengthMinus1 = checkUint('cspLengthMinus1', subsample.cspLengthMinus1, 3)

				writeUint8(
					cursor,
					(checkUint('discardable', subsample.discardable, 1) << 6) |
						(subsamplePriority !== undefined ? 0x20 : 0) |
						(codecSpecificParameters !== undefined ? 0x10 : 0) |
						(cspLengthMinus1 << 2),
				)

				if (subsamplePriority !== undefined) {
					writeUint8(cursor, checkUint('subsamplePriority', subsamplePriority, 0xff))
				}

				if (codecSpecificParameters !== undefined) {
					fields[cspLengthMinus1](
						cursor,
						checkUint(
							'codecSpecificParameters',
							codecSpecificParameters,
							0xffffffff >>> (24 - 8 * cspLengthMinus1),
						),
					)
				}
			}
		}
	} else {
		const writeSubsampleSize = box.version === 1 ? writeUint32 : writeUint16

		for (const { sampleDelta, subsamples } of box.entries) {
			checkUint('subs subsamples.length', subsamples.length, 0xffff)

			writeUint32(cursor, sampleDelta)
			writeUint16(cursor, subsamples.length)

			for (const subsample of subsamples) {
				writeSubsampleSize(cursor, subsample.subsampleSize)
				writeUint8(cursor, checkUint('subsamplePriority', subsample.subsamplePriority, 0xff))
				writeUint8(cursor, subsample.discardable)
				writeUint32(cursor, subsample.codecSpecificParameters)
			}
		}
	}

	endIsoBox(cursor, start)
}
