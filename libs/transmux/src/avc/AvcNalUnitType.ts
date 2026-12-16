/**
 * The `nal_unit_type` of a coded slice of a non-IDR picture.
 *
 * @internal
 */
export const AVC_NAL_UNIT_TYPE_NON_IDR_SLICE = 1 as const

/**
 * The `nal_unit_type` of a coded slice of an IDR picture.
 *
 * @internal
 */
export const AVC_NAL_UNIT_TYPE_IDR_SLICE = 5 as const

/**
 * The `nal_unit_type` of a supplemental enhancement information (SEI) NAL unit.
 *
 * @internal
 */
export const AVC_NAL_UNIT_TYPE_SEI = 6 as const

/**
 * The `nal_unit_type` of a sequence parameter set (SPS).
 *
 * @internal
 */
export const AVC_NAL_UNIT_TYPE_SPS = 7 as const

/**
 * The `nal_unit_type` of a picture parameter set (PPS).
 *
 * @internal
 */
export const AVC_NAL_UNIT_TYPE_PPS = 8 as const

/**
 * The `nal_unit_type` of an access unit delimiter (AUD).
 *
 * @internal
 */
export const AVC_NAL_UNIT_TYPE_AUD = 9 as const

/**
 * A `nal_unit_type` that the transmuxer reads.
 *
 * @internal
 */
export type AvcNalUnitType =
	| typeof AVC_NAL_UNIT_TYPE_NON_IDR_SLICE
	| typeof AVC_NAL_UNIT_TYPE_IDR_SLICE
	| typeof AVC_NAL_UNIT_TYPE_SEI
	| typeof AVC_NAL_UNIT_TYPE_SPS
	| typeof AVC_NAL_UNIT_TYPE_PPS
	| typeof AVC_NAL_UNIT_TYPE_AUD
