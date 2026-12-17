import { emitPes } from './emitPes.ts'
import type { PesCallback } from './PesCallback.ts'
import type { PesState } from './PesState.ts'

// The packet_start_code_prefix, the stream_id, and the PES_packet_length.
const FIXED_HEADER_LENGTH = 6

function readExpected(state: PesState): number {
	let index = 0
	let high = 0

	for (const piece of state.pieces) {
		for (let i = 0; i < piece.length; i++, index++) {
			if (index === 4) {
				high = piece[i]
			} else if (index === 5) {
				const length = (high << 8) | piece[i]
				return length === 0 ? 0 : FIXED_HEADER_LENGTH + length
			}
		}
	}

	return -1
}

/**
 * Adds the payload of one TS packet to the PES packet of its PID.
 * Calls `onPes` for each PES packet that this payload completes.
 *
 * A payload_unit_start_indicator ends the PES packet in progress and starts a new one.
 * A PES packet with a PES_packet_length other than 0 also ends when it has that length.
 * The payload of a packet with no PES packet in progress is not read. Examples are the bytes
 * after the end of a PES packet and a payload before the first payload_unit_start_indicator of the PID.
 * A PES packet with a PES_packet_length of 0 ends only at the next payload_unit_start_indicator or at `flushPes`.
 * The caller checks that such a PES packet belongs to a video stream.
 *
 * `state` keeps views of the input until the PES packet ends, so the caller must not change the input before then.
 *
 * Source: ITU-T H.222.0 (08/2023), which is also ISO/IEC 13818-1:2023, clause 2.4.3.3 for the
 * payload_unit_start_indicator and clause 2.4.3.7 for the PES_packet_length.
 *
 * @param state - The state of the PID. The caller owns it.
 * @param payload - The payload of the TS packet.
 * @param unitStart - The payload_unit_start_indicator of the TS packet.
 * @param onPes - Receives each complete PES packet.
 * @returns `true` if `payload` has bytes after the end of the PES packet that it completes. Those bytes are not read.
 *
 * @internal
 */
export function pushPesPayload(
	state: PesState,
	payload: Uint8Array,
	unitStart: boolean,
	onPes: PesCallback,
): boolean {
	if (unitStart) {
		if (state.length > 0) {
			emitPes(state, onPes)
		}
	} else if (state.length === 0) {
		return false
	}

	if (payload.length === 0) {
		return false
	}

	state.pieces.push(payload)
	state.length += payload.length

	if (state.expected < 0 && state.length >= FIXED_HEADER_LENGTH) {
		state.expected = readExpected(state)
	}

	if (state.expected > 0 && state.length >= state.expected) {
		const extra = state.length > state.expected

		emitPes(state, onPes)
		return extra
	}

	return false
}
