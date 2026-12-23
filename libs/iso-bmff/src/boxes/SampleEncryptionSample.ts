import type { SampleEncryptionSubsample } from './SampleEncryptionSubsample.ts'

/**
 * One sample of a `senc` box.
 *
 * ISO/IEC 23001-7:2016 - 7.2
 *
 * @public
 */
export type SampleEncryptionSample = {
	/** The initialization vector of the sample, 8 or 16 bytes. `undefined` if the samples are not protected, or if they use a constant initialization vector. */
	initializationVector?: Uint8Array

	/** The clear and protected byte ranges of the sample. `undefined` for a box with no subsample lists. */
	subsamples?: SampleEncryptionSubsample[]
}
