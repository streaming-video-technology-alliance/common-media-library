/**
 * Converts a four-character code to an unsigned 32-bit integer. The first character is the highest byte.
 *
 * @param code - The code. Each character is one byte.
 * @returns The integer.
 *
 * @internal
 */
export function fourCcToUint32(code: string): number {
	return (
		((code.charCodeAt(0) << 24) |
			(code.charCodeAt(1) << 16) |
			(code.charCodeAt(2) << 8) |
			code.charCodeAt(3)) >>>
		0
	)
}
