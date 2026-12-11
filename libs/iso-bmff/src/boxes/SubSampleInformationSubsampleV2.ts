import type { SubSampleReferenceTableEntry } from './SubSampleReferenceTableEntry.ts'

/**
 * A sub-sample of an entry of a Sub-Sample Information Box (`subs`) of version 2.
 *
 * ISO/IEC 14496-12:2026 - 8.7.7
 *
 * A sub-sample has one of two forms.
 * The first form has `referenceIdx`, the index of an entry in `entries` of a `SubSampleReferenceTableBox` (`ssrt`).
 * The second form has the properties of the sub-sample.
 *
 * @public
 */
export type SubSampleInformationSubsampleV2 =
	| {
			subsampleSize: number
			referenceIdx: number
			discardable?: undefined
			cspLengthMinus1?: undefined
			subsamplePriority?: undefined
			codecSpecificParameters?: undefined
	  }
	| ({ subsampleSize: number; referenceIdx?: undefined } & SubSampleReferenceTableEntry)
