import type { DemuxCodec } from '../DemuxCodec.ts'
import type { TrackReader } from './TrackReader.ts'

/**
 * The members of a codec object that the demuxer calls. They are not part of the public contract.
 *
 * @internal
 */
export type DemuxCodecImplementation<T extends 'video' | 'audio' = 'video' | 'audio'> =
	DemuxCodec<T> & {
		/** The `stream_type` values of the PMT that the codec reads. */
		readonly streamTypes: readonly number[]
		/** Creates the reader of one stream. */
		readonly createReader: () => TrackReader
	}
