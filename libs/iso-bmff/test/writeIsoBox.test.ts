import { isIsoBoxType, readIsoBoxes, readTfdt, writeIsoBox, writeTfdt } from '@svta/cml-iso-bmff'
import assert from 'node:assert'
import { describe, it } from 'vite-plus/test'

describe('writeIsoBox', function () {
	it('should write one box', function () {
		// #region example
		const bytes = writeIsoBox(
			{ type: 'tfdt', version: 1, flags: 0, baseMediaDecodeTime: 90000 },
			{ writers: { tfdt: writeTfdt } },
		)
		// #endregion example

		const [tfdt] = readIsoBoxes(bytes, { readers: { tfdt: readTfdt } })

		assert.strictEqual(bytes.length, 20)
		assert.ok(isIsoBoxType('tfdt', tfdt))
		assert.strictEqual(tfdt.baseMediaDecodeTime, 90000)
	})

	it('should copy a raw box into a new buffer', function () {
		const raw = new Uint8Array([0x00, 0x00, 0x00, 0x08, 0x66, 0x72, 0x65, 0x65])

		const bytes = writeIsoBox({ type: 'free', bytes: raw })

		assert.deepStrictEqual(bytes, raw)
		assert.notStrictEqual(bytes.buffer, raw.buffer)
		assert.strictEqual(bytes.buffer.byteLength, raw.length)
	})
})
