import type { MediaSegmentSample } from './MediaSegmentSample.ts'

/**
 * A media segment, the input of `writeMediaSegment`.
 *
 * @public
 */
export type MediaSegment = {
	/** The `track_ID` of the `tfhd` box. An integer from 1 to 2^32 - 1. */
	trackId: number

	/** The `sequence_number` of the `mfhd` box. An integer from 0 to 2^32 - 1. */
	sequenceNumber: number

	/** The decode time of the first sample, in timescale units. An integer from 0 to 2^53 - 1. */
	baseMediaDecodeTime: number

	/** The size in bytes of the length field that the writer writes before each byte array of `data`. */
	nalUnitLengthSize?: 1 | 2 | 4

	/** The samples of the `trun` box and the `mdat` box, in order. */
	samples: readonly MediaSegmentSample[]
}
