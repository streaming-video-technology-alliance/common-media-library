import { deepEqual, equal, ok, throws } from 'node:assert'
import { describe, it } from 'vite-plus/test'
import { TransmuxError } from '../../src/TransmuxError.ts'
import { createTsPacketReaderState } from '../../src/ts/createTsPacketReaderState.ts'
import { readTsPackets } from '../../src/ts/readTsPackets.ts'
import { buildPacket, chunk, concat, counting } from './tsBytes.ts'

const ignore = (): number => 0

function collect(chunks: Uint8Array[]): number[][] {
	const state = createTsPacketReaderState()
	const packets: number[][] = []
	for (const data of chunks) {
		readTsPackets(state, data, (packet, offset) => {
			packets.push(Array.from(packet.subarray(offset, offset + 188)))
		})
	}
	return packets
}

function isSyncError(error: unknown): boolean {
	return error instanceof TransmuxError && error.code === 'SYNC_BYTE_MISSING'
}

const stream = concat([
	buildPacket({ pid: 0x100, payload: counting(184), unitStart: true }),
	buildPacket({ pid: 0x100, payload: counting(184, 7), counter: 1 }),
	buildPacket({ pid: 0x101, payload: counting(50, 3), unitStart: true }),
	buildPacket({ pid: 0x100, payload: counting(184, 9), counter: 2 }),
])

describe('readTsPackets', () => {
	it('passes each packet as the input and its offset, with no copy', () => {
		const state = createTsPacketReaderState()
		const offsets: number[] = []
		readTsPackets(state, stream, (packet, offset) => {
			equal(packet, stream)
			offsets.push(offset)
		})
		deepEqual(offsets, [0, 188, 376, 564])
		equal(state.partial, undefined)
	})

	it('gives the same packets for one call and for chunks of 1, 187, 188, and 189 bytes', () => {
		const expected = collect([stream])
		equal(expected.length, 4)
		for (const size of [1, 187, 188, 189]) {
			deepEqual(collect(chunk(stream, size)), expected, `chunks of ${size} bytes`)
		}
	})

	it('keeps a truncated packet at the end of the input in the state', () => {
		const state = createTsPacketReaderState()
		let count = 0
		readTsPackets(state, stream.subarray(0, 188 + 100), () => count++)
		equal(count, 1)
		equal(state.partial?.length, 100)
		equal(state.partial?.[0], 0x47)
	})

	it('throws SYNC_BYTE_MISSING for a lost sync byte inside the input', () => {
		const broken = stream.slice()
		broken[376] = 0x00
		let count = 0
		throws(() => readTsPackets(createTsPacketReaderState(), broken, () => count++), isSyncError)
		equal(count, 2)
	})

	it('throws SYNC_BYTE_MISSING for a lost sync byte at the start of a truncated packet', () => {
		const broken = stream.slice(0, 200)
		broken[188] = 0x12
		throws(() => readTsPackets(createTsPacketReaderState(), broken, ignore), isSyncError)
	})

	it('throws SYNC_BYTE_MISSING for input that does not start a packet after a partial packet', () => {
		const state = createTsPacketReaderState()
		readTsPackets(state, stream.subarray(0, 100), ignore)
		throws(() => readTsPackets(state, stream.subarray(100 + 88 + 1), ignore), isSyncError)
	})

	it('names the received value in the message', () => {
		throws(
			() => readTsPackets(createTsPacketReaderState(), new Uint8Array(188).fill(0x46), ignore),
			(error: unknown) =>
				error instanceof TransmuxError && /expected 0x47, received 0x46/.test(error.message),
		)
	})

	it('joins a packet that spans calls into a new array', () => {
		const state = createTsPacketReaderState()
		const buffers: Uint8Array[] = []
		readTsPackets(state, stream.subarray(0, 100), ignore)
		readTsPackets(state, stream.subarray(100), packet => buffers.push(packet))
		ok(buffers[0] !== stream)
		equal(buffers[0]?.length, 188)
	})
})
