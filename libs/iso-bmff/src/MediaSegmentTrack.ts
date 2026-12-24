import type { MediaSegmentSample } from './MediaSegmentSample.ts'
import type { TrackRunSampleDefaults } from './utils/resolveTrunSamples.ts'

/**
 * The track of a `MediaSegment`.
 *
 * @public
 */
export type MediaSegmentTrack = {
	/** The ID of the track, from 1 to 2^32 - 1. */
	trackId: number

	/** The decode time of the first sample, in the timescale of the track. A `number` is at most 2^53 - 1, and a `bigint` is at most 2^64 - 1. */
	baseMediaDecodeTime: number | bigint

	/** The samples, in decode order. An empty list is valid. */
	samples: readonly MediaSegmentSample[]

	/** The defaults of the `trex` box of the track. The writer writes no field in `tfhd` for an equal value. The default of each value is 0. */
	defaults?: TrackRunSampleDefaults

	/** The version of the `trun` box. The default is 1. Version 0 holds no negative composition offset. */
	trunVersion?: 0 | 1
}
