import { emitPes } from './emitPes.ts'
import type { PesCallback } from './PesCallback.ts'
import type { PesState } from './PesState.ts'

/**
 * Ends the PES packet in progress at the end of the input and calls `onPes` with it.
 * A PES packet with a PES_packet_length of 0 is complete. A shorter packet than its PES_packet_length is truncated.
 *
 * @param state - The state of the PID. The caller owns it.
 * @param onPes - Receives the PES packet.
 *
 * @internal
 */
export function flushPes(state: PesState, onPes: PesCallback): void {
	if (state.length > 0) {
		emitPes(state, onPes)
	}
}
