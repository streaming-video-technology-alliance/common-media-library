import assert from 'node:assert'
import { writeMediaSegment, type MediaSegment } from '@svta/cml-iso-bmff'
import { describe, it } from 'vite-plus/test'

// Counts each Uint8Array that the code constructs while `run` runs.
function countAllocations(run: () => void): number {
	const NativeUint8Array = globalThis.Uint8Array
	let count = 0

	globalThis.Uint8Array = new Proxy(NativeUint8Array, {
		construct(target, args, newTarget) {
			count++

			return Reflect.construct(target, args, newTarget) as Uint8Array
		},
	})

	try {
		run()
	} catch {
		// The caller checks the error separately.
	} finally {
		globalThis.Uint8Array = NativeUint8Array
	}

	return count
}

describe('writeMediaSegment checks before the allocation', function () {
	const data = new Uint8Array(16)
	const valid: MediaSegment = {
		trackId: 1,
		sequenceNumber: 1,
		baseMediaDecodeTime: 0,
		samples: [{ sampleDuration: 1024, sampleFlags: 0, data }],
	}

	it('rule 11: should allocate the result for a valid segment and for a sample field outside its range', function () {
		assert.ok(countAllocations(() => writeMediaSegment(valid)) > 0)
		assert.ok(
			countAllocations(() =>
				writeMediaSegment({ ...valid, samples: [{ sampleDuration: 1.5, sampleFlags: 0, data }] }),
			) > 0,
		)
	})

	const FIELDS: [name: string, segment: MediaSegment][] = [
		['trackId', { ...valid, trackId: 0 }],
		['sequenceNumber', { ...valid, sequenceNumber: -1 }],
		['baseMediaDecodeTime', { ...valid, baseMediaDecodeTime: -1 }],
		['nalUnitLengthSize', { ...valid, nalUnitLengthSize: 0 as 4 }],
	]

	for (const [name, segment] of FIELDS) {
		it(`rule 11: should throw for ${name} before the allocation`, function () {
			assert.throws(() => writeMediaSegment(segment), {
				name: 'RangeError',
				message: new RegExp(`^${name} must be `),
			})
			assert.strictEqual(
				countAllocations(() => writeMediaSegment(segment)),
				0,
			)
		})
	}
})
