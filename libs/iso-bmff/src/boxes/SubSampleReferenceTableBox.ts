import type { FullBox } from './FullBox.ts'
import type { SubSampleReferenceTableEntry } from './SubSampleReferenceTableEntry.ts'

/**
 * Sub-Sample Reference Table Box (`ssrt`).
 *
 * ISO/IEC 14496-12:2026 - 8.7.10
 *
 * The box has a table of the properties of sub-samples.
 * `referenceIdx` of a sub-sample of a Sub-Sample Information Box (`subs`) of version 2 is the index of an entry in the table.
 * The two boxes have the same `flags` value.
 *
 * @public
 */
export type SubSampleReferenceTableBox = FullBox & {
	type: 'ssrt'
	/** A flag for the size of the entry count in the box: 1 for 7 bits, 0 for 15 bits. */
	isShortRef: number
	/** The entries of the table. The limit is 127 entries if `isShortRef` is 1, and 32767 entries if `isShortRef` is 0. */
	entries: SubSampleReferenceTableEntry[]
}
