import type { FullBox } from './FullBox.ts'
import type { SubSampleReferenceTableEntry } from './SubSampleReferenceTableEntry.ts'

/**
 * Sub-Sample Reference Table Box (`ssrt`).
 *
 * ISO/IEC 14496-12:2026 - 8.7.10
 *
 * The box has a table of the properties of sub-samples.
 * A sub-sample of a `subs` box of version 2 can have `referenceIdx`, the index of an entry in the table.
 * A `subs` box uses the `ssrt` box with the same `flags` value.
 * The `ssrt` box has version 0 only.
 *
 * @public
 */
export type SubSampleReferenceTableBox = FullBox & {
	type: 'ssrt'
	/**
	 * A flag for the size of the entry count in the box.
	 * The entry count has 7 bits if the flag is 1. The entry count has 15 bits if the flag is 0.
	 * `isShortRef` of a `subs` box of version 2 is a separate field, for the size of `referenceIdx`.
	 */
	isShortRef: number
	/**
	 * The entries of the table.
	 * The limit is 127 entries if `isShortRef` is 1. The limit is 32767 entries if `isShortRef` is 0.
	 */
	entries: SubSampleReferenceTableEntry[]
}
