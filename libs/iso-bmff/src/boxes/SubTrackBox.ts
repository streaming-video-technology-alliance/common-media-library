import type { ParsedIsoBox } from '../ParsedIsoBox.ts'
import type { IsoInt64 } from '../IsoInt64.ts'

/**
 * Sub Track Box (`strk`).
 *
 * ISO/IEC 14496-12:2026 - 8.13.3
 *
 * @public
 */
export type SubTrackBox<V extends IsoInt64 = number> = {
	type: 'strk'
	boxes: ParsedIsoBox<V>[]
}
