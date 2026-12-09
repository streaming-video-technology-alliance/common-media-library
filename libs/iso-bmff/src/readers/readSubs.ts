import type { SubSampleInformationBox } from '../boxes/SubSampleInformationBox.ts'
import type { IsoBoxReadCursor } from '../IsoBoxReadCursor.ts'
import type { IsoInt64 } from '../IsoInt64.ts'
import { readUint8 } from '../cursor/readUint8.ts'
import { readUint24 } from '../cursor/readUint24.ts'
import { readUint16 } from '../cursor/readUint16.ts'
import { readUint32 } from '../cursor/readUint32.ts'
import type { SubSampleInformationEntry } from '../boxes/SubSampleInformationEntry.ts'
import type { SubSampleInformationSubsample } from '../boxes/SubSampleInformationSubsample.ts'

/**
 * Read the `subs` box (`SubSampleInformationBox`).
 *
 * ISO/IEC 14496-12:2026 - 8.7.7
 *
 * The reader has the layout of version 0 and version 1 only.
 * A box of version 2 is a raw box in the result of `readIsoBoxes`.
 *
 * @param cursor - The read cursor at the first byte after the box header
 *
 * @returns The version 0 or version 1 form of `SubSampleInformationBox`, or `undefined` for a box version above 1
 *
 * @public
 */
export function readSubs(
	cursor: IsoBoxReadCursor<IsoInt64>,
): Extract<SubSampleInformationBox, { version: 0 | 1 }> | undefined {
	const version = readUint8(cursor)

	if (version > 1) {
		return
	}

	const flags = readUint24(cursor)
	const readSubsampleSize = version === 1 ? readUint32 : readUint16
	const entryCount = readUint32(cursor)
	const entries: SubSampleInformationEntry[] = []

	for (let i = 0; i < entryCount; i++) {
		const sampleDelta = readUint32(cursor)
		const subsampleCount = readUint16(cursor)
		const subsamples: SubSampleInformationSubsample[] = []

		for (let j = 0; j < subsampleCount; j++) {
			subsamples.push({
				subsampleSize: readSubsampleSize(cursor),
				subsamplePriority: readUint8(cursor),
				discardable: readUint8(cursor),
				codecSpecificParameters: readUint32(cursor),
			})
		}

		entries.push({ sampleDelta, subsamples })
	}

	return {
		type: 'subs',
		version: version as 0 | 1,
		flags,
		entries,
	}
}
