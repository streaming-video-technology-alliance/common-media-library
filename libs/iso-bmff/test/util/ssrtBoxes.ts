import type { SubSampleReferenceTableEntry } from '@svta/cml-iso-bmff'
import { boxBytes } from './wideBoxes.ts'

/**
 * An `ssrt` box with a 7-bit entry count.
 * The three entries are: no optional field, both optional fields, and a priority only.
 */
export const SHORT_TABLE: Uint8Array<ArrayBuffer> = boxBytes(
	'ssrt',
	[0, 1],
	[0, 3],
	[0x83, 1],
	[0x80, 1],
	[0x78, 1],
	[9, 1],
	[0x8000000a, 4],
	[0xd0, 1],
	[255, 1],
)

/**
 * An `ssrt` box with a 15-bit entry count.
 * The two entries are: 2 bytes of codec parameters only, and no optional field.
 */
export const LONG_TABLE: Uint8Array<ArrayBuffer> = boxBytes(
	'ssrt',
	[0, 1],
	[0, 3],
	[2, 2],
	[0x28, 1],
	[0x1234, 2],
	[0, 1],
)

/** The byte count and the value of `codecSpecificParameters` for each `cspLengthMinus1`. */
export const CODEC_PARAMETER_CASES = [
	[1, 0xab],
	[2, 0xabcd],
	[3, 0xabcdef],
	[4, 0xabcdef01],
] as const

/** An `ssrt` box with one entry that has `length` bytes of codec parameters. */
export function codecParameterTable(length: 1 | 2 | 3 | 4, value: number): Uint8Array<ArrayBuffer> {
	return boxBytes(
		'ssrt',
		[0, 1],
		[0, 3],
		[0x81, 1],
		[0x20 | ((length - 1) << 3), 1],
		[value, length],
	)
}

/** An `ssrt` box with `count` entries that have no optional field. */
export function emptyEntryTable(count: number, isShortRef: 0 | 1): Uint8Array<ArrayBuffer> {
	return boxBytes(
		'ssrt',
		[0, 1],
		[0, 3],
		isShortRef ? [0x80 | count, 1] : [count, 2],
		new Uint8Array(count),
	)
}

/** The entry count and `isShortRef` at each limit of the entry count. */
export const ENTRY_COUNT_CASES = [
	[0, 1],
	[127, 1],
	[0, 0],
	[300, 0],
	[32767, 0],
] as const

/** An entry with no optional field, as the reader returns it. */
export const EMPTY_ENTRY: SubSampleReferenceTableEntry = {
	discardable: 0,
	cspLengthMinus1: 0,
	subsamplePriority: undefined,
	codecSpecificParameters: undefined,
}

/** `count` entries with no optional field. */
export function emptyEntries(count: number): SubSampleReferenceTableEntry[] {
	return Array.from({ length: count }, () => EMPTY_ENTRY)
}
