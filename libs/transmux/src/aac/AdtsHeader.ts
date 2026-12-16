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
	/** The channel_configuration field. 0 means the channels are in a program_config_element. */
	readonly channelConfiguration: number
	/** The aac_frame_length field, in bytes, including the header and the CRC. */
	readonly frameLength: number
	/** The length of the header in bytes: 7 without a CRC and 9 with a CRC. */
	readonly headerLength: number
	/** The number_of_raw_data_blocks_in_frame field. The frame holds this value plus 1 raw data blocks. */
	readonly rawDataBlocks: number
}
