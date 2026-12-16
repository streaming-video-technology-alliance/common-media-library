/**
 * The code of a `TransmuxError`.
 *
 * - `SYNC_BYTE_MISSING`: A packet does not start with 0x47.
 * - `PROGRAM_TABLE_MISSING`: The input ended and has no PAT or no PMT.
 * - `NO_SUPPORTED_STREAM`: The PMT has no stream with a codec in `codecs`.
 * - `INVALID_AUDIO_HEADER`: An audio frame header has a reserved or invalid value.
 * - `DTS_NOT_INCREASING`: A video DTS is not greater than the previous DTS of the stream.
 * - `VALUE_OUT_OF_RANGE`: A value of the stream does not fit its field of the output.
 *
 * @public
 */
export type TransmuxErrorCode =
	| 'SYNC_BYTE_MISSING'
	| 'PROGRAM_TABLE_MISSING'
	| 'NO_SUPPORTED_STREAM'
	| 'INVALID_AUDIO_HEADER'
	| 'DTS_NOT_INCREASING'
	| 'VALUE_OUT_OF_RANGE'
