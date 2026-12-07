/**
 * Options for the `decodeUtf8` function.
 *
 * @public
 */
export type DecodeUtf8Options = {
	/**
	 * If `true`, a leading UTF-8 byte order mark stays in the result as U+FEFF.
	 * If `false` or omitted, the function removes a leading byte order mark.
	 * The option works like `ignoreBOM` of `TextDecoder`.
	 */
	ignoreBom?: boolean

	/**
	 * If `true`, invalid UTF-8 throws a `TypeError`.
	 * If `false` or omitted, each invalid sequence becomes U+FFFD.
	 */
	fatal?: boolean
}
