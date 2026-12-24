import type { SampleEncryptionSubsample } from './boxes/SampleEncryptionSubsample.ts'

/**
 * One sample of a `MediaSegmentTrack`.
 *
 * A sample has `data` or `nalUnits`, and not both. A sample has `sync` or `flags`, and not both.
 *
 * @public
 */
export type MediaSegmentSample = {
	/** The duration in the timescale of the track, from 1 to 2^32 - 1. Only the last sample of a segment can have 0. */
	duration: number

	/**
	 * The composition time minus the decode time, from -2^31 to 2^31 - 1. The default is 0.
	 * With a `trunVersion` of 0, the range is 0 to 2^32 - 1. Each sample of a segment has its own composition time.
	 */
	compositionTimeOffset?: number

	/** The initialization vector of a protected sample: 8 or 16 bytes. */
	initializationVector?: Uint8Array

	/**
	 * The clear and the protected byte ranges of a protected sample, in the order of the bytes.
	 * The sum of the byte counts is the size of the sample. A subsample has more than 0 bytes in total.
	 * A list has 1 to 42 subsamples. The limit is 40 with an initialization vector of 8 bytes, and 39 with one of 16 bytes.
	 */
	subsamples?: readonly SampleEncryptionSubsample[]
} & (
	| {
			/** The bytes of the sample. The writer copies them as they are. */
			data: Uint8Array
			nalUnits?: undefined
	  }
	| {
			/** The NAL units of the sample, with no length field. The writer writes a length of 4 bytes before each one. */
			nalUnits: readonly Uint8Array[]
			data?: undefined
	  }
) &
	(
		| {
				/** `false` for a sample that is not a sync sample. The default is `true`. */
				sync?: boolean
				flags?: undefined
		  }
		| {
				/** The 32 bits of the sample flags. `encodeSampleFlags` returns the number. */
				flags: number
				sync?: undefined
		  }
	)
