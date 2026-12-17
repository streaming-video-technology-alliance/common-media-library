import type { FullBox } from './FullBox.ts'

/**
 * Elementary Stream Descriptor Box (`esds`).
 *
 * ISO/IEC 14496-14 defines the box, and ISO/IEC 14496-1 defines the descriptors. The layout follows `ESDAtom.c`
 * and the descriptor files of the MPEG reference software.
 *
 * The box holds one ES_Descriptor. The ES_Descriptor holds one DecoderConfigDescriptor and one SLConfigDescriptor.
 * The DecoderConfigDescriptor can hold one DecoderSpecificInfo.
 *
 * @public
 */
export type EsdBox = FullBox & {
	type: 'esds'

	/** `ES_ID` of the ES_Descriptor */
	esId: number

	/** `streamPriority` of the ES_Descriptor, from 0 to 31. */
	streamPriority: number

	/** `objectTypeIndication` of the DecoderConfigDescriptor */
	objectTypeIndication: number

	/** `streamType` of the DecoderConfigDescriptor, from 0 to 63. */
	streamType: number

	/** `upStream` of the DecoderConfigDescriptor, 0 or 1. The default of the writer is 0. */
	upStream?: number

	/** `bufferSizeDB` of the DecoderConfigDescriptor */
	bufferSizeDb: number

	/** `maxBitrate` of the DecoderConfigDescriptor */
	maxBitrate: number

	/** `avgBitrate` of the DecoderConfigDescriptor */
	avgBitrate: number

	/**
	 * The payload of the DecoderSpecificInfo descriptor. For AAC, the bytes are the AudioSpecificConfig.
	 * The reader returns a view of the input. With no field, the writer writes no DecoderSpecificInfo.
	 */
	decoderSpecificInfo?: Uint8Array

	/**
	 * The number of bytes of each descriptor length field, from 1 to 4. `readEsds` sets the field only if a length field
	 * has more bytes than its value needs and every length field has the same size. With no field, `writeEsds` writes
	 * each length field with the fewest bytes.
	 */
	descriptorLengthSize?: number
}
