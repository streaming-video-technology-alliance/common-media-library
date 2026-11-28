import type { FullBox } from './FullBox.ts'

/**
 * Sample Size Box (`stsz`).
 *
 * ISO/IEC 14496-12:2015 - 8.7.3
 *
 * A box with a `sampleSize` of 0 has `entrySize` and no `sampleCount`. Any other box has `sampleCount` and no `entrySize`.
 * The count of either form is `entrySize ? entrySize.length : sampleCount`.
 *
 * @public
 */
export type SampleSizeBox = FullBox & {
	type: 'stsz'
	sampleSize: number
} & (
		| {
				/** `undefined` for a box with `entrySize`. The number of samples is the length of `entrySize`. */
				sampleCount?: undefined
				/** The size of each sample, for a box with a `sampleSize` of 0. */
				entrySize: number[]
		  }
		| {
				/** The number of samples of a box with a `sampleSize` above 0. */
				sampleCount: number
				/** `undefined` for a box with `sampleCount`. Every sample has the size `sampleSize`. */
				entrySize?: undefined
		  }
	)
