import type { FullBox } from './FullBox.ts'

/**
 * Elementary Stream Descriptor Box (`esds`).
 *
 * ISO/IEC 14496-14:2020 - 6.7.2, with the descriptors of ISO/IEC 14496-1:2010 - 7.2.6.5 to 7.2.6.7
 *
 * The fields are the values of the `ES_Descriptor`, its `DecoderConfigDescriptor`, and an optional `DecoderSpecificInfo`.
 *
 * @public
 */
export type EsdBox = FullBox & {
	type: 'esds'

	/** The ID of the elementary stream. ISO/IEC 14496-14 requires 0 in a file. `writeEsds` writes 0 for a missing value. */
	esId?: number

	/** The priority of the stream, from 0 to 31. `writeEsds` writes 0 for a missing value. */
	streamPriority?: number

	/** The codec of the stream, such as 0x40 for MPEG-4 audio. */
	objectTypeIndication: number

	/** The type of the stream, such as 5 for audio. */
	streamType: number

	/** 1 for a stream from the receiver to the sender. `writeEsds` writes 0 for a missing value. */
	upStream?: number

	/** The size of the decoding buffer in bytes. */
	bufferSizeDb: number

	/** The maximum bit rate of the stream, in bits per second. */
	maxBitrate: number

	/** The average bit rate of the stream, in bits per second. The value is 0 for a variable bit rate. */
	avgBitrate: number

	/** The content of the `DecoderSpecificInfo` descriptor. For AAC, the content is the `AudioSpecificConfig`. */
	decSpecificInfo?: Uint8Array

	/**
	 * The number of bytes of each descriptor size, if that number is not the least.
	 * `writeEsds` writes the least number of bytes for a missing value.
	 */
	sizeLength?: 2 | 3 | 4
}
