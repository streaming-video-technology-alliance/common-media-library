import { equal } from 'node:assert'
import { describe, it } from 'vite-plus/test'
import { isDuplicatePacket } from '../../src/ts/isDuplicatePacket.ts'
import { buildPacket, concat, counting } from './tsBytes.ts'

// A packet with an adaptation field of 83 bytes. The bytes 6 to 11 are the PCR fields if `flags` has the PCR_flag 0x10.
function build(flags: number, fields: number[] = []): Uint8Array {
	const packet = buildPacket({ pid: 0x100, payload: counting(100), randomAccess: true, counter: 3 })
	packet[5] |= flags
	packet.set(fields, 6)
	return packet
}

function isDuplicate(previous: Uint8Array, packet: Uint8Array): boolean {
	return isDuplicatePacket(previous, 0, packet, 0)
}

describe('isDuplicatePacket', () => {
	it('returns true for two packets with the same bytes', () => {
		const packet = build(0)
		equal(isDuplicate(packet, packet.slice()), true)
	})

	it('reads each packet at its offset', () => {
		const packet = build(0)
		const other = build(0)
		other[187] ^= 1
		const buffer = concat([other, packet, other, packet])

		equal(isDuplicatePacket(buffer, 188, buffer, 3 * 188), true)
		equal(isDuplicatePacket(buffer, 188, buffer, 2 * 188), false)
		equal(isDuplicatePacket(buffer, 0, buffer, 3 * 188), false)
	})

	it('returns false for another byte in the header, the adaptation field, or the payload', () => {
		const packet = build(0)
		for (const offset of [1, 2, 3, 4, 5, 6, 11, 12, 87, 88, 187]) {
			const changed = packet.slice()
			changed[offset] ^= 1
			equal(isDuplicate(packet, changed), false, `byte ${offset}`)
		}
	})

	it('does not compare the 6 bytes of the PCR fields of a packet with the PCR_flag', () => {
		const previous = build(0x10, [1, 2, 3, 4, 5, 6])
		equal(isDuplicate(previous, build(0x10, [9, 8, 7, 6, 5, 4])), true)

		// The byte after the PCR fields is compared.
		equal(isDuplicate(previous, build(0x10, [1, 2, 3, 4, 5, 6, 0])), false)
	})

	it('compares the bytes 6 to 11 of a packet with the PCR_flag and an adaptation_field_length below 7', () => {
		// The adaptation field has 6 bytes, so the PCR fields do not fit. The bytes 11 and after are payload.
		const payload = counting(177)
		const previous = buildPacket({ pid: 0x100, payload, randomAccess: true })
		previous[5] |= 0x10
		const packet = previous.slice()
		packet[11] ^= 1

		equal(previous[4], 6)
		equal(isDuplicate(previous, previous.slice()), true)
		equal(isDuplicate(previous, packet), false)
	})

	it('compares the bytes of the OPCR fields', () => {
		const previous = build(0x18, [1, 2, 3, 4, 5, 6, 1, 2, 3, 4, 5, 6])
		equal(isDuplicate(previous, build(0x18, [9, 9, 9, 9, 9, 9, 1, 2, 3, 4, 5, 6])), true)
		equal(isDuplicate(previous, build(0x18, [1, 2, 3, 4, 5, 6, 1, 2, 3, 4, 5, 7])), false)
	})

	it('compares the bytes 6 to 11 of a packet with no PCR_flag', () => {
		equal(isDuplicate(build(0, [1, 2, 3, 4, 5, 6]), build(0, [1, 2, 3, 4, 5, 7])), false)
	})

	it('compares the bytes 6 to 11 of a packet with no adaptation field', () => {
		// The byte 5 is a payload byte with the bit of the PCR_flag.
		const payload = counting(184)
		payload[1] = 0x10
		const previous = buildPacket({ pid: 0x100, payload })
		const packet = previous.slice()
		packet[8] ^= 1

		equal(previous[3] & 0x30, 0x10)
		equal(isDuplicate(previous, previous.slice()), true)
		equal(isDuplicate(previous, packet), false)
	})

	it('compares the bytes 6 to 11 of a packet with an adaptation_field_length of 0', () => {
		const payload = counting(183)
		payload[0] = 0x10
		const previous = buildPacket({ pid: 0x100, payload })
		const packet = previous.slice()
		packet[8] ^= 1

		equal(previous[4], 0)
		equal(isDuplicate(previous, packet), false)
	})
})
