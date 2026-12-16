/**
 * One track of a transmuxer result, as fragmented MP4.
 *
 * @public
 */
export type TransmuxedTrack = {
	/** The `track_ID` of the track in the output. */
	id: number
	type: 'video' | 'audio'
	/** The codec string of RFC 6381, such as `avc1.64001f`. */
	codec: string
	/** The unit of the `tfdt` box and of the sample durations. 90000 for video. The sample rate for audio. */
	timescale: number
	/** `ftyp` and `moov`. Present when the codec configuration is new. */
	init?: Uint8Array<ArrayBuffer>
	/** `moof` and `mdat`. */
	data: Uint8Array<ArrayBuffer>
	sampleCount: number
	/** The DTS of the first sample. Each of the four times is in 90 kHz units, after the rollover extension. */
	startDts: number
	/** The lowest PTS of the samples. */
	startPts: number
	/** The DTS of the last sample plus the duration of that sample. */
	endDts: number
	/** The highest PTS of the samples plus the duration of that sample. */
	endPts: number
	/** `true` when the first sample is a sync sample. */
	startsWithSync: boolean
}
