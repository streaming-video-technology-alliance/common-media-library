/**
 * The `data-offset-present` flag (0x000001) of the `trun` box. The box has `dataOffset`.
 *
 * ISO/IEC 14496-12:2026 - 8.8.8.1
 *
 * @example
 * {@includeCode ../../test/flagNames.test.ts#example}
 *
 * @public
 */
export const TRUN_DATA_OFFSET_PRESENT = 0x000001

/**
 * The `first-sample-flags-present` flag (0x000004) of the `trun` box. The box has `firstSampleFlags`.
 *
 * ISO/IEC 14496-12:2026 - 8.8.8.1
 *
 * @example
 * {@includeCode ../../test/flagNames.test.ts#example}
 *
 * @public
 */
export const TRUN_FIRST_SAMPLE_FLAGS_PRESENT = 0x000004

/**
 * The `sample-duration-present` flag (0x000100) of the `trun` box. Each sample has `sampleDuration`.
 *
 * ISO/IEC 14496-12:2026 - 8.8.8.1
 *
 * @example
 * {@includeCode ../../test/flagNames.test.ts#example}
 *
 * @public
 */
export const TRUN_SAMPLE_DURATION_PRESENT = 0x000100

/**
 * The `sample-size-present` flag (0x000200) of the `trun` box. Each sample has `sampleSize`.
 *
 * ISO/IEC 14496-12:2026 - 8.8.8.1
 *
 * @example
 * {@includeCode ../../test/flagNames.test.ts#example}
 *
 * @public
 */
export const TRUN_SAMPLE_SIZE_PRESENT = 0x000200

/**
 * The `sample-flags-present` flag (0x000400) of the `trun` box. Each sample has `sampleFlags`.
 *
 * ISO/IEC 14496-12:2026 - 8.8.8.1
 *
 * @example
 * {@includeCode ../../test/flagNames.test.ts#example}
 *
 * @public
 */
export const TRUN_SAMPLE_FLAGS_PRESENT = 0x000400

/**
 * The `sample-composition-time-offsets-present` flag (0x000800) of the `trun` box. Each sample has `sampleCompositionTimeOffset`.
 *
 * ISO/IEC 14496-12:2026 - 8.8.8.1
 *
 * @example
 * {@includeCode ../../test/flagNames.test.ts#example}
 *
 * @public
 */
export const TRUN_SAMPLE_COMPOSITION_TIME_OFFSETS_PRESENT = 0x000800
