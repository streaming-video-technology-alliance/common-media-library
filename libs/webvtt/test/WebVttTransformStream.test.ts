import { WebVttResultType, WebVttTransformStream, type WebVttResult } from '@svta/cml-webvtt'
import { deepStrictEqual, equal } from 'node:assert'
import { createReadStream, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { Readable } from 'node:stream'
import { describe, it } from 'vite-plus/test'
import './utils/pollyfill.ts'

// NOTE: This "polyfill" is here to make the example look like a browser fetch.
function fetch(path: string): Promise<{ body: ReadableStream<Uint8Array<ArrayBuffer>> }> {
	const body = Readable.toWeb(
		createReadStream(resolve(import.meta.dirname, '..', path)),
	) as ReadableStream<Uint8Array<ArrayBuffer>>
	return Promise.resolve({ body })
}

describe('WebVttTransformStream examples', () => {
	it('provides a valid example', async () => {
		//#region example
		const response = await fetch('./test/test.vtt')
		const stream = response.body
			.pipeThrough(new TextDecoderStream())
			.pipeThrough(new WebVttTransformStream())

		const results: WebVttResult[] = []

		for await (const result of stream) {
			results.push(result)
		}

		equal(results.filter(result => result.type === WebVttResultType.CUE).length, 7)
		equal(results.filter(result => result.type === WebVttResultType.TIMESTAMP_MAP).length, 1)
		equal(results.filter(result => result.type === WebVttResultType.REGION).length, 2)
		equal(results.filter(result => result.type === WebVttResultType.STYLE).length, 2)
		equal(results.filter(result => result.type === WebVttResultType.ERROR).length, 0)
		//#endregion example
	})
})

describe('WebVttTransformStream chunks', () => {
	it('gives the same results for a stream of small chunks', async () => {
		const vtt = readFileSync(resolve(import.meta.dirname, 'test.vtt'), 'utf-8')
		const read = async (chunkSize: number): Promise<WebVttResult[]> => {
			const stream = new ReadableStream<string>({
				start(controller) {
					for (let i = 0; i < vtt.length; i += chunkSize) {
						controller.enqueue(vtt.slice(i, i + chunkSize))
					}
					controller.close()
				},
			}).pipeThrough(new WebVttTransformStream())

			const results: WebVttResult[] = []
			for await (const result of stream) {
				results.push(result)
			}
			return results
		}

		const expected = await read(vtt.length)

		for (const chunkSize of [1, 7, 64]) {
			deepStrictEqual(await read(chunkSize), expected, `chunk size ${chunkSize}`)
		}
	})
})
