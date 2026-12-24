import {
	createSteeringEngine,
	SteeringErrorType,
	type SteeringEngineConfig,
	type SteeringError,
	type SteeringRequester,
} from '@svta/cml-content-steering'
import { deepEqual, equal, ok, throws } from 'node:assert'
import { afterEach, beforeEach, describe, it, vi } from 'vite-plus/test'
import {
	advance,
	createDeferredRequester,
	createStubRequester,
	flush,
	manifestResponse,
} from './createStubRequester.ts'

afterEach(() => {
	vi.useRealTimers()
})

const MANIFEST = { VERSION: 1, TTL: 300, 'PATHWAY-PRIORITY': ['CDN-B', 'CDN-A'] }

function config(
	requester: SteeringRequester,
	overrides: Partial<SteeringEngineConfig> = {},
): SteeringEngineConfig {
	return {
		protocol: 'hls',
		uri: 'https://steering.example.com/manifest.json',
		pathways: ['CDN-A', 'CDN-B'],
		pathway: 'CDN-A',
		requester,
		...overrides,
	}
}

describe('createSteeringEngine lifecycle', () => {
	beforeEach(() => {
		vi.useFakeTimers({ now: 1e12, toFake: ['setTimeout', 'clearTimeout', 'Date', 'performance'] })
	})

	it('resolves the promise of start() after onManifest', async () => {
		const events: string[] = []
		const { requester } = createStubRequester(manifestResponse(MANIFEST))
		const engine = createSteeringEngine(
			config(requester, { onManifest: () => events.push('manifest') }),
		)

		await engine.start()
		events.push('resolved')
		engine.stop()

		deepEqual(events, ['manifest', 'resolved'])
	})

	it('returns the same promise for a second start()', () => {
		const { requester } = createDeferredRequester()
		const engine = createSteeringEngine(config(requester))

		const first = engine.start()
		const second = engine.start()
		engine.stop()

		equal(first, second)
	})

	it('resolves the promise of start() when the requester fails', async () => {
		const engine = createSteeringEngine(config(() => Promise.reject(new Error('offline'))))

		await engine.start()
		engine.stop()

		equal(engine.pathway, 'CDN-A')
	})

	it('resolves a pending promise of start() on stop() and ignores the late response', async () => {
		const { requester, answers } = createDeferredRequester()
		const changes: string[] = []
		const engine = createSteeringEngine(
			config(requester, { onPathwayChange: pathway => changes.push(pathway) }),
		)

		const promise = engine.start()
		engine.stop()
		await promise

		answers[0]({ status: 200, data: JSON.stringify(MANIFEST) })
		await flush()

		deepEqual(changes, [])
		equal(engine.pathway, 'CDN-A')
	})

	it('waits for the rest of the TTL when it resumes', async () => {
		//#region example
		const { requester, requests } = createStubRequester(
			manifestResponse(MANIFEST),
			manifestResponse(MANIFEST),
		)
		const engine = createSteeringEngine(config(requester))

		await engine.start()
		await advance(100000)
		engine.stop()
		await advance(50000)

		await engine.start()
		equal(requests.length, 1)

		await advance(149999)
		equal(requests.length, 1)

		await advance(1)
		engine.stop()

		equal(requests.length, 2)
		//#endregion example
	})

	it('requests at once when it resumes after the TTL', async () => {
		const { requester, requests } = createStubRequester(
			manifestResponse(MANIFEST),
			manifestResponse(MANIFEST),
		)
		const engine = createSteeringEngine(config(requester))

		await engine.start()
		engine.stop()
		await advance(300000)

		await engine.start()
		engine.stop()

		equal(requests.length, 2)
	})

	it('does not send the next request before the full TTL when the TTL exceeds the setTimeout cap', async () => {
		const MAX_DELAY = 2147483647
		const longManifest = { VERSION: 1, TTL: 3000000, 'PATHWAY-PRIORITY': ['CDN-B', 'CDN-A'] }
		const { requester, requests } = createStubRequester(
			manifestResponse(longManifest),
			manifestResponse(MANIFEST),
		)
		const engine = createSteeringEngine(config(requester))

		await engine.start()

		await advance(MAX_DELAY)
		equal(requests.length, 1)

		await advance(3000000000 - MAX_DELAY)
		engine.stop()

		equal(requests.length, 2)
	})

	it('clears the request timer and the penalty timer on stop()', async () => {
		const { requester } = createStubRequester(manifestResponse(MANIFEST))
		const engine = createSteeringEngine(config(requester))

		await engine.start()
		engine.penalize('CDN-A')
		equal(vi.getTimerCount(), 2)

		engine.stop()
		equal(vi.getTimerCount(), 0)
	})

	it('selects again on start() when a penalty ended while the engine was stopped', async () => {
		const { requester } = createStubRequester(manifestResponse(MANIFEST))
		const engine = createSteeringEngine(config(requester, { penalty: 1000 }))

		await engine.start()
		engine.penalize()
		equal(engine.pathway, 'CDN-A')

		engine.stop()
		await advance(1000)
		equal(engine.pathway, 'CDN-A')

		await engine.start()
		engine.stop()

		equal(engine.pathway, 'CDN-B')
	})

	it('sends no request on start() after a 410', async () => {
		const { requester, requests } = createStubRequester({ status: 410 })
		const engine = createSteeringEngine(config(requester))

		await engine.start()
		engine.stop()
		await engine.start()
		engine.stop()

		equal(requests.length, 1)
	})

	it('sends no request when onPathwayChange calls stop() inside start()', async () => {
		let stopInside = false
		const { requester, requests } = createStubRequester(
			manifestResponse(MANIFEST),
			manifestResponse(MANIFEST),
		)
		const engine = createSteeringEngine(
			config(requester, {
				penalty: 1000,
				onPathwayChange: () => {
					if (stopInside) {
						engine.stop()
					}
				},
			}),
		)

		await engine.start()
		engine.penalize()
		engine.stop()
		await advance(300000)

		stopInside = true
		await engine.start()
		await flush()

		equal(engine.pathway, 'CDN-B')
		equal(requests.length, 1)
	})

	it('returns the promise of a timer request to start()', async () => {
		const { requester, requests, answers } = createDeferredRequester()
		const engine = createSteeringEngine(config(requester))
		let resolved = false

		const first = engine.start()
		answers[0]({ status: 200, data: JSON.stringify(MANIFEST) })
		await first
		await advance(300000)
		equal(requests.length, 2)

		const second = engine.start()
		void second.then(() => {
			resolved = true
		})
		await flush()
		equal(resolved, false)

		answers[1]({ status: 200, data: JSON.stringify(MANIFEST) })
		await second
		engine.stop()

		equal(resolved, true)
	})

	it('sends a new request on start() after stop() during a request and ignores the first response', async () => {
		const { requester, requests, answers } = createDeferredRequester()
		const changes: string[] = []
		const engine = createSteeringEngine(
			config(requester, { onPathwayChange: pathway => changes.push(pathway) }),
		)

		const first = engine.start()
		engine.stop()
		await first

		const second = engine.start()
		equal(requests.length, 2)

		answers[0]({ status: 200, data: JSON.stringify(MANIFEST) })
		await flush()
		deepEqual(changes, [])

		answers[1]({ status: 200, data: JSON.stringify(MANIFEST) })
		await second
		engine.stop()

		deepEqual(changes, ['CDN-B'])
	})

	it('restarts once when onPathwayChange calls stop() and start() inside start()', async () => {
		let restart = false
		const { requester, requests } = createStubRequester(
			manifestResponse(MANIFEST),
			manifestResponse(MANIFEST),
		)
		const engine = createSteeringEngine(
			config(requester, {
				penalty: 1000,
				onPathwayChange: () => {
					if (restart) {
						restart = false
						engine.stop()
						void engine.start()
					}
				},
			}),
		)

		await engine.start()
		engine.penalize()
		engine.stop()
		await advance(300000)

		restart = true
		await engine.start()
		engine.stop()

		equal(requests.length, 2)
		equal(engine.pathway, 'CDN-B')
	})

	it('applies an update() from inside onManifest', async () => {
		const { requester } = createStubRequester(manifestResponse(MANIFEST))
		const engine = createSteeringEngine(
			config(requester, {
				onManifest: () => engine.update({ priority: ['CDN-A', 'CDN-B'] }),
			}),
		)

		await engine.start()
		engine.stop()

		equal(engine.pathway, 'CDN-A')
		deepEqual(engine.priority, ['CDN-A', 'CDN-B'])
	})

	it('reports a callback error without a caller to onError and continues', async () => {
		const cause = new Error('player bug')
		const errors: SteeringError[] = []
		const { requester } = createStubRequester(manifestResponse(MANIFEST))
		const engine = createSteeringEngine(
			config(requester, {
				onManifest: () => {
					throw cause
				},
				onError: error => errors.push(error),
			}),
		)

		await engine.start()
		engine.stop()

		equal(engine.pathway, 'CDN-B')
		deepEqual(errors, [
			{
				type: SteeringErrorType.CALLBACK,
				callback: 'onManifest',
				cause,
				message: 'The onManifest callback threw.',
			},
		])
		ok(!('code' in errors[0]))
	})

	it('throws a callback error to the caller of penalize() after it selects', async () => {
		const cause = new Error('player bug')
		const { requester } = createStubRequester(manifestResponse(MANIFEST))
		const engine = createSteeringEngine(
			config(requester, {
				onPathwayChange: pathway => {
					if (pathway === 'CDN-A') {
						throw cause
					}
				},
			}),
		)

		await engine.start()

		throws(
			() => engine.penalize(),
			error => error === cause,
		)
		engine.stop()

		equal(engine.pathway, 'CDN-A')
	})

	it('throws a callback error from the timer callback without onError', async () => {
		const cause = new Error('player bug')
		let fail = false
		const { requester } = createStubRequester(manifestResponse(MANIFEST))
		const engine = createSteeringEngine(
			config(requester, {
				penalty: 1000,
				onPathwayChange: () => {
					if (fail) {
						throw cause
					}
				},
			}),
		)

		await engine.start()
		engine.penalize()
		fail = true

		throws(
			() => vi.advanceTimersByTime(1001),
			error => error === cause,
		)
		engine.stop()

		equal(engine.pathway, 'CDN-B')
	})

	it('reports a getThroughput error and sends the request without throughput', async () => {
		const cause = new Error('player bug')
		const errors: SteeringError[] = []
		const { requester, requests } = createStubRequester(manifestResponse(MANIFEST))
		const engine = createSteeringEngine(
			config(requester, {
				getThroughput: () => {
					throw cause
				},
				onError: error => errors.push(error),
			}),
		)

		await engine.start()
		engine.stop()

		equal(requests[0].url, 'https://steering.example.com/manifest.json?_HLS_pathway=CDN-A')
		deepEqual(errors, [
			{
				type: SteeringErrorType.CALLBACK,
				callback: 'getThroughput',
				cause,
				message: 'The getThroughput callback threw.',
			},
		])
	})

	it('throws a callback error of start() from a timer callback without onError', async () => {
		const cause = new Error('player bug')
		const { requester } = createStubRequester(manifestResponse(MANIFEST))
		const engine = createSteeringEngine(
			config(requester, {
				getThroughput: () => {
					throw cause
				},
			}),
		)

		await engine.start()

		throws(
			() => vi.advanceTimersByTime(1),
			error => error === cause,
		)
		engine.stop()

		equal(engine.pathway, 'CDN-B')
	})
})
