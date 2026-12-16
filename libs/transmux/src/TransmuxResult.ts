import type { StreamDefect } from './StreamDefect.ts'
import type { TimedMetadataSample } from './TimedMetadataSample.ts'
import type { TransmuxedTrack } from './TransmuxedTrack.ts'

/**
 * The result of one call of a transmuxer.
 *
 * @public
 */
export type TransmuxResult = {
	tracks: TransmuxedTrack[]
	metadata: TimedMetadataSample[]
	defects: StreamDefect[]
}
