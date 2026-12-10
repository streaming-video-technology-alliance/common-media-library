/**
 * The `track_enabled` flag of the `tkhd` box. The track is enabled.
 *
 * ISO/IEC 14496-12:2026 - 8.3.2.3
 *
 * @public
 */
export const TKHD_TRACK_ENABLED = 0x000001

/**
 * The `track_in_movie` flag of the `tkhd` box. The track is part of the presentation.
 *
 * ISO/IEC 14496-12:2026 - 8.3.2.3
 *
 * @public
 */
export const TKHD_TRACK_IN_MOVIE = 0x000002

/**
 * The `track_in_preview` flag of the `tkhd` box.
 *
 * ISO/IEC 14496-12:2026 - 8.3.2.3
 *
 * @public
 */
export const TKHD_TRACK_IN_PREVIEW = 0x000004

/**
 * The `track_size_is_aspect_ratio` flag of the `tkhd` box. `width` and `height` state an aspect ratio, not a size in pixels.
 *
 * ISO/IEC 14496-12:2026 - 8.3.2.3
 *
 * @public
 */
export const TKHD_TRACK_SIZE_IS_ASPECT_RATIO = 0x000008
