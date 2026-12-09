import type { FullBox } from './FullBox.ts'
import type { SubSampleInformationEntry } from './SubSampleInformationEntry.ts'
import type { SubSampleInformationSubsampleV2 } from './SubSampleInformationSubsampleV2.ts'

/**
 * Subsample Information Box (`subs`).
 *
 * The type is a union on `version`.
 * A box of version 0 or version 1 has four fields for each sub-sample.
 * A box of version 2 has `isSize16Bits`, `isShortRef`, and sub-samples of the type `SubSampleInformationSubsampleV2`.
 * Test `version` before a read of a field that only one form has.
 *
 * No reader returns the version 2 form: `readSubs` returns `undefined` for a version 2 box.
 * `writeSubs` throws a `RangeError` for a box object of version 2.
 *
 * ISO/IEC 14496-12:2026 - 8.7.7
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
			/** The value 1 selects 16 bits for each `subsampleSize` in the box, and the value 0 selects 32 bits. */
			isSize16Bits: number
			/** The value 1 selects 7 bits for each `referenceIdx` in the box, and the value 0 selects 15 bits. */
			isShortRef: number
			entries: SubSampleInformationEntry<SubSampleInformationSubsampleV2>[]
	  })
