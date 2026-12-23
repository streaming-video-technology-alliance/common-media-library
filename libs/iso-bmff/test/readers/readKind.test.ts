import {
	assert,
	describe,
	findBox,
	isIsoBoxType,
	it,
	readIsoBoxes,
	readKind,
	readMeta,
	readPrsl,
} from '../util/box.ts'

const URN_A = [117, 114, 110, 58, 97] // 'urn:a'

// The bytes of a kind box: size, type (kind), version, flags, then the bytes of the string fields.
function kindBox(strings: number[]): Uint8Array {
	return new Uint8Array([0, 0, 0, 12 + strings.length, 107, 105, 110, 100, 0, 0, 0, 0, ...strings])
}

describe('readKind', function () {
	it('should correctly parse the box from sample data', function () {
		const box = findBox('SRMP_AC4.mp4', 'kind', {
			readers: { kind: readKind, meta: readMeta, prsl: readPrsl },
		})

		assert.strictEqual(box.type, 'kind')
		assert.strictEqual(box.schemeUri, 'urn:mpeg:dash:role:2011')
		assert.strictEqual(box.value, 'main')
	})

	it('should return the value undefined for a box with no bytes after the schemeUri', function () {
		const [kind] = readIsoBoxes(kindBox([...URN_A, 0]), { readers: { kind: readKind } })

		assert.ok(isIsoBoxType('kind', kind))
		assert.strictEqual(kind.schemeUri, 'urn:a')
		assert.ok('value' in kind)
		assert.strictEqual(kind.value, undefined)
	})

	it('should read an empty value from a box with a null byte after the schemeUri', function () {
		const [kind] = readIsoBoxes(kindBox([...URN_A, 0, 0]), { readers: { kind: readKind } })

		assert.ok(isIsoBoxType('kind', kind))
		assert.strictEqual(kind.schemeUri, 'urn:a')
		assert.strictEqual(kind.value, '')
	})
})
