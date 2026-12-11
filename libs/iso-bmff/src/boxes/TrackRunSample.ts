/**
 * Track run sample
 *
 * @public
 */
export type TrackRunSample = {
	sampleDuration?: number
	sampleSize?: number
	/** The flags of the sample. `decodeSampleFlags` returns the fields of the value. */
	sampleFlags?: number
	sampleCompositionTimeOffset?: number
}
