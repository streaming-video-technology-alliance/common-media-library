/**
 * The fields of an H.264 sequence parameter set (SPS) that the transmuxer uses.
 *
 * @internal
 */
export type AvcSps = {
	/** The `profile_idc`. */
	readonly profileIdc: number
	/** The byte after `profile_idc`: the `constraint_set` flags and the reserved bits. */
	readonly constraintSetFlags: number
	/** The `level_idc`. */
	readonly levelIdc: number
	/** The `seq_parameter_set_id`. */
	readonly seqParameterSetId: number
	/** The `chroma_format_idc`. The value is 1 if the profile has no such field. */
	readonly chromaFormatIdc: number
	/** The `bit_depth_luma_minus8`. The value is 0 if the profile has no such field. */
	readonly bitDepthLumaMinus8: number
	/** The `bit_depth_chroma_minus8`. The value is 0 if the profile has no such field. */
	readonly bitDepthChromaMinus8: number
	/** The width in luma samples, after the frame cropping. */
	readonly width: number
	/** The height in luma samples, after the frame cropping. */
	readonly height: number
	/** The horizontal part of the sample aspect ratio of the VUI parameters. `undefined` if the SPS states no ratio. */
	readonly hSpacing: number | undefined
	/** The vertical part of the sample aspect ratio of the VUI parameters. `undefined` if the SPS states no ratio. */
	readonly vSpacing: number | undefined
}
