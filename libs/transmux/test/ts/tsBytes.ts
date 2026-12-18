// Builders of TS, PSI, and PES bytes for the tests of the TS readers.

export type PacketOptions = {
	pid: number
	payload?: Uint8Array
	unitStart?: boolean
	counter?: number
	discontinuity?: boolean
	randomAccess?: boolean
	/** Writes adaptation_field_control 10 with no payload. */
	adaptationOnly?: boolean
}

/** One 188-byte packet. A payload shorter than 184 bytes gets an adaptation field with stuffing bytes. */
export function buildPacket(options: PacketOptions): Uint8Array {
	const payload = options.payload ?? new Uint8Array(0)
	const packet = new Uint8Array(188)
	const needsAdaptation =
		options.adaptationOnly || options.discontinuity || options.randomAccess || payload.length < 184
	const control = options.adaptationOnly ? 0x20 : needsAdaptation ? 0x30 : 0x10

	packet[0] = 0x47
	packet[1] = (options.unitStart ? 0x40 : 0) | ((options.pid >> 8) & 0x1f)
	packet[2] = options.pid & 0xff
	packet[3] = control | ((options.counter ?? 0) & 0x0f)

	if (!needsAdaptation) {
		packet.set(payload, 4)
		return packet
	}

	const adaptationLength = 183 - payload.length
	packet[4] = adaptationLength
	if (adaptationLength > 0) {
		packet[5] = (options.discontinuity ? 0x80 : 0) | (options.randomAccess ? 0x40 : 0)
		packet.fill(0xff, 6, 5 + adaptationLength)
	}
	packet.set(payload, 5 + adaptationLength)
	return packet
}

/** Splits `data` into the payloads of packets of one PID. */
export function packetize(pid: number, data: Uint8Array, firstCounter = 0): Uint8Array[] {
	const packets: Uint8Array[] = []
	for (let offset = 0, counter = firstCounter; offset < data.length; offset += 184, counter++) {
		packets.push(
			buildPacket({
				pid,
				payload: data.subarray(offset, offset + 184),
				unitStart: offset === 0,
				counter,
			}),
		)
	}
	return packets
}

/** The fields of a long section header. `id` is the transport_stream_id of a PAT and the program_number of a PMT. */
export type SectionFields = {
	id?: number
	version?: number
	sectionNumber?: number
	lastSectionNumber?: number
}

// The delay elements z(i) of Figure A.1 whose output goes through an adder to z(i + 1).
const CRC_ADDERS = [0, 1, 3, 4, 6, 7, 9, 10, 11, 15, 21, 22, 25]

/**
 * The CRC decoder model of Annex A of ITU-T H.222.0, with one array entry for each delay element.
 * Returns the outputs of the 32 delay elements after the last bit of `bytes`, with z(31) as the most significant bit.
 */
export function crc32(bytes: Uint8Array): number {
	let z = new Array<number>(32).fill(1)
	for (const byte of bytes) {
		for (let bit = 7; bit >= 0; bit--) {
			const input = ((byte >> bit) & 1) ^ z[31]
			const next = [input]
			for (let i = 0; i < 31; i++) {
				next.push(CRC_ADDERS.includes(i) ? z[i] ^ input : z[i])
			}
			z = next
		}
	}
	return z.reduceRight((value, output) => value * 2 + output, 0)
}

/**
 * Writes the CRC_32 of a section whose other bytes a test changed. Returns the section.
 * The section ends at its section_length, or at the end of `section` if the length states more bytes.
 */
export function writeCrc32(section: Uint8Array): Uint8Array {
	const end = Math.min(section.length, 3 + (((section[1] & 0x03) << 8) | section[2]))
	const value = crc32(section.subarray(0, end - 4))
	section.set([value / 0x1000000, (value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff], end - 4)
	return section
}

/** A PSI section with a long header, `body` after the last_section_number, and its CRC_32. */
export function buildSection(
	tableId: number,
	body: number[],
	current = true,
	fields: SectionFields = {},
): Uint8Array {
	const { id = 1, version = 0, sectionNumber = 0, lastSectionNumber = 0 } = fields
	const sectionLength = 5 + body.length + 4
	const section = new Uint8Array([
		tableId,
		0xb0 | ((sectionLength >> 8) & 0x0f),
		sectionLength & 0xff,
		id >> 8,
		id & 0xff,
		0xc0 | (version << 1) | (current ? 1 : 0),
		sectionNumber,
		lastSectionNumber,
		...body,
		0,
		0,
		0,
		0,
	])
	const value = crc32(section.subarray(0, section.length - 4))
	section.set(
		[value / 0x1000000, (value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff],
		section.length - 4,
	)
	return section
}

/** A pointer_field of 0 followed by `section`. */
export function withPointer(section: Uint8Array): Uint8Array {
	const payload = new Uint8Array(section.length + 1)
	payload.set(section, 1)
	return payload
}

/** A PAT with the given program_number and PID pairs. */
export function buildPat(programs: [number, number][], fields?: SectionFields): Uint8Array {
	const body: number[] = []
	for (const [program, pid] of programs) {
		body.push(program >> 8, program & 0xff, 0xe0 | (pid >> 8), pid & 0xff)
	}
	return buildSection(0x00, body, true, fields)
}

/** A PMT with the given streams. */
export function buildPmt(
	streams: { streamType: number; pid: number; descriptors?: number[] }[],
	current = true,
	fields?: SectionFields,
): Uint8Array {
	const body: number[] = [0xe1, 0x00, 0xf0, 0x00]
	for (const { streamType, pid, descriptors = [] } of streams) {
		body.push(
			streamType,
			0xe0 | (pid >> 8),
			pid & 0xff,
			0xf0 | (descriptors.length >> 8),
			descriptors.length & 0xff,
		)
		body.push(...descriptors)
	}
	return buildSection(0x02, body, current, fields)
}

/** The 5-byte field of a 33-bit timestamp with the given 4-bit prefix. */
export function encodeTimestamp(prefix: number, value: number): number[] {
	const high = Math.floor(value / 0x40000000) & 0x07
	const low = value % 0x40000000
	return [
		(prefix << 4) | (high << 1) | 1,
		(low >> 22) & 0xff,
		(((low >> 15) & 0x7f) << 1) | 1,
		(low >> 7) & 0xff,
		((low & 0x7f) << 1) | 1,
	]
}

/** A PES packet with an optional header. `bounded` writes the PES_packet_length, otherwise 0. */
export function buildPes(
	streamId: number,
	payload: Uint8Array,
	options: { pts?: number; dts?: number; bounded?: boolean } = {},
): Uint8Array {
	const timestamps: number[] = []
	let flags = 0
	if (options.pts !== undefined && options.dts !== undefined) {
		flags = 0xc0
		timestamps.push(...encodeTimestamp(0x3, options.pts), ...encodeTimestamp(0x1, options.dts))
	} else if (options.pts !== undefined) {
		flags = 0x80
		timestamps.push(...encodeTimestamp(0x2, options.pts))
	}
	const length = 3 + timestamps.length + payload.length
	const pes = new Uint8Array(6 + length)
	const declared = options.bounded === false ? 0 : length
	pes.set([
		0,
		0,
		1,
		streamId,
		declared >> 8,
		declared & 0xff,
		0x80,
		flags,
		timestamps.length,
		...timestamps,
	])
	pes.set(payload, 9 + timestamps.length)
	return pes
}

/** Bytes 0, 1, 2, ... of the given length, modulo 251. */
export function counting(length: number, start = 0): Uint8Array {
	const bytes = new Uint8Array(length)
	for (let i = 0; i < length; i++) {
		bytes[i] = (start + i) % 251
	}
	return bytes
}

/** Joins arrays into one. */
export function concat(parts: Uint8Array[]): Uint8Array {
	const result = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0))
	let offset = 0
	for (const part of parts) {
		result.set(part, offset)
		offset += part.length
	}
	return result
}

/** Splits `data` into chunks of `size` bytes. */
export function chunk(data: Uint8Array, size: number): Uint8Array[] {
	const chunks: Uint8Array[] = []
	for (let offset = 0; offset < data.length; offset += size) {
		chunks.push(data.subarray(offset, offset + size))
	}
	return chunks
}
