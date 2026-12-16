import {
	TRANSMUX_ERROR_CODE_SYNC_BYTE_MISSING,
	TRANSMUX_ERROR_CODE_UNSUPPORTED_AUDIO_FORMAT,
	TransmuxError,
	TransmuxErrorCode,
} from '@svta/cml-transmux'
import { deepEqual, equal } from 'node:assert'
import { describe, it } from 'vite-plus/test'

// The rows of the TransmuxError.code table of RFC 826.
const RFC_CODES = [
	'SYNC_BYTE_MISSING',
	'PROGRAM_TABLE_MISSING',
	'NO_SUPPORTED_STREAM',
	'INVALID_AUDIO_HEADER',
	'UNSUPPORTED_AUDIO_FORMAT',
	'DTS_NOT_INCREASING',
	'VALUE_OUT_OF_RANGE',
]

describe('TransmuxErrorCode', () => {
	it('has every code of the RFC table, with the code as the key', () => {
		equal(RFC_CODES.length, 7)
		deepEqual(Object.keys(TransmuxErrorCode), RFC_CODES)
		deepEqual(Object.values(TransmuxErrorCode), RFC_CODES)
	})

	it('has a constant for each code', () => {
		equal(TRANSMUX_ERROR_CODE_SYNC_BYTE_MISSING, 'SYNC_BYTE_MISSING')
		equal(TransmuxErrorCode.SYNC_BYTE_MISSING, TRANSMUX_ERROR_CODE_SYNC_BYTE_MISSING)
		equal(TRANSMUX_ERROR_CODE_UNSUPPORTED_AUDIO_FORMAT, 'UNSUPPORTED_AUDIO_FORMAT')
	})

	it('accepts a string literal as the type', () => {
		const code: TransmuxErrorCode = 'VALUE_OUT_OF_RANGE'
		equal(new TransmuxError(code, 'message').code, TransmuxErrorCode.VALUE_OUT_OF_RANGE)
		const unsupported: TransmuxErrorCode = 'UNSUPPORTED_AUDIO_FORMAT'
		equal(unsupported, TransmuxErrorCode.UNSUPPORTED_AUDIO_FORMAT)
	})
})
