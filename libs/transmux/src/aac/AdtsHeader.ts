/**
 * The fields of an ADTS header that the transmuxer needs.
 *
 * @internal
 */
export type AdtsHeader = {
	/** The ID bit. 0 means MPEG-4 and 1 means MPEG-2. */
	readonly id: number
	/** The protection_absent bit. 1 means no CRC follows the header. */
	readonly protectionAbsent: number
	/** The profile field, which is the audio object type minus 1. */
	readonly profile: number
	/** The sampling_frequency_index field, from 0 to 12. */
	readonly samplingFrequencyIndex: number
	/** The sample rate in Hz that belongs to `samplingFrequencyIndex`. */
	readonly sampleRate: number
	/** The channel_configuration field, from 1 to 7. `readAdtsHeader` throws for the value 0. */
	readonly channelConfiguration: number
	/** The aac_frame_length field, in bytes, including the header and the CRC. */
	readonly frameLength: number
	/** The length of the header in bytes: 7 without a CRC and 9 with a CRC. */
	readonly headerLength: number
	/**
	 * The number_of_raw_data_blocks_in_frame field. The value is always 0, so the frame holds one raw data block.
	 * `readAdtsHeader` throws for a larger value.
	 */
	readonly rawDataBlocks: number
}
