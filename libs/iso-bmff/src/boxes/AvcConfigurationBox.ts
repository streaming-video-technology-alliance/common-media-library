/**
 * AVC Configuration Box (`avcC`).
 *
 * ISO/IEC 14496-15:2004 - 5.2.4.1.1 and 5.3.4.1.2
 *
 * The three number fields `chromaFormat`, `bitDepthLumaMinus8`, and `bitDepthChromaMinus8` are all present or all missing.
 * A box of the profiles 66, 77, and 88 does not have them. Later editions of ISO/IEC 14496-15 define them for the other profiles.
 *
 * @public
 */
export type AvcConfigurationBox = {
	type: 'avcC'

	/** The version of the record. The value is 1. */
	configurationVersion: number

	/** The profile, which is byte 1 of the sequence parameter set. */
	avcProfileIndication: number

	/** The constraint flags, which are byte 2 of the sequence parameter set. */
	profileCompatibility: number

	/** The level, which is byte 3 of the sequence parameter set. */
	avcLevelIndication: number

	/** The number of bytes of the length field before each NAL unit of a sample, minus 1. The value is 0, 1, or 3. */
	lengthSizeMinusOne: number

	/** The sequence parameter sets, in the ascending order of their identifiers. At most 31 NAL units of at most 65535 bytes each. */
	sequenceParameterSetNalUnit: Uint8Array[]

	/** The picture parameter sets, in the ascending order of their identifiers. At most 255 NAL units of at most 65535 bytes each. */
	pictureParameterSetNalUnit: Uint8Array[]

	/** The chroma format, from 0 to 3. `undefined` for a box that ends after the picture parameter sets. */
	chromaFormat?: number

	/** The bit depth of the luma samples minus 8, from 0 to 4. */
	bitDepthLumaMinus8?: number

	/** The bit depth of the chroma samples minus 8, from 0 to 4. */
	bitDepthChromaMinus8?: number

	/** The sequence parameter set extensions. At most 255 NAL units of at most 65535 bytes each. `writeAvcC` writes a count of 0 for a missing value. */
	sequenceParameterSetExtNalUnit?: Uint8Array[]
}
