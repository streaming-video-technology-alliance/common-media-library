import type { AdtsHeader } from './AdtsHeader.ts'

/**
 * Build the 2-byte AudioSpecificConfig of an ADTS header. The bytes hold the audio object type (5 bits),
 * the sampling frequency index (4 bits), the channel configuration (4 bits), and 3 zero bits.
 * The function changes no value of the header. Source: https://wiki.multimedia.cx/index.php/MPEG-4_Audio
 *
 * @param header - The header to read.
 * @returns A new array of 2 bytes.
 *
 * @internal
 */
export function getAdtsAudioSpecificConfig(header: AdtsHeader): Uint8Array<ArrayBuffer> {
	const objectType = header.profile + 1
	const index = header.samplingFrequencyIndex

	return new Uint8Array([
		(objectType << 3) | (index >> 1),
		((index & 1) << 7) | (header.channelConfiguration << 3),
	])
}
