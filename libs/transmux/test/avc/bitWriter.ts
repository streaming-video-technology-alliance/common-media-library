/**
 * A tiny bit writer for the tests. It writes `u(n)`, `ue(v)`, and `se(v)` codes.
 */
export type BitWriter = {
	readonly bits: number[]
}

export function createBitWriter(): BitWriter {
	return { bits: [] }
}

export function writeU(writer: BitWriter, value: number, count: number): void {
	for (let i = count - 1; i >= 0; i--) {
		writer.bits.push(Math.floor(value / Math.pow(2, i)) % 2)
	}
}

export function writeUe(writer: BitWriter, value: number): void {
	const codeNum = value + 1
	const length = Math.floor(Math.log2(codeNum))
	writeU(writer, 0, length)
	writeU(writer, codeNum, length + 1)
}

export function writeSe(writer: BitWriter, value: number): void {
	writeUe(writer, value > 0 ? 2 * value - 1 : -2 * value)
}

/** Return the bits as bytes. The last byte is padded with zero bits. */
export function toBytes(writer: BitWriter): Uint8Array {
	const bytes = new Uint8Array(Math.ceil(writer.bits.length / 8))
	writer.bits.forEach((bit, i) => {
		bytes[i >> 3] |= bit << (7 - (i % 8))
	})
	return bytes
}

/** Append `rbsp_trailing_bits` and return the bytes of the RBSP. */
export function toRbsp(writer: BitWriter): Uint8Array {
	writeU(writer, 1, 1)
	while (writer.bits.length % 8 !== 0) {
		writeU(writer, 0, 1)
	}
	return toBytes(writer)
}

/** Insert an emulation prevention byte after each 0x0000 that precedes a byte of 0 to 3. */
export function addEmulationPrevention(rbsp: Uint8Array): Uint8Array {
	const out: number[] = []
	let zeros = 0
	for (const byte of rbsp) {
		if (zeros >= 2 && byte <= 3) {
			out.push(3)
			zeros = 0
		}
		out.push(byte)
		zeros = byte === 0 ? zeros + 1 : 0
	}
	return new Uint8Array(out)
}
