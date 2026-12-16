import type { TransmuxErrorCode } from './TransmuxErrorCode.ts'

/**
 * The error of the package. The package throws a `TransmuxError` for an input that the demuxer cannot read
 * or that the output cannot hold. After the error, the state of the demuxer or the transmuxer is not defined.
 * The caller calls `reset()`.
 *
 * @example
 * {@includeCode ../test/TransmuxError.test.ts#example}
 *
 * @public
 */
export class TransmuxError extends Error {
	/** The code of the error. */
	readonly code: TransmuxErrorCode

	/**
	 * Create a new transmux error.
	 *
	 * @param code - The code of the error.
	 * @param message - The message of the error.
	 */
	constructor(code: TransmuxErrorCode, message: string) {
		super(message)
		this.name = 'TransmuxError'
		this.code = code
	}
}
