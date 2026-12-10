import {
	assert,
	createDefaultReaderConfig,
	createDefaultWriterConfig,
	describe,
	isIsoBoxType,
	it,
	readChildBoxes,
	readIsoBoxes,
	readMeta,
	seekIsoBox,
	writeIsoBoxes,
	type IsoBoxReadCursor,
	type IsoInt64,
	type MetaBox,
} from '../util/box.ts'
import { boxBytes } from '../util/wideBoxes.ts'

// hdlr: version and flags, pre_defined, handler_type, 12 reserved bytes, and an empty name.
const HDLR = boxBytes('hdlr', [0, 4], [0, 4], [0x6d647461, 4], new Uint8Array(12), [0, 1])
const KEYS = boxBytes('keys', [0, 4], [0, 4])

// The meta box of the QuickTime file format: no version and flags before the child boxes.
// These 57 bytes are the input of issue 741.
const QUICKTIME_META = boxBytes('meta', HDLR, KEYS)

// The custom reader of the guide "Reading boxes".
function readMetaOfBothLayouts<V extends IsoInt64>(
	cursor: IsoBoxReadCursor<V>,
): MetaBox<V> | undefined {
	const { pos } = cursor
	const box = readMeta(cursor)

	// For the QuickTime layout, readMeta returns undefined and does not move the cursor.
	if (box || cursor.pos !== pos) {
		return box
	}

	return { type: 'meta', version: 0, flags: 0, boxes: readChildBoxes(cursor) }
}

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

	it('should read a meta box with flags other than 0', function () {
		const bytes = boxBytes('meta', [0, 1], [1, 3], HDLR)
		const [box] = readIsoBoxes(bytes, { readers: { meta: readMeta } })

		assert.deepStrictEqual(box, {
			type: 'meta',
			version: 0,
			flags: 1,
			boxes: [{ type: 'hdlr', bytes: HDLR, headerSize: 8 }],
		})
	})

	it('should read a meta box with only version and flags', function () {
		const [box] = readIsoBoxes(boxBytes('meta', [0, 1], [0, 3]), { readers: { meta: readMeta } })

		assert.deepStrictEqual(box, { type: 'meta', version: 0, flags: 0, boxes: [] })
	})

	it('should read a meta box with a body of 7 bytes', function () {
		const bytes = boxBytes('meta', [0, 1], [1, 3], new Uint8Array(3))
		const [box] = readIsoBoxes(bytes, { readers: { meta: readMeta } })

		assert.deepStrictEqual(box, { type: 'meta', version: 0, flags: 1, boxes: [] })
	})

	it('should return a raw box for a meta box with the QuickTime layout', function () {
		const boxes = readIsoBoxes(QUICKTIME_META, createDefaultReaderConfig())

		assert.deepStrictEqual(boxes, [{ type: 'meta', bytes: QUICKTIME_META, headerSize: 8 }])
		assert.strictEqual(isIsoBoxType('meta', boxes[0]), false)
	})

	it('should return a raw box for the QuickTime layout with another first child box', function () {
		const bytes = boxBytes('meta', KEYS, HDLR)
		const boxes = readIsoBoxes(bytes, createDefaultReaderConfig())

		assert.deepStrictEqual(boxes, [{ type: 'meta', bytes, headerSize: 8 }])
		assert.deepStrictEqual(writeIsoBoxes(boxes, createDefaultWriterConfig()), bytes)
	})

	it('should return a raw box for the QuickTime layout with a body of 8 bytes', function () {
		const bytes = boxBytes('meta', boxBytes('free'))

		assert.deepStrictEqual(readIsoBoxes(bytes, createDefaultReaderConfig()), [
			{ type: 'meta', bytes, headerSize: 8 },
		])
	})

	it('should return a raw box for the QuickTime layout in a parent box', function () {
		const bytes = boxBytes(
			'moov',
			boxBytes('trak', QUICKTIME_META, boxBytes('free', new Uint8Array(4))),
		)
		const boxes = readIsoBoxes(bytes, createDefaultReaderConfig())
		const [moov] = boxes

		assert.ok(isIsoBoxType('moov', moov))

		const [trak] = moov.boxes

		assert.ok(isIsoBoxType('trak', trak))
		assert.deepStrictEqual(trak.boxes[0], { type: 'meta', bytes: QUICKTIME_META, headerSize: 8 })
		assert.ok(isIsoBoxType('free', trak.boxes[1]))
		assert.deepStrictEqual(writeIsoBoxes(boxes, createDefaultWriterConfig()), bytes)
	})

	it('should not throw for the QuickTime layout with the truncated option', function () {
		const boxes = readIsoBoxes(QUICKTIME_META, {
			...createDefaultReaderConfig(),
			truncated: 'throw',
		})

		assert.deepStrictEqual(boxes, [{ type: 'meta', bytes: QUICKTIME_META, headerSize: 8 }])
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

	it('should find a child box of the QuickTime layout with no change of the cursor', function () {
		const bytes = boxBytes('moov', QUICKTIME_META)
		const keys = seekIsoBox(bytes, ['moov', 'meta', 'keys'])

		assert.ok(keys)
		assert.strictEqual(keys.start, 49)
	})

	it('should read the child boxes of both layouts with the custom reader of the guide', function () {
		const config = { readers: { meta: readMetaOfBothLayouts } }
		const iso = boxBytes('meta', [0, 1], [0, 3], HDLR, KEYS)
		const expected = {
			type: 'meta',
			version: 0,
			flags: 0,
			boxes: [
				{ type: 'hdlr', bytes: HDLR, headerSize: 8 },
				{ type: 'keys', bytes: KEYS, headerSize: 8 },
			],
		}
		const quickTime = readIsoBoxes(QUICKTIME_META, config)

		assert.deepStrictEqual(quickTime, [expected])
		assert.deepStrictEqual(readIsoBoxes(iso, config), [expected])
		assert.deepStrictEqual(writeIsoBoxes(quickTime, createDefaultWriterConfig()), iso)
	})

	it('should return a raw box from the custom reader of the guide for an unknown version', function () {
		const bytes = boxBytes('meta', [1, 1], [0, 3], HDLR)

		assert.deepStrictEqual(readIsoBoxes(bytes, { readers: { meta: readMetaOfBothLayouts } }), [
			{ type: 'meta', bytes, headerSize: 8 },
		])
	})
})
