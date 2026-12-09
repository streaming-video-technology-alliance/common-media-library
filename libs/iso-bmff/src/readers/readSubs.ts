import type { SubSampleInformationBox } from '../boxes/SubSampleInformationBox.ts'
import type { IsoBoxReadCursor } from '../IsoBoxReadCursor.ts'
import type { IsoInt64 } from '../IsoInt64.ts'
import { readUint8 } from '../cursor/readUint8.ts'
import { readUint24 } from '../cursor/readUint24.ts'
import { readUint16 } from '../cursor/readUint16.ts'
import { readUint32 } from '../cursor/readUint32.ts'
import type { SubSampleInformationEntry } from '../boxes/SubSampleInformationEntry.ts'
import type { SubSampleInformationSubsample } from '../boxes/SubSampleInformationSubsample.ts'
import type { SubSampleInformationSubsampleV2 } from '../boxes/SubSampleInformationSubsampleV2.ts'

/**
 * Read the `subs` box (`SubSampleInformationBox`).
 *
 * ISO/IEC 14496-12:2026 - 8.7.7
 *
 * The result is a union on `version`.
 * A sub-sample of a version 2 box has every key of `SubSampleInformationSubsampleV2`. A field that the box does not have is `undefined`.
 * The reader does not return the reserved bits of a version 2 box.
 *
 * @param cursor - The read cursor at the first byte after the box header
 *
 * @returns A parsed `SubSampleInformationBox`, or `undefined` for a box version above 2
 *
 * @public
 */
export function readSubs(cursor: IsoBoxReadCursor<IsoInt64>): SubSampleInformationBox | undefined {
	const version = readUint8(cursor)

	if (version > 2) {
		return
	}

	const flags = readUint24(cursor)
	const entryCount = readUint32(cursor)

	if (version === 2) {
		const sizes = readUint8(cursor)
		const isSize16Bits = sizes >> 7
		const isShortRef = (sizes >> 6) & 1
		const readSubsampleSize = isSize16Bits ? readUint16 : readUint32
		const entries: SubSampleInformationEntry<SubSampleInformationSubsampleV2>[] = []

		for (let i = 0; i < entryCount; i++) {
			const sampleDelta = readUint32(cursor)
			const subsampleCount = readUint16(cursor)
			const subsamples: SubSampleInformationSubsampleV2[] = []

			for (let j = 0; j < subsampleCount; j++) {
				const subsampleSize = readSubsampleSize(cursor)
				const bits = readUint8(cursor)

				if (bits & 0x80) {
					subsamples.push({
						subsampleSize,
						referenceIdx: isShortRef ? bits & 0x7f : ((bits & 0x7f) << 8) | readUint8(cursor),
						discardable: undefined,
						cspLengthMinus1: undefined,
						subsamplePriority: undefined,
						codecSpecificParameters: undefined,
					})
					continue
				}

				const cspLengthMinus1 = (bits >> 2) & 3
				const subsamplePriority = bits & 0x20 ? readUint8(cursor) : undefined
				let codecSpecificParameters: number | undefined

				if (bits & 0x10) {
					codecSpecificParameters = 0

					for (let k = 0; k <= cspLengthMinus1; k++) {
						codecSpecificParameters = codecSpecificParameters * 256 + readUint8(cursor)
					}
				}

				subsamples.push({
					subsampleSize,
					referenceIdx: undefined,
					discardable: bits >> 6,
					cspLengthMinus1,
					subsamplePriority,
					codecSpecificParameters,
				})
			}

			entries.push({ sampleDelta, subsamples })
		}

		return { type: 'subs', version, flags, isSize16Bits, isShortRef, entries }
	}

	const readSubsampleSize = version === 1 ? readUint32 : readUint16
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
