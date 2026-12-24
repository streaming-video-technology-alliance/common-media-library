import type { AudioSampleEntryType } from './boxes/AudioSampleEntryType.ts'
import type { VisualSampleEntryType } from './boxes/VisualSampleEntryType.ts'
import type { IsoBoxStreamable } from './IsoBoxStreamable.ts'
import type { TrackRunSampleDefaults } from './utils/resolveTrunSamples.ts'

/**
 * One track of an `InitSegment`.
 *
 * `handlerType` selects the fields of the track: `vide` for a video track, and `soun` for an audio track.
 *
 * @public
 */
export type InitSegmentTrack = {
	/** The ID of the track, from 1 to 2^32 - 2. Each track of a segment has its own ID. */
	trackId: number

	/** The number of time units in one second, from 1 to 2^32 - 1. */
	timescale: number

	/**
	 * The child boxes of the sample entry, in order.
	 * The types `avc1` and `avc3` need an `avcC` box. The type `mp4a` needs an `esds` box.
	 */
	boxes: readonly IsoBoxStreamable[]

	/** The language of the track: three letters of ISO 639-2/T. The default is `und`. */
	language?: string

	/** The defaults of the `trex` box. The default of each value is 0. */
	defaults?: TrackRunSampleDefaults
} & (
	| {
			/** The handler type of a video track. */
			handlerType: 'vide'

			/** The box type of the sample entry. A protected track has `encv`. */
			sampleEntryType: VisualSampleEntryType

			/** The visual width in pixels after cropping, from 0 to 65535. */
			width: number

			/** The visual height in pixels after cropping, from 0 to 65535. For 1080p AVC, the height is 1080 and not the coded height 1088. */
			height: number

			/** The aspect ratio of a pixel, for pixels that are not square. The writer writes a `pasp` box and scales the width of the `tkhd` box. */
			pixelAspectRatio?: {
				/** The relative width of a pixel, from 1 to 2^32 - 1. */
				hSpacing: number

				/** The relative height of a pixel, from 1 to 2^32 - 1. */
				vSpacing: number
			}
	  }
	| {
			/** The handler type of an audio track. */
			handlerType: 'soun'

			/** The box type of the sample entry. A protected track has `enca`. */
			sampleEntryType: AudioSampleEntryType

			/** The number of audio channels, from 0 to 65535. */
			channelCount: number

			/** The sample rate in Hz, from 0 to 65535. */
			sampleRate: number
	  }
)
