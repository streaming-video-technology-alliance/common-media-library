import { deepEqual, equal } from 'node:assert'
import { describe, it } from 'vite-plus/test'
import { createPesState } from '../../src/ts/createPesState.ts'
import { createPsiSectionState } from '../../src/ts/createPsiSectionState.ts'
import { createTsPacketHeader } from '../../src/ts/createTsPacketHeader.ts'
import { createTsPacketReaderState } from '../../src/ts/createTsPacketReaderState.ts'
import { flushPes } from '../../src/ts/flushPes.ts'
import { isContinuityError } from '../../src/ts/isContinuityError.ts'
import type { PesState } from '../../src/ts/PesState.ts'
import { pushPesPayload } from '../../src/ts/pushPesPayload.ts'
import { readPat } from '../../src/ts/readPat.ts'
import { readPesPacket } from '../../src/ts/readPesPacket.ts'
import { readPmt } from '../../src/ts/readPmt.ts'
import { readPsiSections } from '../../src/ts/readPsiSections.ts'
import { readTsPacketHeader } from '../../src/ts/readTsPacketHeader.ts'
import { readTsPackets } from '../../src/ts/readTsPackets.ts'
import {
	buildPacket,
	buildPat,
	buildPes,
	buildPmt,
	chunk,
	concat,
	counting,
	packetize,
	withPointer,
} from './tsBytes.ts'

const VIDEO = 0x100
const AUDIO = 0x101
const PMT = 0x1000

type Result = {
	streams: number[][]
	pes: {
		pid: number
		pts: number | undefined
		dts: number | undefined
		payload: number[]
		truncated: boolean
	}[]
	continuityErrors: number[]
}

// The order of a demuxer of step B3, reduced to the readers of step B2.
function demux(chunks: Uint8Array[]): Result {
	const result: Result = { streams: [], pes: [], continuityErrors: [] }
	const reader = createTsPacketReaderState()
	const header = createTsPacketHeader()
	const psi = new Map([
		[0, createPsiSectionState()],
		[PMT, createPsiSectionState()],
	])
	const pes = new Map<number, PesState>()
	const counters = new Map<number, number>()
	let pmtPid = -1

	const onPes = (pid: number) => (bytes: Uint8Array, truncated: boolean) => {
		const packet = readPesPacket(bytes)
		if (!packet) {
			throw new Error('The test stream has a PES packet with no valid header.')
		}
		result.pes.push({
			pid,
			pts: packet.pts,
			dts: packet.dts,
			payload: Array.from(packet.payload),
			truncated,
		})
	}

	for (const data of chunks) {
		readTsPackets(reader, data, (packet, offset) => {
			readTsPacketHeader(packet, offset, header)
			const { pid } = header

			if (isContinuityError(counters.get(pid) ?? -1, header)) {
				result.continuityErrors.push(pid)
			}
			counters.set(pid, header.continuityCounter)

			if (!header.hasPayload) {
				return
			}

			const sections = psi.get(pid)
			if (sections) {
				readPsiSections(
					sections,
					packet,
					header.payloadStart,
					header.payloadEnd,
					header.payloadUnitStart,
					section => {
						if (pid === 0) {
							pmtPid = readPat(section)?.pid ?? -1
						} else if (pid === pmtPid) {
							result.streams = (readPmt(section, 1) ?? []).map(stream => [
								stream.pid,
								stream.streamType,
							])
							for (const stream of result.streams) {
								pes.set(stream[0], createPesState())
							}
						}
					},
				)
				return
			}

			const state = pes.get(pid)
			if (state) {
				pushPesPayload(
					state,
					packet.subarray(header.payloadStart, header.payloadEnd),
					header.payloadUnitStart,
					onPes(pid),
				)
			}
		})
	}

	for (const [pid, state] of pes) {
		flushPes(state, onPes(pid))
	}

	return result
}

const stream = concat([
	buildPacket({ pid: 0, payload: withPointer(buildPat([[1, PMT]])), unitStart: true }),
	buildPacket({
		pid: PMT,
		payload: withPointer(
			buildPmt([
				{ streamType: 0x1b, pid: VIDEO },
				{ streamType: 0x0f, pid: AUDIO },
			]),
		),
		unitStart: true,
	}),
	...packetize(
		VIDEO,
		buildPes(0xe0, counting(700), { pts: 0x1fffff000, dts: 0x1ffffe000, bounded: false }),
	),
	...packetize(AUDIO, buildPes(0xc0, counting(300, 1), { pts: 0x1fffff800 })),
	...packetize(VIDEO, buildPes(0xe0, counting(400, 2), { pts: 3000, dts: 0, bounded: false }), 4),
	...packetize(AUDIO, buildPes(0xc0, counting(300, 3), { pts: 1000 }), 2),
])

describe('TS readers together', () => {
	it('read the streams and the PES packets of a whole input', () => {
		const result = demux([stream])
		deepEqual(result.streams, [
			[VIDEO, 0x1b],
			[AUDIO, 0x0f],
		])
		deepEqual(
			result.pes.map(pes => [pes.pid, pes.pts, pes.dts, pes.payload.length, pes.truncated]),
			[
				[AUDIO, 0x1fffff800, undefined, 300, false],
				[VIDEO, 0x1fffff000, 0x1ffffe000, 700, false],
				[AUDIO, 1000, undefined, 300, false],
				[VIDEO, 3000, 0, 400, false],
			],
		)
		deepEqual(result.pes[1]?.payload, Array.from(counting(700)))
		deepEqual(result.continuityErrors, [])
	})

	it('give the same PES packets for one call and for chunks of 1, 187, 188, and 189 bytes', () => {
		const expected = demux([stream])
		for (const size of [1, 187, 188, 189]) {
			deepEqual(demux(chunk(stream, size)), expected, `chunks of ${size} bytes`)
		}
	})

	it('report the PID of a lost packet', () => {
		const lost = concat([stream.subarray(0, 3 * 188), stream.subarray(4 * 188)])
		equal(demux([lost]).continuityErrors[0], VIDEO)
	})
})
