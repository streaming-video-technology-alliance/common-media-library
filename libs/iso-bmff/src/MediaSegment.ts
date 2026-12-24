import type { MediaSegmentTrack } from './MediaSegmentTrack.ts'

/**
 * A media segment, the input of `writeMediaSegment`.
 *
 * @public
 */
export type MediaSegment = {
	/** The sequence number of the `mfhd` box, from 0 to 2^32 - 1. */
	sequenceNumber: number

	/** The track of the segment. The list has one track. */
	tracks: readonly [MediaSegmentTrack]

	/**
	 * The bytes of complete boxes, such as `styp`, `prft`, or `emsg`. The writer writes them before the `moof` box.
	 * An item can have more than one box.
	 */
	before?: readonly Uint8Array[]
}
