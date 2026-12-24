import { createSteeringEngine, type SteeringEngineConfig } from '@svta/cml-content-steering'
import { deepEqual, equal } from 'node:assert'
import { afterEach, beforeEach, describe, it, vi } from 'vite-plus/test'
import {
	advance,
	createStubRequester,
	manifestResponse,
	type StubResponse,
} from './createStubRequester.ts'

const HOUR = 3600000
const MANIFEST = { VERSION: 1, TTL: 60, 'PATHWAY-PRIORITY': ['CDN-A', 'CDN-B', 'CDN-C'] }

async function started(overrides: Partial<SteeringEngineConfig>, ...responses: StubResponse[]) {
	const stub = createStubRequester(...responses)
	const engine = createSteeringEngine({
		protocol: 'hls',
		uri: 'https://steering.example.com/manifest.json',
		pathways: ['CDN-A', 'CDN-B', 'CDN-C'],
		pathway: 'CDN-A',
		requester: stub.requester,
		...overrides,
	})

	await engine.start()

	return { ...stub, engine }
}

function moveClock(ms: number): void {
	vi.setSystemTime(Date.now() + ms)
}

describe('createSteeringEngine with a change of the device clock', () => {
	beforeEach(() => {
		vi.useFakeTimers({
			now: Date.parse('Sun, 06 Nov 1994 08:49:37 GMT'),
			toFake: ['setTimeout', 'clearTimeout', 'Date', 'performance'],
		})
	})

	afterEach(() => {
		vi.useRealTimers()
	})

	it('requests again after the TTL when the clock moves back', async () => {
		const { engine, requests } = await started(
			{},
			manifestResponse(MANIFEST),
			manifestResponse(MANIFEST),
		)

		moveClock(-HOUR)
		await advance(59999)
		equal(requests.length, 1)

		await advance(1)
		equal(requests.length, 2)
		engine.stop()
	})

	it('ends a penalty after its duration when the clock moves back', async () => {
		const { engine } = await started(
			{ penalty: 30000 },
			manifestResponse({ ...MANIFEST, TTL: 7200 }),
		)

		engine.penalize()
		moveClock(-HOUR)
		await advance(29999)
		equal(engine.pathway, 'CDN-B')

		await advance(1)
		equal(engine.pathway, 'CDN-A')
		engine.stop()
	})

	it('keeps a penalty for its duration when the clock moves ahead', async () => {
		const { engine } = await started(
			{ penalty: 30000 },
			manifestResponse({ ...MANIFEST, TTL: 7200 }),
		)

		engine.penalize()
		moveClock(HOUR)
		deepEqual(engine.priority, ['CDN-B', 'CDN-C'])

		engine.penalize()
		equal(engine.pathway, 'CDN-C')
		engine.stop()
	})

	it('keeps the remaining wait across stop() and start() when the clock moves ahead', async () => {
		const { engine, requests } = await started(
			{},
			{ status: 429, headers: { 'retry-after': '120' } },
			manifestResponse(MANIFEST),
		)

		engine.stop()
		moveClock(HOUR)
		await engine.start()
		equal(requests.length, 1)

		await advance(119999)
		equal(requests.length, 1)

		await advance(1)
		equal(requests.length, 2)
		engine.stop()
	})

	it('keeps the wait of a Retry-After date when the clock moves back', async () => {
		const { engine, requests } = await started(
			{},
			{ status: 429, headers: { 'retry-after': 'Sun, 06 Nov 1994 08:51:37 GMT' } },
			manifestResponse(MANIFEST),
		)

		moveClock(-HOUR)
		await advance(119999)
		equal(requests.length, 1)

		await advance(1)
		equal(requests.length, 2)
		engine.stop()
	})
})
