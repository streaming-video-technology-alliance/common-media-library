import type { PesPacket } from './PesPacket.ts'
import { readPesTimestamp } from './readPesTimestamp.ts'

// Returns `true` for a stream_id with no optional header: program_stream_map, padding_stream, private_stream_2,
// ECM, EMM, DSMCC_stream, ITU-T H.222.1 type E, and program_stream_directory.
function hasNoHeader(streamId: number): boolean {
	return (
		streamId === 0xbc ||
		streamId === 0xbe ||
		streamId === 0xbf ||
		streamId === 0xf0 ||
		streamId === 0xf1 ||
		streamId === 0xf2 ||
		streamId === 0xf8 ||
		streamId === 0xff
	)
}

// Returns `true` if the 5-byte PTS or DTS field at `offset` has the 4-bit `prefix` and three marker bits of 1.
function isTimestampField(pes: Uint8Array, offset: number, prefix: number): boolean {
	return pes[offset] >> 4 === prefix && (pes[offset] & pes[offset + 2] & pes[offset + 4] & 1) === 1
}

/**
 * Reads the header of a PES packet. Returns `undefined` in each of these cases:
 * - the packet does not start with the packet_start_code_prefix 0x000001
 * - the packet lacks the bits '10' that its stream_id requires
 * - the header does not fit in the packet
 * - the PTS_DTS_flags have the forbidden value '01'
 * - the PTS field or the DTS field has a wrong prefix, or a marker bit of 0
 *
 * The stream_id decides the form of the header. Eight values have no optional header, and `hasHeader` is `false` for them.
 * Every other value has the bits '10' after the PES_packet_length, and then the optional header.
 * PTS_DTS_flags '10' gives a PTS with the prefix '0010'. The flags '11' give a PTS with the prefix '0011' and a DTS with the prefix '0001'.
 * The function does not count the stuffing bytes of the header. The caller checks a PES_packet_length of 0.
 *
 * Source: ITU-T H.222.0 (08/2023), which is also ISO/IEC 13818-1:2023, Table 2-21 of clause 2.4.3.6 and clause 2.4.3.7.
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
	const packetLength = (pes[4] << 8) | pes[5]

	if (hasNoHeader(streamId)) {
		return {
			streamId,
			packetLength,
			hasHeader: false,
			pts: undefined,
			dts: undefined,
			payload: pes.subarray(6),
		}
	}

	if (pes.length < 9 || (pes[6] & 0xc0) !== 0x80) {
		return undefined
	}

	const flags = pes[7] >> 6
	const payloadStart = 9 + pes[8]
	const timestampEnd = flags === 3 ? 19 : flags === 2 ? 14 : 9

	if (
		flags === 1 ||
		payloadStart > pes.length ||
		timestampEnd > payloadStart ||
		(flags >= 2 && !isTimestampField(pes, 9, flags)) ||
		(flags === 3 && !isTimestampField(pes, 14, 1))
	) {
		return undefined
	}

	return {
		streamId,
		packetLength,
		hasHeader: true,
		pts: flags >= 2 ? readPesTimestamp(pes, 9) : undefined,
		dts: flags === 3 ? readPesTimestamp(pes, 14) : undefined,
		payload: pes.subarray(payloadStart),
	}
}
