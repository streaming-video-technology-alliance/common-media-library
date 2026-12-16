/**
 * Receives one PES packet from `pushPesPayload` or `flushPes`.
 *
 * `pes` is the whole PES packet in a new buffer, from its packet_start_code_prefix.
 * `truncated` is `true` when the packet has fewer bytes than its PES_packet_length states,
 * or fewer than the 6 bytes of the fixed header.
 *
 * @internal
 */
export type PesCallback = (pes: Uint8Array<ArrayBuffer>, truncated: boolean) => void
