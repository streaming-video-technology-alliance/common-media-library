import { equal } from 'node:assert'
import { describe, it } from 'vite-plus/test'
import { createTsPacketHeader } from '../../src/ts/createTsPacketHeader.ts'
import { readTsPacketHeader } from '../../src/ts/readTsPacketHeader.ts'
import { buildPacket, counting } from './tsBytes.ts'

describe('readTsPacketHeader', () => {
	it('reads a packet with a payload only', () => {
		const header = createTsPacketHeader()
		const packet = buildPacket({ pid: 0x1abc, payload: counting(184), unitStart: true, counter: 9 })
		packet[1] |= 0x80
		readTsPacketHeader(packet, 0, header)
		equal(header.transportError, true)
		equal(header.payloadUnitStart, true)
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

	it('marks the reserved adaptation_field_control 00', () => {
		const header = createTsPacketHeader()
		const packet = buildPacket({ pid: 0x100, payload: counting(184) })
		packet[3] &= 0xcf
		readTsPacketHeader(packet, 0, header)
		equal(header.invalidAdaptationField, true)
		equal(header.hasPayload, false)
	})
})
