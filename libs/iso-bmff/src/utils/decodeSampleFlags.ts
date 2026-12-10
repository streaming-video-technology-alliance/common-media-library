/**
 * The fields of the sample flags of a movie fragment.
 *
 * The sample flags are a 32-bit number in `defaultSampleFlags` of the `trex` and `tfhd` boxes,
 * and in `firstSampleFlags` and `sampleFlags` of the `trun` box.
 *
 * ISO/IEC 14496-12:2026 - 8.8.3.1
 *
 * @public
 */
export type SampleFlags = {
	/** `is_leading`, a value from 0 to 3. */
	isLeading: number
	/** `sample_depends_on`, a value from 0 to 3. The value 2 means that the sample depends on no other sample. */
	sampleDependsOn: number
	/** `sample_is_depended_on`, a value from 0 to 3. */
	sampleIsDependedOn: number
	/** `sample_has_redundancy`, a value from 0 to 3. */
	sampleHasRedundancy: number
	/** `sample_padding_value`, a value from 0 to 7. */
	samplePaddingValue: number
	/** `sample_is_non_sync_sample`, 0 or 1. The value 0 means that the sample is a sync sample. */
	sampleIsNonSyncSample: number
	/** `sample_degradation_priority`, a value from 0 to 65535. */
	sampleDegradationPriority: number
}

/**
 * Decodes the sample flags of a movie fragment to their fields.
 *
 * The function does not return the 4 reserved bits.
 *
 * The function does not check its input. The function reads the low 32 bits of the number, as the `>>>` operator does.
 *
 * @param flags - The sample flags, such as `defaultSampleFlags` of a `trex` box.
 * @returns The fields of the sample flags.
 *
 * @example
 * {@includeCode ../../test/sampleFlags.test.ts#example}
 *
 * @public
 */
export function decodeSampleFlags(flags: number): SampleFlags {
	return {
		isLeading: (flags >>> 26) & 3,
		sampleDependsOn: (flags >>> 24) & 3,
		sampleIsDependedOn: (flags >>> 22) & 3,
		sampleHasRedundancy: (flags >>> 20) & 3,
		samplePaddingValue: (flags >>> 17) & 7,
		sampleIsNonSyncSample: (flags >>> 16) & 1,
		sampleDegradationPriority: flags & 0xffff,
	}
}
