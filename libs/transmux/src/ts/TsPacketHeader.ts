/**
 * The fields of a TS packet header and its adaptation field that the demuxer needs.
 * `readTsPacketHeader` writes the fields into an object that the caller owns and reuses.
 *
 * @internal
 */
export type TsPacketHeader = {
	/** The transport_error_indicator. */
	transportError: boolean
	/** The payload_unit_start_indicator. */
	payloadUnitStart: boolean
	/** The PID, 13 bits. */
	pid: number
	/** The continuity_counter, 4 bits. */
	continuityCounter: number
	/** The discontinuity_indicator of the adaptation field. `false` when the packet has no adaptation field. */
	discontinuity: boolean
	/** The random_access_indicator of the adaptation field. `false` when the packet has no adaptation field. */
	randomAccess: boolean
	/**
	 * `true` when the adaptation_field_control has the payload bit. The payload can still have 0 bytes.
	 * The continuity_counter increments only for a packet with this bit.
	 */
	hasPayload: boolean
	/** The offset of the first payload byte in the buffer of the packet. */
	payloadStart: number
	/** The offset after the last payload byte, which is the end of the packet, in the buffer of the packet. */
	payloadEnd: number
	/**
	 * `true` when the adaptation_field_length does not fit in the packet, or the adaptation_field_control is the reserved value 0.
	 * The packet then has no payload.
	 */
	invalidAdaptationField: boolean
}
