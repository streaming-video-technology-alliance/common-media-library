import type { DemuxedTrack } from './DemuxedTrack.ts'
import type { StreamDefect } from './StreamDefect.ts'
import type { TimedMetadataSample } from './TimedMetadataSample.ts'

/**
 * The result of one call of the demuxer.
 *
 * @public
 */
export type DemuxResult = {
	tracks: DemuxedTrack[]
	metadata: TimedMetadataSample[]
	defects: StreamDefect[]
}
