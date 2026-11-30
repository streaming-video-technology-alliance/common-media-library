const CODES = /* @__PURE__ */ new Uint32Array(128)
const TYPES: string[] = []

/**
 * Decodes the four-character code at a byte offset of a view.
 *
 * The function keeps the string of a code in a cache of 128 slots. A code in the cache creates no new string.
 *
 * @param view - The view to read from.
 * @param at - The byte offset of the code.
 * @returns The code.
 *
 * @internal
 */
export function decodeFourCc(view: DataView, at: number): string {
	const code = view.getUint32(at)
	const slot = Math.imul(code, 0x9e3779b1) >>> 25
	const type = TYPES[slot]

	if (type && CODES[slot] === code) {
		return type
	}

	CODES[slot] = code

	return (TYPES[slot] = String.fromCharCode(
		code >>> 24,
		(code >> 16) & 0xff,
		(code >> 8) & 0xff,
		code & 0xff,
	))
}
