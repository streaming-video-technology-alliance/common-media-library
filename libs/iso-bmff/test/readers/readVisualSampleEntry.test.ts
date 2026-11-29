import {
	createIsoBoxReadCursor,
	isIsoBoxType,
	readInt64AsBigInt,
	readIsoBoxes,
	readVisualSampleEntry,
	type VisualSampleEntry,
} from '@svta/cml-iso-bmff'
import assert from 'node:assert'
import { describe, it } from 'vite-plus/test'
import { expectType, type Equal } from '../util/expectType.ts'

// A sample entry of 86 bytes: the box header, then the visual sample entry fields.
function visualSampleEntryBytes(type: string): Uint8Array<ArrayBuffer> {
	const bytes = new Uint8Array(86)
	const view = new DataView(bytes.buffer)

	view.setUint32(0, 86)
	bytes.set(
		[...type].map(char => char.charCodeAt(0)),
		4,
	)
	view.setUint16(14, 1)
	view.setUint16(32, 1920)
	view.setUint16(34, 1080)
	view.setUint32(36, 0x00480000)
	view.setUint32(40, 0x00480000)
	view.setUint16(48, 1)
	view.setUint16(82, 24)
	view.setInt16(84, -1)

	return bytes
}

describe('readVisualSampleEntry', function () {
	it('should read a sample entry of a type that VisualSampleEntryType does not list', function () {
		// #region example
		// A vp09 sample entry of 86 bytes: the box header, then the visual sample entry fields, all 0.
		const bytes = new Uint8Array(86)
		new DataView(bytes.buffer).setUint32(0, 86)
		bytes.set([0x76, 0x70, 0x30, 0x39], 4)

		const [entry] = readIsoBoxes(bytes, {
			readers: {
				vp09: readVisualSampleEntry,
			},
		})
		// #endregion example

		assert.ok(entry)
		assert.strictEqual(entry.type, 'vp09')
		assert.ok('width' in entry && 'boxes' in entry)
		assert.strictEqual(entry.width, 0)
		assert.deepStrictEqual(entry.boxes, [])
	})

	it('should return the box type of the key and every field', function () {
		const [entry] = readIsoBoxes(visualSampleEntryBytes('av01'), {
			readers: { av01: readVisualSampleEntry },
		})

		assert.deepStrictEqual(entry, {
			type: 'av01',
			dataReferenceIndex: 1,
			preDefined1: 0,
			preDefined2: [0, 0, 0],
			width: 1920,
			height: 1080,
			horizResolution: 72,
			vertResolution: 72,
			frameCount: 1,
			compressorName: '',
			depth: 24,
			preDefined3: -1,
			boxes: [],
		})
	})

	it('should take the cursor first and the box type second in a direct call', function () {
		const cursor = createIsoBoxReadCursor(visualSampleEntryBytes('av01'))
		cursor.pos = 8

		const entry = readVisualSampleEntry(cursor, 'av01')

		expectType<Equal<typeof entry, VisualSampleEntry<'av01', number>>>(true)
		assert.strictEqual(entry.type, 'av01')
		assert.strictEqual(entry.width, 1920)
		assert.strictEqual(entry.height, 1080)
		assert.strictEqual(cursor.pos, 86)
	})

	it('should keep the literal box type and the int64 mode in a readers map', function () {
		const bytes = visualSampleEntryBytes('av01')
		const [entry] = readIsoBoxes(bytes, { readers: { av01: readVisualSampleEntry } })
		const [bigEntry] = readIsoBoxes(bytes, {
			int64: readInt64AsBigInt,
			readers: { av01: readVisualSampleEntry },
		})

		assert.ok(isIsoBoxType('av01', entry))
		assert.ok(isIsoBoxType('av01', bigEntry))
		expectType<Equal<typeof entry, VisualSampleEntry<'av01', number>>>(true)
		expectType<Equal<typeof bigEntry, VisualSampleEntry<'av01', bigint>>>(true)
		assert.deepStrictEqual(bigEntry, entry)
	})

	it('should not register under the key of an audio sample entry', function () {
		const bytes = visualSampleEntryBytes('ec-3')
		// @ts-expect-error The reader of `ec-3` returns an `AudioSampleEntry`.
		const boxes = readIsoBoxes(bytes, { readers: { 'ec-3': readVisualSampleEntry } })

		assert.strictEqual(boxes.length, 1)
	})
})
