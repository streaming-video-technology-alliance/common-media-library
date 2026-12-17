/**
 * The header fields and the payload of one PES packet.
 *
 * @internal
 */
export type PesPacket = {
	/** The stream_id. */
	readonly streamId: number
	/** The PES_packet_length. 0 states no length, which is allowed only for a video elementary stream. */
	readonly packetLength: number
	/**
	 * `false` when the stream_id has no optional header in Table 2-21 of ITU-T H.222.0, such as a padding_stream.
	 * The packet then has no PTS, and its bytes are no elementary stream data.
	 */
	readonly hasHeader: boolean
	/** The PTS in 90 kHz units, before the rollover extension. `undefined` when the header has no PTS. */
	readonly pts: number | undefined
	/** The DTS in 90 kHz units, before the rollover extension. `undefined` when the header has no DTS. */
	readonly dts: number | undefined
	/** The bytes after the PES header, as a view of the PES packet. */
	readonly payload: Uint8Array
}
