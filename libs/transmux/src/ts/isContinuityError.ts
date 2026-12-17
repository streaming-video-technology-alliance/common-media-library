import type { TsPacketHeader } from './TsPacketHeader.ts'

/**
 * Returns `true` when the continuity_counter of `header` is not the expected value.
 *
 * The counter increments by 1, modulo 16, for each packet of the PID with a payload. A packet with no payload
 * repeats the counter. A packet with the discontinuity_indicator is never an error.
 * A repeated counter on a packet with a payload is an error. The caller removes a duplicate packet before this check.
 * The function does not check the limits of clause 2.4.3.5 for the discontinuity_indicator.
 *
 * Source: ITU-T H.222.0 (08/2023), which is also ISO/IEC 13818-1:2023, clause 2.4.3.3 for the continuity_counter
 * and clause 2.4.3.5 for the discontinuity_indicator.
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
