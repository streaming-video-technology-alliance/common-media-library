import type { FullBox } from './FullBox.ts'
import type { SubSampleInformationEntry } from './SubSampleInformationEntry.ts'
import type { SubSampleInformationSubsampleV2 } from './SubSampleInformationSubsampleV2.ts'

/**
 * Sub-Sample Information Box (`subs`).
 *
 * ISO/IEC 14496-12:2026 - 8.7.7
 *
 * The type is a union on `version`.
 * A box of version 0 or version 1 has four fields for each sub-sample.
 * A box of version 2 has `isSize16Bits`, `isShortRef`, and sub-samples of the type `SubSampleInformationSubsampleV2`.
 * Test `version` before a read of a field that only one form has.
 *
 * @public
 */
export type SubSampleInformationBox =
	| (FullBox<0 | 1> & {
			type: 'subs'
			entries: SubSampleInformationEntry[]
	  })
	| (FullBox<2> & {
			type: 'subs'
			/** A flag for the size of each `subsampleSize` in the box: 1 for 16 bits, 0 for 32 bits. */
			isSize16Bits: number
			/** A flag for the size of each `referenceIdx` in the box: 1 for 7 bits, 0 for 15 bits. */
			isShortRef: number
			entries: SubSampleInformationEntry<SubSampleInformationSubsampleV2>[]
	  })
