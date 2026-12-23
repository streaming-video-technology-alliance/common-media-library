import type { IsoInt64 } from '../IsoInt64.ts'
import type { FullBox } from './FullBox.ts'

/**
 * Sample Auxiliary Information Offsets Box (`saio`).
 *
 * ISO/IEC 14496-12:2026 - 8.7.9
 *
 * @public
 */
export type SampleAuxiliaryInformationOffsetsBox<V extends IsoInt64 = number> = FullBox & {
	type: 'saio'

	/** The four-character code of the auxiliary information, such as `cenc`. The box has the field if `flags` has bit 0x000001. */
	auxInfoType?: string

	/** The stream of the auxiliary information. The box has the field if `flags` has bit 0x000001. */
	auxInfoTypeParameter?: number

	/**
	 * The offset of the auxiliary information of each chunk or track run. One offset is valid for contiguous information.
	 * In a `traf` box, an offset is relative to the base offset of the `tfhd` box.
	 * An offset has 32 bits in a box of version 0, and 64 bits in a box of version 1.
	 */
	offset: V[]
}
