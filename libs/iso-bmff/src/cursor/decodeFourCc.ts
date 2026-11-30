const TYPES = /* @__PURE__ */ new Map<number, string>()

/**
 * Decodes the four-character code at a byte offset of a view.
 *
 * The function keeps the string of a code in a cache of 128 entries. A code in the cache creates no new string.
 * The function empties a full cache before it adds a code.
 *
 * @param view - The view to read from.
 * @param at - The byte offset of the code.
 * @returns The code.
 *
 * @internal
 */
export function decodeFourCc(view: DataView, at: number): string {
	const code = view.getUint32(at)
	let type = TYPES.get(code)

	if (!type) {
		if (TYPES.size > 127) {
			TYPES.clear()
		}

		type = String.fromCharCode(code >>> 24, (code >> 16) & 0xff, (code >> 8) & 0xff, code & 0xff)
		TYPES.set(code, type)
	}

	return type
}
