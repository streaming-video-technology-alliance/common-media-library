import { TS_PACKET_LENGTH } from './TS_PACKET_LENGTH.ts'

// The program_clock_reference_base, the reserved bits, and the program_clock_reference_extension.
const PCR_START = 6
const PCR_END = 12
// The smallest adaptation_field_length of an adaptation field with the PCR fields: the flags and 6 bytes.
const MIN_PCR_FIELD_LENGTH = 7

/**
 * Returns `true` if each byte of the packet at `offset` equals the byte of the previous packet, except the PCR fields.
 * A packet has the PCR fields if it has the PCR_flag and an adaptation_field_length of 7 or more. The OPCR fields are compared.
 *
 * Source: ITU-T H.222.0 (08/2023), which is also ISO/IEC 13818-1:2023, clause 2.4.3.3 for the duplicate packets
 * and Table 2-6 of clause 2.4.3.4 for the PCR fields.
 *
 * @param previous - The buffer that holds the previous packet of the PID.
 * @param previousOffset - The offset of the sync byte of the previous packet.
 * @param packet - The buffer that holds the packet.
 * @param offset - The offset of the sync byte of the packet.
 *
 * @internal
 */
export function isDuplicatePacket(
	previous: Uint8Array,
	previousOffset: number,
	packet: Uint8Array,
	offset: number,
): boolean {
	// An adaptation field with the PCR_flag and with the length of the PCR fields.
	const hasPcr =
		(packet[offset + 3] & 0x20) !== 0 &&
		packet[offset + 4] >= MIN_PCR_FIELD_LENGTH &&
		(packet[offset + 5] & 0x10) !== 0

	for (let i = 0; i < TS_PACKET_LENGTH; i++) {
		if (
			previous[previousOffset + i] !== packet[offset + i] &&
			!(hasPcr && i >= PCR_START && i < PCR_END)
		) {
			return false
		}
	}

	return true
}
