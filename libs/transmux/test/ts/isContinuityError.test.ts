import { equal } from 'node:assert'
import { describe, it } from 'vite-plus/test'
import { createTsPacketHeader } from '../../src/ts/createTsPacketHeader.ts'
import { isContinuityError } from '../../src/ts/isContinuityError.ts'

function header(counter: number, hasPayload = true, discontinuity = false) {
	return { ...createTsPacketHeader(), continuityCounter: counter, hasPayload, discontinuity }
}

describe('isContinuityError', () => {
	it('accepts the first packet of a PID', () => {
		equal(isContinuityError(-1, header(7)), false)
	})

	it('accepts the next counter and the step from 15 to 0', () => {
		equal(isContinuityError(3, header(4)), false)
		equal(isContinuityError(15, header(0)), false)
	})

	it('accepts a repeated counter on a packet with no payload', () => {
		equal(isContinuityError(3, header(3, false)), false)
		equal(isContinuityError(3, header(4, false)), true)
	})

	it('reports a skipped counter and a repeated counter on a packet with a payload', () => {
		equal(isContinuityError(3, header(5)), true)
		equal(isContinuityError(3, header(3)), true)
	})

	it('accepts any counter with the discontinuity_indicator', () => {
		equal(isContinuityError(3, header(11, true, true)), false)
	})
})
