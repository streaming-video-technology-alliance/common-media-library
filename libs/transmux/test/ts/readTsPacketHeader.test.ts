import { deepEqual, equal } from 'node:assert'
import { describe, it } from 'vite-plus/test'
import { createTsPacketHeader } from '../../src/ts/createTsPacketHeader.ts'
import { readTsPacketHeader } from '../../src/ts/readTsPacketHeader.ts'
import { buildPacket, counting } from './tsBytes.ts'

describe('readTsPacketHeader', () => {
	it('reads a packet with a payload only', () => {
		const header = createTsPacketHeader()
		const packet = buildPacket({ pid: 0x1abc, payload: counting(184), unitStart: true, counter: 9 })
		readTsPacketHeader(packet, 0, header)
		equal(header.payloadUnitStart, true)
		equal(header.scrambled, false)
		equal(header.pid, 0x1abc)
		equal(header.continuityCounter, 9)
		equal(header.hasPayload, true)
		equal(header.payloadStart, 4)
		equal(header.payloadEnd, 188)
		equal(header.discontinuity, false)
		equal(header.invalidAdaptationField, false)
	})

	it('reads the adaptation field at an offset', () => {
		const header = createTsPacketHeader()
		const packet = buildPacket({
			pid: 0x100,
			payload: counting(100),
			discontinuity: true,
			randomAccess: true,
		})
		const buffer = new Uint8Array(400)
		buffer.set(packet, 200)
		readTsPacketHeader(buffer, 200, header)
		equal(header.discontinuity, true)
		equal(header.randomAccess, true)
		equal(header.hasPayload, true)
		equal(header.payloadStart, 200 + 88)
		equal(header.payloadEnd, 388)
	})

	it('reads a packet with an adaptation field only', () => {
		const header = createTsPacketHeader()
		readTsPacketHeader(buildPacket({ pid: 0x100, adaptationOnly: true }), 0, header)
		equal(header.hasPayload, false)
		equal(header.invalidAdaptationField, false)
	})

	it('marks an adaptation_field_length that does not fit in the packet', () => {
		const header = createTsPacketHeader()
		const packet = buildPacket({ pid: 0x100, payload: counting(10) })
		packet[4] = 184
		readTsPacketHeader(packet, 0, header)
		equal(header.invalidAdaptationField, true)
		equal(header.hasPayload, false)
		equal(header.payloadStart, 188)
	})

	it('marks the adaptation_field_control 11 with an adaptation_field_length of 183 or more', () => {
		const header = createTsPacketHeader()
		// A payload of 1 byte has an adaptation_field_length of 182, the largest permitted value.
		const packet = buildPacket({ pid: 0x100, payload: counting(1) })
		readTsPacketHeader(packet, 0, header)
		equal(packet[4], 182)
		equal(header.invalidAdaptationField, false)
		equal(header.hasPayload, true)
		equal(header.payloadStart, 187)

		packet[4] = 183
		readTsPacketHeader(packet, 0, header)
		equal(header.invalidAdaptationField, true)
		equal(header.hasPayload, false)
		equal(header.payloadStart, 188)
	})

	it('marks the adaptation_field_control 10 with another adaptation_field_length than 183', () => {
		const header = createTsPacketHeader()
		const packet = buildPacket({ pid: 0x100, adaptationOnly: true })
		equal(packet[4], 183)

		for (const length of [0, 1, 182, 184, 255]) {
			packet[4] = length
			readTsPacketHeader(packet, 0, header)
			equal(header.invalidAdaptationField, true)
			equal(header.hasPayload, false)
		}
	})

	it('reads a transport_scrambling_control other than 0 as a scrambled packet', () => {
		const header = createTsPacketHeader()

		for (const control of [1, 2, 3]) {
			const packet = buildPacket({ pid: 0x100, payload: counting(184), counter: 5 })
			packet[3] |= control << 6
			readTsPacketHeader(packet, 0, header)
			equal(header.scrambled, true)
			equal(header.hasPayload, true)
			equal(header.continuityCounter, 5)
		}
	})

	it('does not read the transport_error_indicator', () => {
		const header = createTsPacketHeader()
		const packet = buildPacket({ pid: 0x1abc, payload: counting(184), counter: 9 })
		const plain = buildPacket({ pid: 0x1abc, payload: counting(184), counter: 9 })
		const other = createTsPacketHeader()
		packet[1] |= 0x80
		readTsPacketHeader(packet, 0, header)
		readTsPacketHeader(plain, 0, other)
		deepEqual(header, other)
	})

	it('marks the reserved adaptation_field_control 00', () => {
		const header = createTsPacketHeader()
		const packet = buildPacket({ pid: 0x100, payload: counting(184) })
		packet[3] &= 0xcf
		readTsPacketHeader(packet, 0, header)
		equal(header.invalidAdaptationField, true)
		equal(header.hasPayload, false)
	})
})
