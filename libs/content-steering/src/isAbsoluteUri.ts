/**
 * Checks that a string is an absolute URI.
 *
 * @param uri - The string to check.
 * @returns `true` when the string is an absolute URI.
 *
 * @internal
 */
export function isAbsoluteUri(uri: string): boolean {
	try {
		new URL(uri)
		return true
	} catch {
		return false
	}
}
