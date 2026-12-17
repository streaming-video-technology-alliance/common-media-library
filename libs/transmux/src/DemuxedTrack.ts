import type { IsoRawBox } from '@svta/cml-iso-bmff'
import type { MediaSample } from './MediaSample.ts'

/**
 * One track of a demuxer result, with its samples.
 *
 * @public
 */
export type DemuxedTrack = {
	pid: number
	type: 'video' | 'audio'
	codec: string
	timescale: number
	/**
	 * The codec configuration box of the sample entry, such as `avcC` or `esds`. `IsoRawBox` is a type of `@svta/cml-iso-bmff`.
	 * Absent for a track of `mpegAudioCodec`.
	 */
	config?: IsoRawBox
	width?: number
	height?: number
	/** The horizontal part of the pixel aspect ratio of the SPS, as the `hSpacing` field of the `pasp` box. Absent if the SPS states no ratio. */
	hSpacing?: number
	/** The vertical part of the pixel aspect ratio of the SPS, as the `vSpacing` field of the `pasp` box. Absent if the SPS states no ratio. */
	vSpacing?: number
	channelCount?: number
	sampleRate?: number
	samples: MediaSample[]
}
