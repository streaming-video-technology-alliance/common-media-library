import type { TsPacketReaderState } from './TsPacketReaderState.ts'

/**
 * Creates the state of `readTsPackets`. A new state removes a partial packet.
 *
 * @internal
 */
export function createTsPacketReaderState(): TsPacketReaderState {
	return { partial: undefined }
}
