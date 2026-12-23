import { checkUint } from '../cursor/checkUint.ts'
import type { SampleFlags } from './decodeSampleFlags.ts'

/**
 * Encodes the fields of the sample flags of a movie fragment to a 32-bit number.
 *
 * A missing field is 0. A field with the value `undefined` or `null` is a missing field. The 4 reserved bits are 0.
 *
 * @param flags - The fields of the sample flags.
 * @returns The sample flags, for `defaultSampleFlags`, `firstSampleFlags`, or `sampleFlags`.
 *
 * @throws RangeError if a field is not an integer of its range. The message has the field, the range, and the received value.
 *
 * @example
 * {@includeCode ../../test/sampleFlags.test.ts#example}
 *
 * @public
 */
export function encodeSampleFlags(flags: Partial<SampleFlags>): number {
	return (
		(checkUint('isLeading', flags.isLeading ?? 0, 3) << 26) |
		(checkUint('sampleDependsOn', flags.sampleDependsOn ?? 0, 3) << 24) |
		(checkUint('sampleIsDependedOn', flags.sampleIsDependedOn ?? 0, 3) << 22) |
		(checkUint('sampleHasRedundancy', flags.sampleHasRedundancy ?? 0, 3) << 20) |
		(checkUint('samplePaddingValue', flags.samplePaddingValue ?? 0, 7) << 17) |
		(checkUint('sampleIsNonSyncSample', flags.sampleIsNonSyncSample ?? 0, 1) << 16) |
		checkUint('sampleDegradationPriority', flags.sampleDegradationPriority ?? 0, 0xffff)
	)
}
