import type { InitSegmentTrack } from './InitSegmentTrack.ts'
import type { IsoBoxStreamable } from './IsoBoxStreamable.ts'

/**
 * An initialization segment, the input of `writeInitSegment`.
 *
 * @public
 */
export type InitSegment = {
	/** The tracks, in the order of the `trak` boxes. The list has one track or more. */
	tracks: readonly InitSegmentTrack[]

	/** Boxes that the writer writes after the `mvex` box, such as `pssh`. */
	boxes?: readonly IsoBoxStreamable[]
}
