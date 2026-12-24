import { boxBytes, type BoxField } from './wideBoxes.ts'

function sampleEntry(type: string, size: number): [Uint8Array<ArrayBuffer>, DataView] {
	const bytes = new Uint8Array(size)
	const view = new DataView(bytes.buffer)

	view.setUint32(0, size)
	bytes.set(
		[...type].map(char => char.charCodeAt(0)),
		4,
	)
	view.setUint16(14, 1)

	return [bytes, view]
}

// A sample entry of 36 bytes: the box header, then the audio sample entry fields.
export function audioSampleEntryBytes(type: string): Uint8Array<ArrayBuffer> {
	const [bytes, view] = sampleEntry(type, 36)

	view.setUint16(24, 2)
	view.setUint16(26, 16)
	view.setUint32(32, 48000 * 65536)

	return bytes
}

// A sample entry of 86 bytes: the box header, then the visual sample entry fields.
export function visualSampleEntryBytes(type: string): Uint8Array<ArrayBuffer> {
	const [bytes, view] = sampleEntry(type, 86)

	view.setUint16(32, 1920)
	view.setUint16(34, 1080)
	view.setUint32(36, 0x00480000)
	view.setUint32(40, 0x00480000)
	view.setUint16(48, 1)
	view.setUint16(82, 24)
	view.setInt16(84, -1)

	return bytes
}

// The 28 bytes of the fields of an audio sample entry, with the given `entry_version`.
export function audioFields(entryVersion: number): BoxField[] {
	return [
		new Uint8Array(6),
		[1, 2],
		[entryVersion, 2],
		new Uint8Array(6),
		[2, 2],
		[16, 2],
		[0, 4],
		[48000 * 65536, 4],
	]
}

// An esds box with the descriptor tag 0. readEsds returns undefined for it, so the box stays a raw box.
export const ESDS: Uint8Array<ArrayBuffer> = boxBytes('esds', [0, 4], new Uint8Array([0, 1, 0]))
export const SRAT: Uint8Array<ArrayBuffer> = boxBytes('srat', [0, 4], [96000, 4])
// The 16 bytes that a sound description of a QuickTime file has after the 28 bytes, for an `entry_version` of 1.
export const QUICKTIME_1: BoxField[] = [
	[1024, 4],
	[0, 4],
	[0, 4],
	[2, 4],
]
// The 36 bytes for an `entry_version` of 2.
export const QUICKTIME_2: BoxField[] = [...QUICKTIME_1, ...QUICKTIME_1, [0, 4]]

// A full box with an `entry_count` field and the given entries. The default type is `stsd`.
export function parentBytes(
	version: number,
	entries: Uint8Array[],
	flags: number = 0,
	type: string = 'stsd',
): Uint8Array<ArrayBuffer> {
	return boxBytes(type, [version, 1], [flags, 3], [entries.length, 4], ...entries)
}

// An `stsd` box with one entry and a 64-bit size, so its header has 16 bytes.
export function largeStsd(version: number, entry: Uint8Array): Uint8Array<ArrayBuffer> {
	const bytes = boxBytes('stsd', [entry.length + 24, 8], [version, 1], [0, 3], [1, 4], entry)

	new DataView(bytes.buffer).setUint32(0, 1)

	return bytes
}
