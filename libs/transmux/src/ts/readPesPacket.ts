import type { PesPacket } from './PesPacket.ts'
import { readPesTimestamp } from './readPesTimestamp.ts'

/**
 * Reads the header of a PES packet. Returns `undefined` when the packet does not start with the
 * packet_start_code_prefix 0x000001, or when its header does not fit in the packet.
 *
 * A packet with the marker bits '10' after the PES_packet_length has the optional header.
 * PTS_DTS_flags '10' gives a PTS, '11' gives a PTS and a DTS. The forbidden value '01' gives neither.
 * A packet without the marker bits has no optional header, and its payload starts after byte 6.
 *
 * Layout source: https://en.wikipedia.org/wiki/Packetized_elementary_stream. ISO/IEC 13818-1 was not read.
 *
 * @param pes - The whole PES packet, from `pushPesPayload` or `flushPes`.
 *
 * @internal
 */
export function readPesPacket(pes: Uint8Array): PesPacket | undefined {
	if (pes.length < 6 || pes[0] !== 0 || pes[1] !== 0 || pes[2] !== 1) {
		return undefined
	}

	const streamId = pes[3]

	if (pes.length < 9 || (pes[6] & 0xc0) !== 0x80) {
		return { streamId, pts: undefined, dts: undefined, payload: pes.subarray(6) }
	}

	const flags = pes[7] >> 6
	const payloadStart = 9 + pes[8]
	const timestampEnd = flags === 3 ? 19 : flags === 2 ? 14 : 9

	if (payloadStart > pes.length || timestampEnd > payloadStart) {
		return undefined
	}

	return {
		streamId,
		pts: flags >= 2 ? readPesTimestamp(pes, 9) : undefined,
		dts: flags === 3 ? readPesTimestamp(pes, 14) : undefined,
		payload: pes.subarray(payloadStart),
	}
}
