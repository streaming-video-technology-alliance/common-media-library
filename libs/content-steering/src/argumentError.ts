import { formatValue } from './formatValue.ts'

/**
 * Creates the error for an argument that is not valid.
 *
 * @param caller - The function that received the argument.
 * @param name - The name of the argument.
 * @param expected - The valid values.
 * @param received - The received value.
 * @returns The error.
 *
 * @internal
 */
export function argumentError(
	caller: string,
	name: string,
	expected: string,
	received: unknown,
): TypeError {
	return new TypeError(`${caller}: ${name} must be ${expected}, received ${formatValue(received)}`)
}
