import type { SubSampleReferenceTableBox } from '../boxes/SubSampleReferenceTableBox.ts'
import type { SubSampleReferenceTableEntry } from '../boxes/SubSampleReferenceTableEntry.ts'
import type { IsoBoxReadCursor } from '../IsoBoxReadCursor.ts'
import type { IsoInt64 } from '../IsoInt64.ts'
import { readUint8 } from '../cursor/readUint8.ts'
import { readUint16 } from '../cursor/readUint16.ts'
import { readUint24 } from '../cursor/readUint24.ts'
import { readUint32 } from '../cursor/readUint32.ts'

/**
 * Read the `ssrt` box (`SubSampleReferenceTableBox`).
 *
 * ISO/IEC 14496-12:2026 - 8.7.10
 *
 * An entry has every key of `SubSampleReferenceTableEntry`. A field that the box does not have is `undefined`.
 * The reader does not return the reserved bits.
 *
 * @param cursor - The read cursor at the first byte after the box header
 *
 * @returns A parsed `SubSampleReferenceTableBox`, or `undefined` for a box version other than 0
 *
 * @example
 * {@includeCode ../../test/readers/readSsrt.test.ts#example}
 *
 * @public
 */
export function readSsrt(
	cursor: IsoBoxReadCursor<IsoInt64>,
): SubSampleReferenceTableBox | undefined {
	if (readUint8(cursor)) {
		return
	}

	const flags = readUint24(cursor)
	const count = readUint8(cursor)
	const isShortRef = count >> 7
	const entryCount = isShortRef ? count & 0x7f : (count << 8) | readUint8(cursor)
	const fields = [readUint8, readUint16, readUint24, readUint32]
	const entries: SubSampleReferenceTableEntry[] = []

	for (let i = 0; i < entryCount; i++) {
		const bits = readUint8(cursor)
		const cspLengthMinus1 = (bits >> 3) & 3
		const subsamplePriority = bits & 0x40 ? readUint8(cursor) : undefined
		const codecSpecificParameters = bits & 0x20 ? fields[cspLengthMinus1](cursor) : undefined

		entries.push({
			discardable: bits >> 7,
			cspLengthMinus1,
			subsamplePriority,
			codecSpecificParameters,
		})
	}

	return { type: 'ssrt', version: 0, flags, isShortRef, entries }
}
