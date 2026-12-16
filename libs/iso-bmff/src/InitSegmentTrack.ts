import type { AudioSampleEntry } from './boxes/AudioSampleEntry.ts'
import type { AudioSampleEntryType } from './boxes/AudioSampleEntryType.ts'
import type { ProtectionSystemSpecificHeaderBox } from './boxes/ProtectionSystemSpecificHeaderBox.ts'
import type { VisualSampleEntry } from './boxes/VisualSampleEntry.ts'
import type { VisualSampleEntryType } from './boxes/VisualSampleEntryType.ts'
import type { IsoInt64 } from './IsoInt64.ts'
import type { IsoRawBox } from './IsoRawBox.ts'

/**
 * The track of an initialization segment, the input of `writeInitSegment`.
 *
 * `handlerType` selects the type of `sampleEntry`.
 *
 * @public
 */
export type InitSegmentTrack = {
	/** The `track_ID`. An integer from 1 to 2^32 - 2. */
	trackId: number

	/** The timescale of the `mvhd` box and the `mdhd` box. An integer from 1 to 2^32 - 1. */
	timescale: number

	/** The `major_brand` of the `ftyp` box. The default is `iso6`. */
	majorBrand?: string

	/** The `compatible_brands` of the `ftyp` box. The default is a list with the major brand. */
	compatibleBrands?: readonly string[]

	/** The `pssh` boxes of the `moov` box, in order. The default is no `pssh` box. */
	pssh?: readonly (ProtectionSystemSpecificHeaderBox | IsoRawBox)[]
} & (
	| {
			/** The `handler_type` of the `hdlr` box for a video track. */
			handlerType: 'vide'

			/** The sample entry of the `stsd` box. */
			sampleEntry: VisualSampleEntry<VisualSampleEntryType, IsoInt64> | IsoRawBox

			/** The `width` of the `tkhd` box. The default is the `width` of the sample entry, or 0 for a raw box. */
			width?: number

			/** The `height` of the `tkhd` box. The default is the `height` of the sample entry, or 0 for a raw box. */
			height?: number
	  }
	| {
			/** The `handler_type` of the `hdlr` box for an audio track. */
			handlerType: 'soun'

			/** The sample entry of the `stsd` box. */
			sampleEntry: AudioSampleEntry<AudioSampleEntryType, IsoInt64> | IsoRawBox
	  }
)
