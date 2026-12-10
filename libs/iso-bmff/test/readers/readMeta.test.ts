import {
	assert,
	createDefaultReaderConfig,
	createDefaultWriterConfig,
	describe,
	isIsoBoxType,
	it,
	readIsoBoxes,
	readMeta,
	seekIsoBox,
	writeIsoBoxes,
} from '../util/box.ts'
import { boxBytes } from '../util/wideBoxes.ts'

// hdlr: version and flags, pre_defined, handler_type, 12 reserved bytes, and an empty name.
const HDLR = boxBytes('hdlr', [0, 4], [0, 4], [0x6d647461, 4], new Uint8Array(12), [0, 1])
const KEYS = boxBytes('keys', [0, 4], [0, 4])

// The meta box of the QuickTime file format: no version and flags before the child boxes.
const QUICKTIME_META = boxBytes('meta', HDLR, KEYS)

describe('readMeta', function () {
	it('should read the child boxes of a meta box', function () {
		// #region example
		const bytes = boxBytes('meta', [0, 1], [0, 3], boxBytes('free', new Uint8Array(4)))
		const [box] = readIsoBoxes(bytes, { readers: { meta: readMeta } })

		assert.ok(isIsoBoxType('meta', box))
		assert.deepStrictEqual(
			box.boxes.map(child => child.type),
			['free'],
		)
		// #endregion example
	})

	it('should read a meta box with an hdlr box as its first child box', function () {
		const bytes = boxBytes('meta', [0, 1], [0, 3], HDLR, KEYS)
		const [box] = readIsoBoxes(bytes, { readers: { meta: readMeta } })

		assert.deepStrictEqual(box, {
			type: 'meta',
			version: 0,
			flags: 0,
			boxes: [
				{ type: 'hdlr', bytes: HDLR, headerSize: 8 },
				{ type: 'keys', bytes: KEYS, headerSize: 8 },
			],
		})
	})

	it('should read a meta box with only version and flags', function () {
		const [box] = readIsoBoxes(boxBytes('meta', [0, 1], [0, 3]), { readers: { meta: readMeta } })

		assert.deepStrictEqual(box, { type: 'meta', version: 0, flags: 0, boxes: [] })
	})

	it('should have the 57 bytes of issue 741 as the QuickTime input', function () {
		assert.strictEqual(
			Buffer.from(QUICKTIME_META).toString('hex'),
			'000000396d6574610000002168646c7200000000000000006d64746100000000000000000000000000000000106b6579730000000000000000',
		)
	})

	it('should return a raw box for a meta box with the QuickTime layout', function () {
		const boxes = readIsoBoxes(QUICKTIME_META, createDefaultReaderConfig())

		assert.deepStrictEqual(boxes, [{ type: 'meta', bytes: QUICKTIME_META, headerSize: 8 }])
		assert.strictEqual(isIsoBoxType('meta', boxes[0]), false)
	})

	it('should keep the bytes of a meta box with the QuickTime layout in a write', function () {
		const boxes = readIsoBoxes(QUICKTIME_META, createDefaultReaderConfig())

		assert.deepStrictEqual(writeIsoBoxes(boxes, createDefaultWriterConfig()), QUICKTIME_META)
	})

	it('should return undefined from a direct call and not move the cursor', function () {
		const cursor = seekIsoBox(QUICKTIME_META, ['meta'])

		assert.ok(cursor)

		const pos = cursor.pos

		assert.strictEqual(readMeta(cursor), undefined)
		assert.strictEqual(cursor.pos, pos)
	})
})
