import type { FullBox } from './FullBox.ts'

/**
 * Sample Auxiliary Information Sizes Box (`saiz`).
 *
 * ISO/IEC 14496-12:2026 - 8.7.8
 *
 * A box with a `defaultSampleInfoSize` of 0 has `sampleInfoSize` and no `sampleCount`. Any other box has `sampleCount` and no `sampleInfoSize`.
 * A size has 8 bits in version 0, 16 bits in version 1, and 32 bits in version 2.
 *
 * @public
 */
export type SampleAuxiliaryInformationSizesBox = FullBox & {
	type: 'saiz'

	/** The four-character code of the auxiliary information, such as `cenc`. The box has the field if `flags` has bit 0x000001. */
	auxInfoType?: string

	/** The stream of the auxiliary information. The box has the field if `flags` has bit 0x000001. */
	auxInfoTypeParameter?: number

	/** The size in bytes of the information of every sample, or 0 for a size for each sample. */
	defaultSampleInfoSize: number
} & (
		| {
				/** `undefined` for a box with `sampleInfoSize`. The number of samples is the length of `sampleInfoSize`. */
				sampleCount?: undefined
				/** The size in bytes of the information of each sample, for a box with a `defaultSampleInfoSize` of 0. */
				sampleInfoSize: number[]
		  }
		| {
				/** The number of samples of a box with a `defaultSampleInfoSize` above 0. */
				sampleCount: number
				/** `undefined` for a box with `sampleCount`. */
				sampleInfoSize?: undefined
		  }
	)
