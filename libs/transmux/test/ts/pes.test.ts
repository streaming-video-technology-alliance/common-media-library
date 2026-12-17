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

	it('returns true for a payload with bytes after the PES_packet_length, and false for every other payload', () => {
		const pes = buildPes(0xc0, counting(10), { pts: 9000 })
		const extra = new Uint8Array(pes.length + 1)
		extra.set(pes)
		const state = createPesState()
		let count = 0
		const onPes = (): void => {
			count++
		}

		equal(pushPesPayload(state, extra, true, onPes), true)
		equal(pushPesPayload(state, pes, true, onPes), false)
		equal(pushPesPayload(state, counting(20), false, onPes), false)
		equal(pushPesPayload(state, pes.subarray(0, 8), true, onPes), false)
		equal(pushPesPayload(state, pes.subarray(8), false, onPes), false)
		// A PES_packet_length of 0 has no end before the next payload_unit_start_indicator.
		equal(
			pushPesPayload(state, buildPes(0xe0, counting(10), { bounded: false }), true, onPes),
			false,
		)
		equal(pushPesPayload(state, counting(100), false, onPes), false)
		// The three complete PES packets with a PES_packet_length.
		equal(count, 3)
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
		equal(packet?.hasHeader, true)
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

	it('reads the eight stream_id values of Table 2-21 with no optional header', () => {
		// program_stream_map, padding_stream, private_stream_2, ECM, EMM, DSMCC_stream, H.222.1 type E, program_stream_directory.
		for (const streamId of [0xbc, 0xbe, 0xbf, 0xf0, 0xf1, 0xf2, 0xf8, 0xff]) {
			const packet = readPesPacket(new Uint8Array([0, 0, 1, streamId, 0, 3, 0x81, 2, 3]))
			equal(packet?.streamId, streamId)
			equal(packet?.hasHeader, false)
			equal(packet?.pts, undefined)
			deepEqual(Array.from(packet?.payload ?? []), [0x81, 2, 3])
		}
	})

	it('returns undefined for another stream_id without the bits 10', () => {
		// private_stream_1, an audio stream, a video stream, and the extended_stream_id have the optional header.
		for (const streamId of [0xbd, 0xc0, 0xe0, 0xfd]) {
			for (const bits of [0x00, 0x40, 0xc0]) {
				const pes = buildPes(streamId, counting(10), { pts: 9000 })
				pes[6] = bits | (pes[6] & 0x3f)
				equal(readPesPacket(pes), undefined)
			}
			equal(readPesPacket(buildPes(streamId, counting(10), { pts: 9000 }))?.hasHeader, true)
		}
		// The bits are absent in a PES packet of fewer than 9 bytes.
		equal(readPesPacket(new Uint8Array([0, 0, 1, 0xe0, 0, 2, 0x80, 0])), undefined)
	})

	it('reads the PES_packet_length', () => {
		equal(readPesPacket(buildPes(0xc0, counting(30), { pts: 1 }))?.packetLength, 38)
		equal(readPesPacket(buildPes(0xe0, counting(30), { pts: 1, bounded: false }))?.packetLength, 0)
		equal(readPesPacket(new Uint8Array([0, 0, 1, 0xbe, 0, 3, 0x81, 2, 3]))?.packetLength, 3)
	})

	it('returns undefined for the PTS_DTS_flags 01', () => {
		const pes = buildPes(0xc0, counting(30), { pts: 9000 })
		equal(readPesPacket(pes)?.pts, 9000)
		pes[7] = 0x40
		equal(readPesPacket(pes), undefined)
	})

	it('returns undefined for a PTS or a DTS with a wrong prefix', () => {
		// The PTS of the flags 10 has the prefix 0010.
		const single = buildPes(0xc0, counting(30), { pts: 9000 })
		for (const prefix of [0, 1, 3, 4, 15]) {
			const changed = single.slice()
			changed[9] = (prefix << 4) | (changed[9] & 0x0f)
			equal(readPesPacket(changed), undefined)
		}

		// The flags 11 have a PTS with the prefix 0011 and a DTS with the prefix 0001.
		const both = buildPes(0xe0, counting(30), { pts: 9000, dts: 6000 })
		for (const [offset, prefixes] of [
			[9, [0, 1, 2]],
			[14, [0, 2, 3]],
		] as const) {
			for (const prefix of prefixes) {
				const changed = both.slice()
				changed[offset] = (prefix << 4) | (changed[offset] & 0x0f)
				equal(readPesPacket(changed), undefined)
			}
		}
		equal(readPesPacket(both)?.dts, 6000)
	})

	it('returns undefined for a marker bit of 0 in the PTS or the DTS', () => {
		const both = buildPes(0xe0, counting(30), { pts: 9000, dts: 6000 })
		for (const offset of [9, 11, 13, 14, 16, 18]) {
			const changed = both.slice()
			changed[offset] &= 0xfe
			equal(readPesPacket(changed), undefined)
		}
	})

	it('does not count the stuffing bytes of the header', () => {
		// The header has 40 stuffing bytes after the PTS. ITU-T H.222.0 allows 32.
		const header = [0, 0, 1, 0xc0, 0, 3 + 45 + 4, 0x80, 0x80, 45, ...encodeTimestamp(0x2, 9000)]
		const stuffing = new Array<number>(40).fill(0xff)
		const packet = readPesPacket(new Uint8Array([...header, ...stuffing, 1, 2, 3, 4]))
		equal(packet?.pts, 9000)
		deepEqual(Array.from(packet?.payload ?? []), [1, 2, 3, 4])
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
