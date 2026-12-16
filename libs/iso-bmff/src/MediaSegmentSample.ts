/**
 * A sample of a media segment, the item type of `MediaSegment.samples`.
 *
 * The field names are the field names of `TrackRunSample`. The size of a sample is not a field.
 * `writeMediaSegment` calculates the size from `data`.
 *
 * @public
 */
export type MediaSegmentSample = {
	/** The duration of the sample, in timescale units. An integer from 0 to 2^32 - 1. */
	sampleDuration: number

	/** The sample flags of clause 8.8.3.1 of ISO/IEC 14496-12. `encodeSampleFlags` returns the number. */
	sampleFlags: number

	/** The composition time minus the decode time. A signed 32-bit integer. The default is 0. */
	sampleCompositionTimeOffset?: number

	/** The bytes of the sample, as one byte array or as a list of byte arrays in order. */
	data: Uint8Array | readonly Uint8Array[]
}
