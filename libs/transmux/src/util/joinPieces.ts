/**
 * Joins `pieces` into one new array of `length` bytes. Returns the only piece, with no copy, when there is one piece.
 *
 * @internal
 */
export function joinPieces(pieces: readonly Uint8Array[], length: number): Uint8Array {
	if (pieces.length === 1) {
		return pieces[0].subarray(0, length)
	}

	const joined = new Uint8Array(length)
	let offset = 0

	for (const piece of pieces) {
		const size = Math.min(piece.length, length - offset)
		joined.set(size === piece.length ? piece : piece.subarray(0, size), offset)
		offset += size
		if (offset === length) {
			break
		}
	}

	return joined
}
