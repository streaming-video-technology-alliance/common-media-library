/**
 * Formats a received value for an error message.
 *
 * `JSON.stringify` writes `NaN` and `undefined` as `null`, and it throws for a
 * circular object. This function quotes a string and uses `String` for the
 * other values.
 *
 * @param value - The value.
 * @returns The text of the value.
 *
 * @internal
 */
export function formatValue(value: unknown): string {
	if (Array.isArray(value)) {
		return `[${value.map(formatValue).join(',')}]`
	}

	return typeof value === 'string' ? JSON.stringify(value) : String(value)
}
