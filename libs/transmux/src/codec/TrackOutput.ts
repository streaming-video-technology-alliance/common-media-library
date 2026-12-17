import type { DemuxedTrack } from '../DemuxedTrack.ts'
import type { StreamDefect } from '../StreamDefect.ts'

/**
 * The output of one track for one call of the demuxer. The demuxer owns the object and sets the fields before each call.
 *
 * @internal
 */
export type TrackOutput = {
	/** The PID of the stream. */
	pid: number
	/** The track of the current result. `undefined` before the first sample of the result. */
	track: DemuxedTrack | undefined
	/** The tracks of the current result that ended before the end of the result. */
	tracks: DemuxedTrack[]
	/** The defects of the current result. */
	defects: StreamDefect[]
}
