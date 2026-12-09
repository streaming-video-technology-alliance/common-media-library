import type { SubSampleReferenceTableEntry } from './SubSampleReferenceTableEntry.ts'

/**
 * A sub-sample of an entry of a version 2 Sub-Sample Information Box (`subs`).
 *
 * A sub-sample has one of two forms.
 * The first form has `referenceIdx`, the index of an entry in the Sub-Sample Reference Table Box (`ssrt`).
 * The second form has the properties of the sub-sample.
 *
 * ISO/IEC 14496-12:2026 - 8.7.7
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
