import { boxBytes } from './wideBoxes.ts'

/** A sequence parameter set of 5 bytes. The bytes are not a valid SPS. */
export const SPS: number[] = [0x67, 0x42, 0x00, 0x1e, 0xab]

/** A picture parameter set of 4 bytes. */
export const PPS: number[] = [0x68, 0xce, 0x3c, 0x80]

/** A sequence parameter set extension of 3 bytes. */
export const SPS_EXT: number[] = [0x6d, 0x01, 0x02]

/** The AudioSpecificConfig of AAC-LC with 48 kHz and 2 channels. */
export const ASC: number[] = [0x11, 0x90]

/**
 * Builds an `avcC` box from the bytes of its body.
 *
 * @param body - The bytes after the box header.
 * @returns The bytes of the box.
 */
export function avcCBox(...body: number[]): Uint8Array<ArrayBuffer> {
	return boxBytes('avcC', new Uint8Array(body))
}

/**
 * The body of an `avcC` box with one SPS and one PPS, from `configurationVersion` to the picture parameter sets.
 *
 * @param profile - `AVCProfileIndication`.
 * @returns The bytes of the body.
 */
export function avcCBody(profile: number): number[] {
	return [1, profile, 0x40, 31, 0xff, 0xe1, 0, SPS.length, ...SPS, 1, 0, PPS.length, ...PPS]
}

/**
 * Builds a descriptor with a length field of 1 byte.
 *
 * @param tag - The tag of the descriptor.
 * @param payload - The bytes after the length field.
 * @returns The bytes of the descriptor.
 */
export function descriptor(tag: number, ...payload: number[]): number[] {
	if (payload.length > 0x7f) {
		throw new RangeError(`The payload has ${payload.length} bytes, above 127`)
	}

	return [tag, payload.length, ...payload]
}

/**
 * Builds a descriptor with a length field of `size` bytes.
 *
 * @param tag - The tag of the descriptor.
 * @param size - The number of bytes of the length field, from 1 to 4.
 * @param payload - The bytes after the length field.
 * @returns The bytes of the descriptor.
 */
export function sizedDescriptor(tag: number, size: number, ...payload: number[]): number[] {
	const length: number[] = []

	for (let i = size - 1; i >= 0; i--) {
		length.push(((payload.length >>> (7 * i)) & 0x7f) | (i > 0 ? 0x80 : 0))
	}

	return [tag, ...length, ...payload]
}

/**
 * The payload of a DecoderConfigDescriptor for AAC: objectTypeIndication 0x40, streamType 5, the reserved bit 1,
 * bufferSizeDB 0, and the bitrates 128000.
 */
export const CONFIG_FIELDS: number[] = [0x40, 0x15, 0, 0, 0, 0, 1, 0xf4, 0, 0, 1, 0xf4, 0]

/** The SLConfigDescriptor with the value 2. */
export const SL_CONFIG: number[] = descriptor(6, 2)

/**
 * The bytes of an ES_Descriptor with ES_ID 1, no flags, the DecoderConfigDescriptor with the DecoderSpecificInfo `ASC`,
 * and the SLConfigDescriptor.
 */
export const ES_DESCRIPTOR: number[] = descriptor(
	3,
	0,
	1,
	0,
	...descriptor(4, ...CONFIG_FIELDS, ...descriptor(5, ...ASC)),
	...SL_CONFIG,
)

/**
 * Builds an `esds` box of version 0 from the bytes after `flags`.
 *
 * @param body - The bytes after `flags`.
 * @returns The bytes of the box.
 */
export function esdsBox(...body: number[]): Uint8Array<ArrayBuffer> {
	return boxBytes('esds', [0, 1], [0, 3], new Uint8Array(body))
}
