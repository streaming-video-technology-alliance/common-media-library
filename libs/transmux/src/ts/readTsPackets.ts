import { TransmuxError } from '../TransmuxError.ts'
import { TRANSMUX_ERROR_CODE_SYNC_BYTE_MISSING } from '../TransmuxErrorCode.ts'
import { TS_PACKET_LENGTH } from './TS_PACKET_LENGTH.ts'
import type { TsPacketReaderState } from './TsPacketReaderState.ts'

const SYNC_BYTE = 0x47

function checkSyncByte(packet: Uint8Array, offset: number, position: string): void {
	const value = packet[offset]
	if (value !== SYNC_BYTE) {
		throw new TransmuxError(
			TRANSMUX_ERROR_CODE_SYNC_BYTE_MISSING,
			`TS sync_byte at ${position}: expected 0x47, received 0x${Number(value).toString(16)}`,
		)
	}
}

/**
 * Calls `onPacket` for each complete 188-byte packet of `data`.
 *
 * A packet inside `data` is passed as `data` and its offset, with no copy.
 * A packet that starts in an earlier call is joined into one new array of 188 bytes and passed with offset 0.
 * The bytes after the last complete packet stay in `state` as a view of `data`,
 * so the caller must not change `data` before the next call.
 *
 * Throws a `TransmuxError` with the code `SYNC_BYTE_MISSING` if a packet does not start with 0x47.
 *
 * @param state - The state of the reader. The caller owns it.
 * @param data - The next bytes of the stream.
 * @param onPacket - Receives the buffer and the offset of each packet.
 *
 * @internal
 */
export function readTsPackets(
	state: TsPacketReaderState,
	data: Uint8Array,
	onPacket: (packet: Uint8Array, offset: number) => void,
): void {
	let offset = 0
	const partial = state.partial

	if (partial) {
		const needed = TS_PACKET_LENGTH - partial.length

		if (data.length < needed) {
			const joined = new Uint8Array(partial.length + data.length)
			joined.set(partial)
			joined.set(data, partial.length)
			state.partial = joined
			return
		}

		const packet = new Uint8Array(TS_PACKET_LENGTH)
		packet.set(partial)
		packet.set(data.subarray(0, needed), partial.length)
		state.partial = undefined
		checkSyncByte(packet, 0, 'a packet that starts in an earlier call')
		onPacket(packet, 0)
		offset = needed
	}

	const end = data.length - TS_PACKET_LENGTH

	while (offset <= end) {
		checkSyncByte(data, offset, `byte ${offset} of the input`)
		onPacket(data, offset)
		offset += TS_PACKET_LENGTH
	}

	if (offset < data.length) {
		checkSyncByte(data, offset, `byte ${offset} of the input`)
		state.partial = data.subarray(offset)
	}
}
