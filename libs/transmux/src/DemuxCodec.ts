/**
 * A codec that the demuxer reads. `createTsDemuxer` accepts every `DemuxCodec`.
 *
 * A `DemuxCodec` has one public member, `type`. An adopter passes the object in `codecs`
 * and does not call its other members. Those members are not part of the public contract.
 *
 * @public
 */
export type DemuxCodec<T extends 'video' | 'audio' = 'video' | 'audio'> = {
	/** The media type of the codec. */
	readonly type: T
}
