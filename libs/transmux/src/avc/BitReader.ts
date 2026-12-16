/**
 * The state of a bit reader over one buffer. Create it with `createBitReader`.
 *
 * A read past the end of `data` or an invalid Exp-Golomb code sets `error`.
 * After that, every read returns 0 and the position stays at the end.
 *
 * @internal
 */
export type BitReader = {
	/** The bytes to read. */
	readonly data: Uint8Array
	/** The position of the next bit, from the first bit of `data`. */
	position: number
	/** True after a read past the end or an invalid code. */
	error: boolean
}
