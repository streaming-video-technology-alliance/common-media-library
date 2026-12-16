import type { DemuxCodec } from './DemuxCodec.ts'

/**
 * A codec that the transmuxers read and write to MP4. A `TransmuxCodec` is also a `DemuxCodec`.
 *
 * A `TransmuxCodec` has two public members, `type` and `container`. An adopter passes the object
 * in `codecs` or in `codec` and does not call its other members. Those members are not part of the public contract.
 *
 * @public
 */
export type TransmuxCodec<T extends 'video' | 'audio' = 'video' | 'audio'> = DemuxCodec<T> & {
	/** The container of the output. A codec with no MP4 output is a `DemuxCodec` only. */
	readonly container: 'mp4'
}
