import type { TransmuxCodec } from './TransmuxCodec.ts'

/**
 * The configuration of the packed audio transmuxer.
 *
 * @public
 */
export type PackedAudioTransmuxerConfig = {
	/** The codec of the segments. */
	codec: TransmuxCodec<'audio'>
}
