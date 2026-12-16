/**
 * The state of `pushPesPayload` for one PID between calls.
 *
 * @internal
 */
export type PesState = {
	/** The bytes of the PES packet in progress, as views of the input. Empty when no PES packet is in progress. */
	pieces: Uint8Array[]
	/** The number of bytes in `pieces`. */
	length: number
	/**
	 * The length of the whole PES packet: 6 plus the PES_packet_length.
	 * 0 when the PES_packet_length is 0, so the next payload_unit_start_indicator ends the packet.
	 * -1 before the first 6 bytes are present.
	 */
	expected: number
}
