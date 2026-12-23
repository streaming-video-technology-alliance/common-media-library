import type { IsoInt64 } from '../IsoInt64.ts'

/**
 * Track fragment random access entry
 *
 * @public
 */
export type TrackFragmentRandomAccessEntry<V extends IsoInt64 = number> = {
	time: V
	moofOffset: V
	trafNumber: number
	trunNumber: number
	/** The number of the sync sample in its `trun` box. The first sample of the `trun` box has the number 1. */
	sampleDelta: number
}
