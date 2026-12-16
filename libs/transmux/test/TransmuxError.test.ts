import { TransmuxError, type TransmuxErrorCode } from '@svta/cml-transmux'
import { equal, ok } from 'node:assert'
import { describe, it } from 'vite-plus/test'

// #region example
function getErrorCode(error: unknown): TransmuxErrorCode | undefined {
	if (error instanceof TransmuxError) {
		return error.code
	}
	return undefined
}
// #endregion example

describe('TransmuxError', () => {
	const error = new TransmuxError(
		'SYNC_BYTE_MISSING',
		'The packet at offset 188 does not start with 0x47.',
	)

	it('has the code', () => {
		equal(error.code, 'SYNC_BYTE_MISSING')
		equal(getErrorCode(error), 'SYNC_BYTE_MISSING')
	})

	it('has the name', () => {
		equal(error.name, 'TransmuxError')
	})

	it('has the message', () => {
		equal(error.message, 'The packet at offset 188 does not start with 0x47.')
	})

	it('is an Error', () => {
		ok(error instanceof Error)
		ok(error instanceof TransmuxError)
		equal(getErrorCode(new Error('other')), undefined)
	})
})
