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

/**
 * Reads the header of a PES packet. Returns `undefined` when the packet does not start with the
 * packet_start_code_prefix 0x000001, when it lacks the bits '10' that its stream_id requires,
 * or when its header does not fit in the packet.
 *
 * The stream_id decides the form of the header. Eight values have no optional header, and `hasHeader` is `false` for them.
 * Every other value has the bits '10' after the PES_packet_length, and then the optional header.
 * PTS_DTS_flags '10' gives a PTS, '11' gives a PTS and a DTS. The forbidden value '01' gives neither.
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

	if (hasNoHeader(streamId)) {
		return { streamId, hasHeader: false, pts: undefined, dts: undefined, payload: pes.subarray(6) }
	}

	if (pes.length < 9 || (pes[6] & 0xc0) !== 0x80) {
		return undefined
	}

	const flags = pes[7] >> 6
	const payloadStart = 9 + pes[8]
	const timestampEnd = flags === 3 ? 19 : flags === 2 ? 14 : 9

	if (payloadStart > pes.length || timestampEnd > payloadStart) {
		return undefined
	}

	return {
		streamId,
		hasHeader: true,
		pts: flags >= 2 ? readPesTimestamp(pes, 9) : undefined,
		dts: flags === 3 ? readPesTimestamp(pes, 14) : undefined,
		payload: pes.subarray(payloadStart),
	}
}
