import {
	createSteeringEngine,
	SteeringErrorType,
	type SteeringEngineConfig,
	type SteeringError,
	type SteeringRequester,
} from '@svta/cml-content-steering'
import { SVTA_CONTENT_STEERING_MANIFEST_LOAD_ERROR } from '@svta/cml-error-codes'
import { deepEqual, equal } from 'node:assert'
import { afterEach, beforeEach, describe, it, vi } from 'vite-plus/test'
import { advance, createDeferredRequester, flush } from './createStubRequester.ts'

const URI = 'https://steering.example.com/manifest.json'
const FIRST_URL = `${URI}?_HLS_pathway=CDN-A`

function manifest(TTL: number): { status: number; data: string } {
	return {
		status: 200,
		data: JSON.stringify({ VERSION: 1, TTL, 'PATHWAY-PRIORITY': ['CDN-B', 'CDN-A'] }),
	}
}

function config(
	requester: SteeringRequester,
	overrides: Partial<SteeringEngineConfig> = {},
): SteeringEngineConfig {
	return {
		protocol: 'hls',
		uri: URI,
		pathways: ['CDN-A', 'CDN-B'],
		pathway: 'CDN-A',
		requester,
		...overrides,
	}
}

describe('createSteeringEngine without a response', () => {
	beforeEach(() => {
		vi.useFakeTimers({ now: 1e12, toFake: ['setTimeout', 'clearTimeout', 'Date', 'performance'] })
	})

	afterEach(() => {
		vi.useRealTimers()
	})

	it('reports a load error and sends the next request after the TTL', async () => {
		const { requester, requests } = createDeferredRequester()
		const errors: SteeringError[] = []
		const engine = createSteeringEngine(config(requester, { onError: error => errors.push(error) }))

		const promise = engine.start()
		await advance(299999)
		equal(requests.length, 1)
		deepEqual(errors, [])

		await advance(1)
		await promise
		deepEqual(errors, [
			{
				type: SteeringErrorType.LOAD,
				code: SVTA_CONTENT_STEERING_MANIFEST_LOAD_ERROR,
				url: FIRST_URL,
				message: 'The Steering Manifest request had no response after 300 seconds.',
				retryDelay: 0,
			},
		])

		await advance(1)
		engine.stop()
		equal(requests.length, 2)
	})

	it('waits for the TTL of the last Steering Manifest', async () => {
		const { requester, requests, answers } = createDeferredRequester()
		const errors: SteeringError[] = []
		const engine = createSteeringEngine(config(requester, { onError: error => errors.push(error) }))

		const promise = engine.start()
		answers[0](manifest(20))
		await promise
		await advance(20000)
		equal(requests.length, 2)

		await advance(19999)
		equal(errors.length, 0)

		await advance(1)
		engine.stop()
		equal(errors.length, 1)
	})

	it('waits at least 10 seconds when the TTL is shorter', async () => {
		const { requester, requests, answers } = createDeferredRequester()
		const errors: SteeringError[] = []
		const engine = createSteeringEngine(config(requester, { onError: error => errors.push(error) }))

		const promise = engine.start()
		answers[0](manifest(1))
		await promise
		await advance(1000)
		equal(requests.length, 2)

		await advance(9999)
		equal(errors.length, 0)

		await advance(1)
		engine.stop()
		equal(errors.length, 1)
	})

	it('does not end the wait early when the TTL exceeds the setTimeout cap', async () => {
		const { requester, requests, answers } = createDeferredRequester()
		const errors: SteeringError[] = []
		const engine = createSteeringEngine(config(requester, { onError: error => errors.push(error) }))

		const promise = engine.start()
		answers[0](manifest(3000000))
		await promise
		await advance(2147483647)
		await advance(3000000000 - 2147483647)
		equal(requests.length, 2)

		await advance(1000)
		engine.stop()
		equal(errors.length, 0)
	})

	it('ignores a response that arrives after the wait', async () => {
		const { requester, requests, answers } = createDeferredRequester()
		const changes: string[] = []
		const engine = createSteeringEngine(
			config(requester, { onPathwayChange: pathway => changes.push(pathway) }),
		)

		void engine.start()
		await advance(300000)
		await advance(1)
		equal(requests.length, 2)

		answers[0](manifest(1))
		await flush()
		deepEqual(changes, [])
		equal(vi.getTimerCount(), 1)

		answers[1](manifest(300))
		await flush()
		engine.stop()
		deepEqual(changes, ['CDN-B'])
	})

	it('ignores a rejection that arrives after the wait', async () => {
		const rejections: ((cause: unknown) => void)[] = []
		const errors: SteeringError[] = []
		const engine = createSteeringEngine(
			config(() => new Promise((_, reject) => rejections.push(reject)), {
				onError: error => errors.push(error),
			}),
		)

		void engine.start()
		await advance(300000)
		await advance(1)
		equal(rejections.length, 2)

		rejections[0](new Error('aborted'))
		await flush()
		engine.stop()
		equal(errors.length, 1)
	})

	it('starts a new wait for each request', async () => {
		const { requester, requests } = createDeferredRequester()
		const errors: SteeringError[] = []
		const engine = createSteeringEngine(config(requester, { onError: error => errors.push(error) }))

		void engine.start()
		await advance(300000)
		await advance(1)
		await advance(300000)
		await advance(1)
		engine.stop()

		equal(errors.length, 2)
		equal(requests.length, 3)
	})

	it('cancels the wait when the response arrives', async () => {
		const { requester, requests, answers } = createDeferredRequester()
		const errors: SteeringError[] = []
		const engine = createSteeringEngine(config(requester, { onError: error => errors.push(error) }))

		const promise = engine.start()
		equal(vi.getTimerCount(), 1)

		await advance(299999)
		answers[0](manifest(300))
		await promise
		equal(vi.getTimerCount(), 1)

		await advance(299999)
		engine.stop()
		equal(requests.length, 1)
		deepEqual(errors, [])
	})

	it('cancels the wait when the response ends steering', async () => {
		const { requester, answers } = createDeferredRequester()
		const engine = createSteeringEngine(config(requester))

		const promise = engine.start()
		answers[0]({ status: 410 })
		await promise

		equal(vi.getTimerCount(), 0)
	})

	it('cancels the wait on stop() and sends a new request on start()', async () => {
		const { requester, requests } = createDeferredRequester()
		const errors: SteeringError[] = []
		const engine = createSteeringEngine(config(requester, { onError: error => errors.push(error) }))

		void engine.start()
		await advance(200000)
		engine.stop()
		equal(vi.getTimerCount(), 0)

		void engine.start()
		equal(requests.length, 2)

		await advance(299999)
		engine.stop()
		deepEqual(errors, [])
	})

	it('sends no request when onError calls stop()', async () => {
		const { requester, requests } = createDeferredRequester()
		const engine = createSteeringEngine(config(requester, { onError: () => engine.stop() }))

		void engine.start()
		await advance(300000)
		equal(vi.getTimerCount(), 0)

		await advance(300000)
		equal(requests.length, 1)

		void engine.start()
		engine.stop()
		equal(requests.length, 2)
	})

	it('sends one request when onError calls stop() and start()', async () => {
		const { requester, requests, answers } = createDeferredRequester()
		const engine = createSteeringEngine(
			config(requester, {
				onError: () => {
					engine.stop()
					void engine.start()
				},
			}),
		)

		void engine.start()
		await advance(300000)
		await advance(1)
		equal(requests.length, 2)

		const promise = engine.start()
		answers[1](manifest(300))
		await promise
		engine.stop()
		equal(engine.pathway, 'CDN-B')
	})

	it('leaves no timer when getThroughput calls stop()', () => {
		const { requester } = createDeferredRequester()
		const engine = createSteeringEngine(
			config(requester, {
				getThroughput: () => {
					engine.stop()
					return undefined
				},
			}),
		)

		void engine.start()
		equal(vi.getTimerCount(), 0)
	})

	it('requests the new URI when update() changed the URI during the wait', async () => {
		const { requester, requests } = createDeferredRequester()
		const engine = createSteeringEngine(config(requester))

		void engine.start()
		engine.update({ uri: 'https://steering.example.com/new.json' })
		await advance(300000)
		await advance(1)
		engine.stop()

		deepEqual(
			requests.map(request => request.url),
			[FIRST_URL, 'https://steering.example.com/new.json?_HLS_pathway=CDN-A'],
		)
	})
})
