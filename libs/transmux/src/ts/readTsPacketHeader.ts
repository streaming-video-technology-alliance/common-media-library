import { TS_PACKET_LENGTH } from './TS_PACKET_LENGTH.ts'
import type { TsPacketHeader } from './TsPacketHeader.ts'

/**
 * Reads the header and the adaptation field of the packet at `offset` into `header`.
 * The caller checks the sync byte first, for example with `readTsPackets`.
 *
 * Layout source: the Packet section of https://en.wikipedia.org/wiki/MPEG_transport_stream.
 * ISO/IEC 13818-1 was not read.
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

	// adaptation_field_control: 01 payload only, 10 adaptation field only, 11 both, 00 reserved.
	if (control & 0x02) {
		const length = packet[payloadStart]
		const flagsAt = payloadStart + 1
		payloadStart = flagsAt + length

		if (payloadStart > end) {
			invalid = true
			payloadStart = end
		} else if (length > 0) {
			const flags = packet[flagsAt]
			discontinuity = (flags & 0x80) !== 0
			randomAccess = (flags & 0x40) !== 0
		}
	}

	header.transportError = (b1 & 0x80) !== 0
	header.payloadUnitStart = (b1 & 0x40) !== 0
	header.pid = ((b1 & 0x1f) << 8) | packet[offset + 2]
	header.continuityCounter = b3 & 0x0f
	header.discontinuity = discontinuity
	header.randomAccess = randomAccess
	header.hasPayload = !invalid && (control & 0x01) !== 0
	header.payloadStart = payloadStart
	header.payloadEnd = end
	header.invalidAdaptationField = invalid
}
