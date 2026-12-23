import type { FullBox } from './FullBox.ts'

/**
 * Sample Encryption Box (`senc`).
 *
 * ISO/IEC 23001-7:2016 - 7.2
 *
 * The box does not have the size of the initialization vectors, so `data` has the samples as bytes.
 * `decodeSencSamples` returns the samples. `encodeSencSamples` creates the box from the samples.
 *
 * @public
 */
export type SampleEncryptionBox = FullBox & {
	type: 'senc'

	/** The number of samples in `data`. */
	sampleCount: number

	/** The bytes after `sample_count`. The reader returns a view of the input. */
	data: Uint8Array
}
