import { TS_PACKET_LENGTH } from './TS_PACKET_LENGTH.ts'
import type { TsPacketHeader } from './TsPacketHeader.ts'

// The adaptation_field_length of a packet with no payload.
const ADAPTATION_FIELD_ONLY_LENGTH = 183

/**
 * Reads the header and the adaptation field of the packet at `offset` into `header`.
 * The caller checks the sync byte first, for example with `readTsPackets`.
 *
 * The function does not read the transport_error_indicator and the transport_priority.
 *
 * Source: ITU-T H.222.0 (08/2023), which is also ISO/IEC 13818-1:2023, clauses 2.4.3.2 to 2.4.3.5.
 *
 * @param packet - The buffer that holds the packet.
 * @param offset - The offset of the sync byte of the packet.
 * @param header - The object that receives the fields.
 *
 * @internal
 */
export function readTsPacketHeader(
	packet: Uint8Array,
	offset: number,
	header: TsPacketHeader,
): void {
	const b1 = packet[offset + 1]
	const b3 = packet[offset + 3]
	const control = (b3 >> 4) & 0x03
	const end = offset + TS_PACKET_LENGTH
	let payloadStart = offset + 4
	let discontinuity = false
	let randomAccess = false
	let invalid = control === 0

	// adaptation_field_control: '01' payload only, '10' adaptation field only, '11' both, '00' reserved.
	if (control & 0x02) {
		const length = packet[payloadStart]
		const flagsAt = payloadStart + 1

		// adaptation_field_length: 0 to 182 for '11', and 183 for '10'.
		if (
			control === 3
				? length >= ADAPTATION_FIELD_ONLY_LENGTH
				: length !== ADAPTATION_FIELD_ONLY_LENGTH
		) {
			invalid = true
			payloadStart = end
		} else {
			payloadStart = flagsAt + length

			if (length > 0) {
				const flags = packet[flagsAt]
				discontinuity = (flags & 0x80) !== 0
				randomAccess = (flags & 0x40) !== 0
			}
		}
	}

	header.payloadUnitStart = (b1 & 0x40) !== 0
	header.pid = ((b1 & 0x1f) << 8) | packet[offset + 2]
	header.scrambled = (b3 & 0xc0) !== 0
	header.continuityCounter = b3 & 0x0f
	header.discontinuity = discontinuity
	header.randomAccess = randomAccess
	header.hasPayload = !invalid && (control & 0x01) !== 0
	header.payloadStart = payloadStart
	header.payloadEnd = end
	header.invalidAdaptationField = invalid
}
