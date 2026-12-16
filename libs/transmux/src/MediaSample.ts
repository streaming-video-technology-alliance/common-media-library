/**
 * One sample of a demuxed track.
 *
 * @public
 */
export type MediaSample = {
	/** In 90 kHz units, after the rollover extension. */
	pts: number
	dts: number
	/** In `timescale` units of the track. */
	duration: number
	sync: boolean
	/**
	 * The NAL units of a video sample, or the one frame of an audio sample. Views over the PES buffer.
	 * The demuxer removes no parameter set.
	 */
	units: Uint8Array[]
}
