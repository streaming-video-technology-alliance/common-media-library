import {
	createDefaultReaderConfig,
	createDefaultWriterConfig,
	isIsoBoxType,
	readIsoBoxes,
	writeAudioSampleEntry,
	writeIsoBoxes,
	writeVisualSampleEntry,
} from '@svta/cml-iso-bmff'
import assert from 'node:assert'
import { readFile } from 'node:fs/promises'
import { describe, it } from 'vite-plus/test'
import { audioSampleEntryBytes, visualSampleEntryBytes } from '../util/sampleEntryBytes.ts'

describe('createDefaultWriterConfig', function () {
	it('should write the boxes that createDefaultReaderConfig reads', async function () {
		// #region example
		const isoFile = await readFile(new URL('../fixtures/emsg.m4s', import.meta.url))
		const boxes = readIsoBoxes(isoFile, createDefaultReaderConfig())

		const bytes = writeIsoBoxes(boxes, createDefaultWriterConfig())
		// #endregion example

		assert.strictEqual(Buffer.compare(bytes, isoFile), 0)
	})

	it('should have a writer for each box type of createDefaultReaderConfig', function () {
		const { readers } = createDefaultReaderConfig()
		const { writers } = createDefaultWriterConfig()

		assert.deepStrictEqual(Object.keys(writers).sort(), Object.keys(readers ?? {}).sort())
	})

	it('should write each audio sample entry type that createDefaultReaderConfig reads', function () {
		const { writers } = createDefaultWriterConfig()

		for (const type of ['ac-3', 'ac-4', 'ec-3', 'fLaC', 'Opus'] as const) {
			const bytes = audioSampleEntryBytes(type)
			const boxes = readIsoBoxes(bytes, createDefaultReaderConfig())

			assert.strictEqual(writers[type], writeAudioSampleEntry, type)
			assert.ok(boxes[0] && isIsoBoxType(type, boxes[0]), type)
			assert.deepStrictEqual(writeIsoBoxes(boxes, { writers }), bytes, type)
		}
	})

	it('should write each visual sample entry type that createDefaultReaderConfig reads', function () {
		const { writers } = createDefaultWriterConfig()

		for (const type of ['av01', 'dav1', 'dva1', 'dvav', 'dvh1', 'dvhe', 'vp09'] as const) {
			const bytes = visualSampleEntryBytes(type)
			const boxes = readIsoBoxes(bytes, createDefaultReaderConfig())

			assert.strictEqual(writers[type], writeVisualSampleEntry, type)
			assert.ok(boxes[0] && isIsoBoxType(type, boxes[0]), type)
			assert.deepStrictEqual(writeIsoBoxes(boxes, { writers }), bytes, type)
		}
	})
})
