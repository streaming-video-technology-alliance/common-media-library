import type { DemuxResult } from './DemuxResult.ts'

/**
 * A demuxer that reads the samples of TS segments.
 *
 * @public
 */
export type TsDemuxer = {
	push(data: Uint8Array): DemuxResult
	flush(data?: Uint8Array): DemuxResult
	reset(expectedTime?: number): void
}
