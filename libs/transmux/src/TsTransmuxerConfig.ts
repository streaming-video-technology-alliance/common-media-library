import type { TransmuxCodec } from './TransmuxCodec.ts'

/**
 * The configuration of the TS transmuxer.
 *
 * @public
 */
export type TsTransmuxerConfig = {
	/** The codecs that the transmuxer reads. A stream of another type produces an `UNSUPPORTED_STREAM` defect. */
	codecs: readonly TransmuxCodec[]
}
