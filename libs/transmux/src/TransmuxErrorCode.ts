import type { ValueOf } from '@svta/cml-utils'

/**
 * Transmux error `SYNC_BYTE_MISSING`: A packet does not start with 0x47.
 *
 * @public
 */
export const TRANSMUX_ERROR_CODE_SYNC_BYTE_MISSING = 'SYNC_BYTE_MISSING' as const

/**
 * Transmux error `PROGRAM_TABLE_MISSING`: The input ended and has no PAT, or no PMT with a stream entry.
 *
 * @public
 */
export const TRANSMUX_ERROR_CODE_PROGRAM_TABLE_MISSING = 'PROGRAM_TABLE_MISSING' as const

/**
 * Transmux error `NO_SUPPORTED_STREAM`: The PMT has no stream with a codec in `codecs`.
 *
 * @public
 */
export const TRANSMUX_ERROR_CODE_NO_SUPPORTED_STREAM = 'NO_SUPPORTED_STREAM' as const

/**
 * Transmux error `INVALID_AUDIO_HEADER`: An audio frame header has a reserved or invalid value.
 *
 * @public
 */
export const TRANSMUX_ERROR_CODE_INVALID_AUDIO_HEADER = 'INVALID_AUDIO_HEADER' as const

/**
 * Transmux error `UNSUPPORTED_AUDIO_FORMAT`: An audio frame is valid, and the package cannot convert it.
 *
 * @public
 */
export const TRANSMUX_ERROR_CODE_UNSUPPORTED_AUDIO_FORMAT = 'UNSUPPORTED_AUDIO_FORMAT' as const

/**
 * Transmux error `DTS_NOT_INCREASING`: A video DTS is not greater than the previous DTS of the stream.
 *
 * @public
 */
export const TRANSMUX_ERROR_CODE_DTS_NOT_INCREASING = 'DTS_NOT_INCREASING' as const

/**
 * Transmux error `VALUE_OUT_OF_RANGE`: A value of the stream does not fit its field of the output.
 *
 * @public
 */
export const TRANSMUX_ERROR_CODE_VALUE_OUT_OF_RANGE = 'VALUE_OUT_OF_RANGE' as const

/**
 * The codes of a `TransmuxError`.
 *
 * @enum
 *
 * @public
 */
export const TransmuxErrorCode = {
	/**
	 * A packet does not start with 0x47.
	 */
	SYNC_BYTE_MISSING:
		TRANSMUX_ERROR_CODE_SYNC_BYTE_MISSING as typeof TRANSMUX_ERROR_CODE_SYNC_BYTE_MISSING,

	/**
	 * The input ended and has no PAT, or no PMT with a stream entry.
	 */
	PROGRAM_TABLE_MISSING:
		TRANSMUX_ERROR_CODE_PROGRAM_TABLE_MISSING as typeof TRANSMUX_ERROR_CODE_PROGRAM_TABLE_MISSING,

	/**
	 * The PMT has no stream with a codec in `codecs`.
	 */
	NO_SUPPORTED_STREAM:
		TRANSMUX_ERROR_CODE_NO_SUPPORTED_STREAM as typeof TRANSMUX_ERROR_CODE_NO_SUPPORTED_STREAM,

	/**
	 * An audio frame header has a reserved or invalid value.
	 */
	INVALID_AUDIO_HEADER:
		TRANSMUX_ERROR_CODE_INVALID_AUDIO_HEADER as typeof TRANSMUX_ERROR_CODE_INVALID_AUDIO_HEADER,

	/**
	 * An audio frame is valid, and the package cannot convert it.
	 */
	UNSUPPORTED_AUDIO_FORMAT:
		TRANSMUX_ERROR_CODE_UNSUPPORTED_AUDIO_FORMAT as typeof TRANSMUX_ERROR_CODE_UNSUPPORTED_AUDIO_FORMAT,

	/**
	 * A video DTS is not greater than the previous DTS of the stream.
	 */
	DTS_NOT_INCREASING:
		TRANSMUX_ERROR_CODE_DTS_NOT_INCREASING as typeof TRANSMUX_ERROR_CODE_DTS_NOT_INCREASING,

	/**
	 * A value of the stream does not fit its field of the output.
	 */
	VALUE_OUT_OF_RANGE:
		TRANSMUX_ERROR_CODE_VALUE_OUT_OF_RANGE as typeof TRANSMUX_ERROR_CODE_VALUE_OUT_OF_RANGE,
} as const

/**
 * Union type of all {@link (TransmuxErrorCode:variable)} values.
 *
 * @public
 */
export type TransmuxErrorCode = ValueOf<typeof TransmuxErrorCode>
