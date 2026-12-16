/**
 * The fields of an MPEG audio frame header (MP1, MP2, MP3).
 *
 * @internal
 */
export type MpegAudioHeader = {
	/** The MPEG version: 1, 2, or 2.5. */
	readonly version: 1 | 2 | 2.5
	/** The layer: 1, 2, or 3. */
	readonly layer: 1 | 2 | 3
	/** True if a CRC follows the header (the protection bit is 0). */
	readonly protection: boolean
	/** The bitrate in bit/s. */
	readonly bitrate: number
	/** The sample rate in Hz. */
	readonly sampleRate: number
	/** True if the frame has one padding slot. */
	readonly padding: boolean
	/** The channel mode: 0 stereo, 1 joint stereo, 2 dual channel, 3 single channel. */
	readonly channelMode: 0 | 1 | 2 | 3
	/** The number of channels: 1 or 2. */
	readonly channelCount: 1 | 2
	/** The length of the whole frame in bytes, header included. */
	readonly frameLength: number
	/** The number of samples of each channel in the frame. */
	readonly sampleCount: number
}
