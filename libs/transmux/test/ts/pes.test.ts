import { deepEqual, equal } from 'node:assert'
import { describe, it } from 'vite-plus/test'
import { createPesState } from '../../src/ts/createPesState.ts'
import { flushPes } from '../../src/ts/flushPes.ts'
import { pushPesPayload } from '../../src/ts/pushPesPayload.ts'
import { readPesPacket } from '../../src/ts/readPesPacket.ts'
import { readPesTimestamp } from '../../src/ts/readPesTimestamp.ts'
import { buildPes, chunk, counting, encodeTimestamp } from './tsBytes.ts'

type Emitted = { bytes: number[]; truncated: boolean }

function push(payloads: [Uint8Array, boolean][], flush = true): Emitted[] {
	const state = createPesState()
	const emitted: Emitted[] = []
	const onPes = (pes: Uint8Array, truncated: boolean) =>
		emitted.push({ bytes: Array.from(pes), truncated })
	for (const [payload, unitStart] of payloads) {
		pushPesPayload(state, payload, unitStart, onPes)
	}
	if (flush) {
		flushPes(state, onPes)
	}
	return emitted
}

function payloads(pes: Uint8Array): [Uint8Array, boolean][] {
	return chunk(pes, 184).map((payload, index) => [payload, index === 0])
}

describe('pushPesPayload', () => {
	it('ends a PES packet with a PES_packet_length of 0 at the next payload_unit_start_indicator', () => {
		const first = buildPes(0xe0, counting(500), { pts: 9000, bounded: false })
		const second = buildPes(0xe0, counting(300, 5), { pts: 12000, bounded: false })
		const emitted = push([...payloads(first), ...payloads(second)], false)
		deepEqual(emitted, [{ bytes: Array.from(first), truncated: false }])
	})

	it('ends a PES packet at its PES_packet_length, with no flush', () => {
		const pes = buildPes(0xc0, counting(400), { pts: 9000 })
		deepEqual(push(payloads(pes), false), [{ bytes: Array.from(pes), truncated: false }])
	})

	it('emits a small PES packet inside one payload at once', () => {
		const pes = buildPes(0xbd, counting(20), { pts: 1 })
		deepEqual(push([[pes, true]], false), [{ bytes: Array.from(pes), truncated: false }])
	})

	it('reports a PES_packet_length that exceeds the input as truncated at the flush', () => {
		const pes = buildPes(0xc0, counting(400), { pts: 9000 })
		const emitted = push(payloads(pes.subarray(0, 300)))
		deepEqual(emitted, [{ bytes: Array.from(pes.subarray(0, 300)), truncated: true }])
	})

	it('reports a PES packet that the next payload_unit_start_indicator cuts as truncated', () => {
		const first = buildPes(0xc0, counting(400), { pts: 9000 })
		const second = buildPes(0xc0, counting(10), { pts: 10000 })
		const emitted = push(
			[
				[first.subarray(0, 184), true],
				[second, true],
			],
			false,
		)
		equal(emitted.length, 2)
		equal(emitted[0]?.truncated, true)
		deepEqual(emitted[1], { bytes: Array.from(second), truncated: false })
	})

	it('reads no payload when no PES packet is in progress', () => {
		const pes = buildPes(0xc0, counting(10), { pts: 9000 })
		deepEqual(
			push([
				[counting(184), false],
				[pes, true],
				[counting(50), false],
			]),
			[{ bytes: Array.from(pes), truncated: false }],
		)
	})

	it('drops the bytes after the PES_packet_length in the same payload', () => {
		const pes = buildPes(0xc0, counting(10), { pts: 9000 })
		const payload = new Uint8Array(pes.length + 8)
		payload.set(pes)
		deepEqual(push([[payload, true]]), [{ bytes: Array.from(pes), truncated: false }])
	})

	it('reads the PES_packet_length across payloads with fewer than 6 bytes', () => {
		const pes = buildPes(0xc0, counting(10), { pts: 9000 })
		const emitted = push(
			[
				[pes.subarray(0, 2), true],
				[pes.subarray(2, 5), false],
				[pes.subarray(5), false],
			],
			false,
		)
		deepEqual(emitted, [{ bytes: Array.from(pes), truncated: false }])
	})

	it('reports a PES packet with fewer than 6 bytes as truncated', () => {
		deepEqual(push([[new Uint8Array([0, 0, 1]), true]]), [{ bytes: [0, 0, 1], truncated: true }])
	})
})

describe('readPesTimestamp', () => {
	it('reads 33-bit values above 2^32 with no 32-bit overflow', () => {
		for (const value of [0, 1, 90000, 0xffffffff, 0x100000000, 0x123456789, 0x1ffffffff]) {
			equal(readPesTimestamp(new Uint8Array(encodeTimestamp(0x2, value)), 0), value)
		}
	})
})

describe('readPesPacket', () => {
	it('reads a PTS and a DTS', () => {
		const packet = readPesPacket(
			buildPes(0xe0, counting(30), { pts: 0x1ffffffff, dts: 0x1fffffff0 }),
		)
		equal(packet?.streamId, 0xe0)
		equal(packet?.pts, 0x1ffffffff)
		equal(packet?.dts, 0x1fffffff0)
		deepEqual(Array.from(packet?.payload ?? []), Array.from(counting(30)))
	})

	it('reads a PTS with no DTS', () => {
		const packet = readPesPacket(buildPes(0xc0, counting(30), { pts: 123456 }))
		equal(packet?.pts, 123456)
		equal(packet?.dts, undefined)
		equal(packet?.payload.length, 30)
	})

	it('returns the payload as a view of the PES packet', () => {
		const pes = buildPes(0xc0, counting(30), { pts: 123456 })
		const packet = readPesPacket(pes)
		equal(packet?.payload.buffer, pes.buffer)
		equal(packet?.payload.byteOffset, 14)
	})

	it('reads a packet without the optional header', () => {
		const packet = readPesPacket(new Uint8Array([0, 0, 1, 0xbf, 0, 3, 1, 2, 3]))
		equal(packet?.pts, undefined)
		deepEqual(Array.from(packet?.payload ?? []), [1, 2, 3])
	})

	it('returns undefined without the packet_start_code_prefix', () => {
		equal(readPesPacket(new Uint8Array([0, 0, 2, 0xe0, 0, 0, 0x80, 0, 0])), undefined)
	})

	it('returns undefined when the header does not fit in the packet', () => {
		const pes = buildPes(0xe0, new Uint8Array(0), { pts: 1, dts: 1 })
		equal(readPesPacket(pes.subarray(0, 12)), undefined)
		const short = pes.slice()
		short[8] = 4
		equal(readPesPacket(short), undefined)
	})
})
