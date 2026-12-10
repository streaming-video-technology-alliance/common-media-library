/**
 * The `base-data-offset-present` flag (0x000001) of the `tfhd` box. The box has `baseDataOffset`.
 *
 * ISO/IEC 14496-12:2026 - 8.8.7.1
 *
 * @public
 */
export const TFHD_BASE_DATA_OFFSET_PRESENT = 0x000001

/**
 * The `sample-description-index-present` flag (0x000002) of the `tfhd` box. The box has `sampleDescriptionIndex`.
 *
 * ISO/IEC 14496-12:2026 - 8.8.7.1
 *
 * @public
 */
export const TFHD_SAMPLE_DESCRIPTION_INDEX_PRESENT = 0x000002

/**
 * The `default-sample-duration-present` flag (0x000008) of the `tfhd` box. The box has `defaultSampleDuration`.
 *
 * ISO/IEC 14496-12:2026 - 8.8.7.1
 *
 * @public
 */
export const TFHD_DEFAULT_SAMPLE_DURATION_PRESENT = 0x000008

/**
 * The `default-sample-size-present` flag (0x000010) of the `tfhd` box. The box has `defaultSampleSize`.
 *
 * ISO/IEC 14496-12:2026 - 8.8.7.1
 *
 * @public
 */
export const TFHD_DEFAULT_SAMPLE_SIZE_PRESENT = 0x000010

/**
 * The `default-sample-flags-present` flag (0x000020) of the `tfhd` box. The box has `defaultSampleFlags`.
 *
 * ISO/IEC 14496-12:2026 - 8.8.7.1
 *
 * @public
 */
export const TFHD_DEFAULT_SAMPLE_FLAGS_PRESENT = 0x000020

/**
 * The `duration-is-empty` flag (0x010000) of the `tfhd` box. The time interval of the track fragment has no samples.
 *
 * ISO/IEC 14496-12:2026 - 8.8.7.1
 *
 * @public
 */
export const TFHD_DURATION_IS_EMPTY = 0x010000

/**
 * The `default-base-is-moof` flag (0x020000) of the `tfhd` box. The base of the data offsets is the first byte of the enclosing `moof` box. The flag has no effect in a box with `TFHD_BASE_DATA_OFFSET_PRESENT`.
 *
 * ISO/IEC 14496-12:2026 - 8.8.7.1
 *
 * @public
 */
export const TFHD_DEFAULT_BASE_IS_MOOF = 0x020000
