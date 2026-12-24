import type { MediaSegmentTrack } from './MediaSegmentTrack.ts'

/**
 * A media segment, the input of `writeMediaSegment`.
 *
 * @public
 */
export type MediaSegment = {
	/** The sequence number of the `mfhd` box, from 0 to 2^32 - 1. */
	sequenceNumber: number

	/**
	 * The track of the segment. The list has one track.
	 * For a segment in a variable, declare the type `MediaSegment`. If not, the compiler infers a list of any length.
	 */
	tracks: readonly [MediaSegmentTrack]

	/**
	 * The bytes of complete boxes, such as `styp`, `prft`, or `emsg`. The writer writes them before the `moof` box.
	 * An item can have more than one box. A box cannot have a `size` of 0.
	 */
	before?: readonly Uint8Array[]
}
