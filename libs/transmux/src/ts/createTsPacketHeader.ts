import type { TsPacketHeader } from './TsPacketHeader.ts'

/**
 * Creates an empty header object for `readTsPacketHeader`.
 *
 * @internal
 */
export function createTsPacketHeader(): TsPacketHeader {
	return {
		transportError: false,
		payloadUnitStart: false,
		pid: 0,
		continuityCounter: 0,
		discontinuity: false,
		randomAccess: false,
		hasPayload: false,
		payloadStart: 0,
		payloadEnd: 0,
		invalidAdaptationField: false,
	}
}
