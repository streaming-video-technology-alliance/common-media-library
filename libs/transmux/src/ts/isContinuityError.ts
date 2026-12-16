import type { TsPacketHeader } from './TsPacketHeader.ts'

/**
 * Returns `true` when the continuity_counter of `header` is not the expected value.
 *
 * The counter increments by 1, modulo 16, for each packet of the PID with a payload. A packet with no payload
 * repeats the counter. A packet with the discontinuity_indicator is never an error.
 * A repeated counter on a packet with a payload is an error.
 *
 * Source: the continuity counter and the discontinuity indicator rows of
 * https://en.wikipedia.org/wiki/MPEG_transport_stream. ISO/IEC 13818-1 was not read.
 *
 * @param previous - The continuity_counter of the previous packet of the same PID, or -1 for the first packet.
 * @param header - The header of the packet.
 *
 * @internal
 */
export function isContinuityError(previous: number, header: TsPacketHeader): boolean {
	if (previous < 0 || header.discontinuity) {
		return false
	}

	const expected = header.hasPayload ? (previous + 1) & 0x0f : previous
	return header.continuityCounter !== expected
}
