/**
 * AVC Configuration Box (`avcC`).
 *
 * ISO/IEC 14496-15 defines the box. The layout follows `VCConfigAtom.c` of the MPEG reference software.
 *
 * @public
 */
export type AvcConfigurationBox = {
	type: 'avcC'

	/** `configurationVersion`. `readAvcC` reads only a box with the value 1. */
	configurationVersion: number

	/** `AVCProfileIndication` */
	avcProfileIndication: number

	/** `profile_compatibility` */
	profileCompatibility: number

	/** `AVCLevelIndication` */
	avcLevelIndication: number

	/** 0 to 3. The length field of each NAL unit in a sample has this number of bytes plus 1. */
	lengthSizeMinusOne: number

	/** The sequence parameter sets. At most 31 NAL units of at most 65,535 bytes each. The reader returns views of the input. */
	sequenceParameterSets: Uint8Array[]

	/** The picture parameter sets. At most 255 NAL units of at most 65,535 bytes each. The reader returns views of the input. */
	pictureParameterSets: Uint8Array[]

	/**
	 * `chroma_format`, from 0 to 3. `readAvcC` sets the field only if the box has bytes after the picture parameter sets.
	 * `writeAvcC` writes the last four fields only if the field is not `undefined`.
	 */
	chromaFormat?: number

	/** `bit_depth_luma_minus8`, from 0 to 7. `writeAvcC` requires the field if `chromaFormat` is not `undefined`. */
	bitDepthLumaMinus8?: number

	/** `bit_depth_chroma_minus8`, from 0 to 7. `writeAvcC` requires the field if `chromaFormat` is not `undefined`. */
	bitDepthChromaMinus8?: number

	/**
	 * The sequence parameter set extensions. At most 255 NAL units of at most 65,535 bytes each.
	 * The reader returns views of the input. The default of `writeAvcC` is an empty list.
	 */
	sequenceParameterSetExts?: Uint8Array[]
}
