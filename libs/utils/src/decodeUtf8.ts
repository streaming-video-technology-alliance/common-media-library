import type { DecodeUtf8Options } from './DecodeUtf8Options.ts'
import { decodeUtf8Bytes } from './decodeUtf8Bytes.ts'

type DecoderKey = 0 | 1 | 2 | 3

const DECODERS: Partial<Record<DecoderKey, TextDecoder>> = {}

function decoderKey(ignoreBOM: boolean, fatal: boolean): DecoderKey {
	return ((ignoreBOM ? 1 : 0) | (fatal ? 2 : 0)) as DecoderKey
}

/**
 * Converts UTF-8 bytes to a string. The function uses `TextDecoder` if the
 * environment has it. Otherwise, the function decodes the bytes itself.
 *
 * Each invalid byte sequence gives U+FFFD, like in `TextDecoder`, unless
 * {@link DecodeUtf8Options.fatal} is `true`. A leading byte order mark is
 * removed, unless {@link DecodeUtf8Options.ignoreBOM} is `true`.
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
	const ignoreBOM = options.ignoreBOM === true
	const fatal = options.fatal === true

	if (typeof TextDecoder !== 'undefined') {
		const key = decoderKey(ignoreBOM, fatal)
		return (DECODERS[key] ??= new TextDecoder('utf-8', { ignoreBOM, fatal })).decode(data)
	}

	const bytes =
		data instanceof Uint8Array
			? data
			: new Uint8Array(data.buffer, data.byteOffset, data.byteLength)

	let offset = 0
	if (
		!ignoreBOM &&
		bytes.length >= 3 &&
		bytes[0] === 0xef &&
		bytes[1] === 0xbb &&
		bytes[2] === 0xbf
	) {
		offset = 3
	}

	return decodeUtf8Bytes(
		offset === 0
			? bytes
			: new Uint8Array(bytes.buffer, bytes.byteOffset + offset, bytes.byteLength - offset),
		{ fatal },
	)
}
