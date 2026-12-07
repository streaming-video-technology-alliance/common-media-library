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
