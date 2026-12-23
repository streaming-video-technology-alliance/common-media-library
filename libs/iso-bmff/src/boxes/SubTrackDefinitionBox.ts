import type { ParsedIsoBox } from '../ParsedIsoBox.ts'
import type { IsoInt64 } from '../IsoInt64.ts'

/**
 * Sub Track Definition Box (`strd`).
 *
 * ISO/IEC 14496-12:2026 - 8.13.5
 *
 * @public
 */
export type SubTrackDefinitionBox<V extends IsoInt64 = number> = {
	type: 'strd'
	boxes: ParsedIsoBox<V>[]
}
