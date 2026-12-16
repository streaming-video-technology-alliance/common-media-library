import type { PesState } from './PesState.ts'

/**
 * Creates the state of `pushPesPayload` for one PID. A new state removes a partial PES packet.
 *
 * @internal
 */
export function createPesState(): PesState {
	return { pieces: [], length: 0, expected: -1 }
}
