export type HeaderOptions = {
	id?: number
	layer?: number
	crc?: boolean
	profile?: number
	index?: number
	channels?: number
	frameLength?: number
	blocks?: number
	syncword?: number
}

/** Build the 7 or 9 header bytes. */
export function buildHeader(options: HeaderOptions = {}): Uint8Array {
	const {
		id = 0,
		layer = 0,
		crc = false,
		profile = 1,
		index = 4,
		channels = 2,
		frameLength = 20,
		blocks = 0,
		syncword = 0xfff,
	} = options
	const bytes = [
		syncword >> 4,
		((syncword & 15) << 4) | (id << 3) | (layer << 1) | (crc ? 0 : 1),
		(profile << 6) | (index << 2) | (channels >> 2),
		((channels & 3) << 6) | (frameLength >> 11),
		(frameLength >> 3) & 0xff,
		((frameLength & 7) << 5) | 0x1f,
		0xfc | blocks,
	]
	if (crc) {
		bytes.push(0xaa, 0xbb)
	}
	return new Uint8Array(bytes)
}
