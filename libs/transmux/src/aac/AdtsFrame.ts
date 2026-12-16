import type { AdtsHeader } from './AdtsHeader.ts'

/**
 * One ADTS frame.
 *
 * @internal
 */
export type AdtsFrame = {
	/** The parsed header of the frame. */
	readonly header: AdtsHeader
	/** The raw AAC bytes after the header and the CRC. */
	readonly payload: Uint8Array
}
