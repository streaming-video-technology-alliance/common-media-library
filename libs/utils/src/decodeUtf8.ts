import type { DecodeUtf8Options } from './DecodeUtf8Options.ts'
import { decodeUtf8Bytes } from './decodeUtf8Bytes.ts'

const DECODERS: (TextDecoder | undefined)[] = []

/**
 * Converts UTF-8 bytes to a string. The function uses `TextDecoder` if the
 * environment has it. Otherwise, the function decodes the bytes itself.
 *
 * Each invalid byte sequence becomes U+FFFD, like in `TextDecoder`, unless
 * the `fatal` option is `true`. The function removes a leading byte order
 * mark, unless the `ignoreBom` option is `true`. {@link DecodeUtf8Options}
 * describes both options.
 *
 * If the data is always UTF-8, use this function instead of `decodeText`.
 * The bundle of this function is smaller.
 *
 * @param data - The bytes to decode.
 * @param options - The options for the decoding.
 * @returns The decoded string.
 *
 * @public
 *
 * @example
 * {@includeCode ../test/decodeUtf8.test.ts#example}
 */
export function decodeUtf8(data: DataView | Uint8Array, options: DecodeUtf8Options = {}): string {
	const ignoreBom = options.ignoreBom === true
	const fatal = options.fatal === true
	const key = (ignoreBom ? 1 : 0) | (fatal ? 2 : 0)
	const decoder = DECODERS[key]

	if (decoder !== undefined) {
		return decoder.decode(data)
	}

	return typeof TextDecoder !== 'undefined'
		? (DECODERS[key] = new TextDecoder('utf-8', { ignoreBOM: ignoreBom, fatal })).decode(data)
		: decodeUtf8Bytes(
				data instanceof Uint8Array
					? data
					: new Uint8Array(data.buffer, data.byteOffset, data.byteLength),
				options,
			)
}
