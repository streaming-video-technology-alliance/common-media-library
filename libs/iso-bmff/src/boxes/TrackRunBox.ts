import type { FullBox } from './FullBox.ts'
import type { TrackRunSample } from './TrackRunSample.ts'

/**
 * Track Run Box (`trun`).
 *
 * ISO/IEC 14496-12:2015 - 8.8.8
 *
 * Note: the 'trun' box has a direct relation to the 'tfhd' box for defaults.
 * These defaults are not set explicitly here, but are left to resolve for the user.
 * `resolveTrunSamples` resolves the defaults for each sample.
 *
 * The flags 0x000100 to 0x000800 select the fields of each sample record.
 * The constants `TRUN_SAMPLE_DURATION_PRESENT`, `TRUN_SAMPLE_SIZE_PRESENT`, `TRUN_SAMPLE_FLAGS_PRESENT`,
 * and `TRUN_SAMPLE_COMPOSITION_TIME_OFFSETS_PRESENT` name these flags.
 * A box with none of these flags has records of 0 bytes, as ISO/IEC 14496-12, clause 8.8.8.3 allows.
 * That box has `sampleCount` and no `samples`. Any other box has `samples` and no `sampleCount`.
 * The count of either form is `samples ? samples.length : sampleCount`.
 *
 * @public
 */
export type TrackRunBox = FullBox & {
	type: 'trun'
	/** The offset of the samples of the run from the base data offset of the track fragment. `TRUN_DATA_OFFSET_PRESENT` (0x000001) marks the field. */
	dataOffset?: number
	/** The flags of the first sample. `TRUN_FIRST_SAMPLE_FLAGS_PRESENT` (0x000004) marks the field. `decodeSampleFlags` returns the fields of the value. */
	firstSampleFlags?: number
} & (
		| {
				/** `undefined` for a box with `samples`. The number of samples is the length of `samples`. */
				sampleCount?: undefined
				/** One record for each sample, for a box with at least one of the flags 0x000100 to 0x000800. */
				samples: TrackRunSample[]
		  }
		| {
				/** The number of samples of a box with none of the flags 0x000100 to 0x000800. */
				sampleCount: number
				/** `undefined` for a box with `sampleCount`. Each sample takes its values from the defaults. */
				samples?: undefined
		  }
	)
