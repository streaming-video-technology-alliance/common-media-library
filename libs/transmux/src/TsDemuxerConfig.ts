import type { DemuxCodec } from './DemuxCodec.ts'

/**
 * The configuration of the TS demuxer.
 *
 * @public
 */
export type TsDemuxerConfig = {
	/** The codecs that the demuxer reads. A stream of another type produces an `UNSUPPORTED_STREAM` defect. */
	codecs: readonly DemuxCodec[]
}
