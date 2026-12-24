import {
	createSteeringEngine,
	DEFAULT_TTL,
	SteeringErrorType,
	type SteeringEngineConfig,
	type SteeringError,
} from '@svta/cml-content-steering'
import {
	SVTA_CONTENT_STEERING_MANIFEST_LOAD_ERROR,
	SVTA_CONTENT_STEERING_MANIFEST_PARSE_ERROR,
} from '@svta/cml-error-codes'
import { deepEqual, equal, ok } from 'node:assert'
import { afterEach, beforeEach, describe, it, vi } from 'vite-plus/test'
import {
	advance,
	createStubRequester,
	manifestResponse,
	type StubResponse,
} from './createStubRequester.ts'

afterEach(() => {
	vi.useRealTimers()
})

const NOW = Date.parse('Sun, 06 Nov 1994 08:49:37 GMT')
const MANIFEST = { VERSION: 1, TTL: 60, 'PATHWAY-PRIORITY': ['CDN-B', 'CDN-A'] }
const CLONE = {
	'BASE-ID': 'CDN-A',
	ID: 'CDN-A-CLONE',
	'URI-REPLACEMENT': { HOST: 'backup.example.com' },
}

type RequestError = Exclude<SteeringError, { type: typeof SteeringErrorType.CALLBACK }>

function setup(protocol: 'hls' | 'dash', ...responses: StubResponse[]) {
	const stub = createStubRequester(...responses)
	const errors: RequestError[] = []
	const manifests: unknown[] = []
	const config: SteeringEngineConfig = {
		protocol,
		uri: 'https://steering.example.com/a/manifest.json',
		pathways: ['CDN-A', 'CDN-B'],
		pathway: 'CDN-A',
		requester: stub.requester,
		onError: error => {
			if (error.type !== SteeringErrorType.CALLBACK) {
				errors.push(error)
			}
		},
		onManifest: manifest => manifests.push(manifest),
	}
	const engine = createSteeringEngine(config)

	return { ...stub, engine, errors, manifests }
}

describe('createSteeringEngine responses', () => {
	beforeEach(() => {
		vi.useFakeTimers({ now: NOW, toFake: ['setTimeout', 'clearTimeout', 'Date', 'performance'] })
	})

	describe('valid Steering Manifest', () => {
		it('applies the Steering Manifest and requests again after TTL seconds', async () => {
			//#region example
			const { engine, requests, manifests } = setup(
				'hls',
				manifestResponse(MANIFEST),
				manifestResponse(MANIFEST),
			)

			await engine.start()

			deepEqual(manifests, [MANIFEST])
			equal(engine.pathway, 'CDN-B')

			await advance(59999)
			equal(requests.length, 1)

			await advance(1)
			equal(requests.length, 2)
			engine.stop()
			//#endregion example
		})

		it('waits at least 1 second before the next request for a TTL below 1 second', async () => {
			const { engine, requests } = setup(
				'hls',
				manifestResponse({ ...MANIFEST, TTL: 0.001 }),
				manifestResponse(MANIFEST),
			)

			await engine.start()

			await advance(999)
			equal(requests.length, 1)

			await advance(1)
			equal(requests.length, 2)
			engine.stop()
		})

		it('accepts an empty PATHWAY-CLONES array', async () => {
			const { engine, errors } = setup(
				'hls',
				manifestResponse({ ...MANIFEST, 'PATHWAY-CLONES': [] }),
			)

			await engine.start()
			engine.stop()

			equal(errors.length, 0)
			equal(engine.pathway, 'CDN-B')
		})

		it('keeps the first of each pathway ID in PATHWAY-PRIORITY', async () => {
			const { engine } = setup(
				'hls',
				// @ts-expect-error - a pathway ID that is not a string
				manifestResponse({ ...MANIFEST, 'PATHWAY-PRIORITY': ['CDN-B', 7, 'CDN-B', 'CDN-A'] }),
			)

			await engine.start()
			engine.stop()

			deepEqual(engine.priority, ['CDN-B', 'CDN-A'])
		})

		it('treats a response without status as status 200', async () => {
			const { engine } = setup('hls', { data: JSON.stringify(MANIFEST) })

			await engine.start()
			engine.stop()

			equal(engine.pathway, 'CDN-B')
		})

		it('passes the response URI and the next request URI to onManifest', async () => {
			const contexts: unknown[] = []
			const manifest = { ...MANIFEST, 'RELOAD-URI': 'next.json' }
			const engine = createSteeringEngine({
				protocol: 'hls',
				uri: 'https://steering.example.com/a/manifest.json',
				pathways: ['CDN-A', 'CDN-B'],
				requester: request =>
					Promise.resolve({
						request,
						status: 200,
						url: 'https://cdn.example.com/b/manifest.json',
						data: JSON.stringify(manifest),
					}),
				onManifest: (_manifest, _clones, context) => contexts.push(context),
			})

			await engine.start()
			engine.stop()

			deepEqual(contexts, [
				{
					url: 'https://cdn.example.com/b/manifest.json',
					reloadUri: 'https://cdn.example.com/b/next.json',
				},
			])
		})

		it('accepts a body that is already parsed', async () => {
			const { engine } = setup('hls', { status: 200, data: MANIFEST })

			await engine.start()
			engine.stop()

			equal(engine.pathway, 'CDN-B')
		})

		it('resolves a relative RELOAD-URI against the response URI', async () => {
			const manifest = { ...MANIFEST, 'RELOAD-URI': 'next.json?session=1' }
			const { engine, requests } = setup(
				'hls',
				manifestResponse(manifest, 'https://cdn.example.com/b/manifest.json'),
				manifestResponse(MANIFEST),
			)

			await engine.start()
			await advance(60000)
			engine.stop()

			equal(requests[1].url, 'https://cdn.example.com/b/next.json?session=1&_HLS_pathway=CDN-B')
		})

		it('resolves a relative RELOAD-URI against the request URI without a response URI', async () => {
			const manifest = { ...MANIFEST, 'RELOAD-URI': '../reload.json' }
			const { engine, requests } = setup(
				'hls',
				manifestResponse(manifest),
				manifestResponse(MANIFEST),
			)

			await engine.start()
			await advance(60000)
			engine.stop()

			equal(requests[1].url, 'https://steering.example.com/reload.json?_HLS_pathway=CDN-B')
		})

		it('keeps the RELOAD-URI for later requests until a Steering Manifest replaces it', async () => {
			const { engine, requests } = setup(
				'hls',
				manifestResponse({
					...MANIFEST,
					'RELOAD-URI': 'https://cdn.example.com/steering/next.json',
				}),
				manifestResponse(MANIFEST),
				manifestResponse({ ...MANIFEST, 'RELOAD-URI': 'other.json' }),
				manifestResponse(MANIFEST),
			)

			await engine.start()
			await advance(60000)
			await advance(60000)
			await advance(60000)
			engine.stop()

			equal(requests.length, 4)
			equal(requests[1].url, 'https://cdn.example.com/steering/next.json?_HLS_pathway=CDN-B')
			equal(requests[2].url, 'https://cdn.example.com/steering/next.json?_HLS_pathway=CDN-B')
			equal(requests[3].url, 'https://cdn.example.com/steering/other.json?_HLS_pathway=CDN-B')
		})

		it('reports a relative RELOAD-URI of a data URI as a parse error', async () => {
			const manifest = { ...MANIFEST, 'RELOAD-URI': 'next.json' }
			const uri = `data:application/json,${encodeURIComponent(JSON.stringify(manifest))}`
			const errors: RequestError[] = []
			const engine = createSteeringEngine({
				protocol: 'hls',
				uri,
				pathways: ['CDN-A', 'CDN-B'],
				requester: request =>
					Promise.resolve({
						request,
						status: 200,
						url: request.url,
						data: JSON.stringify(manifest),
					}),
				onError: error => {
					if (error.type !== SteeringErrorType.CALLBACK) {
						errors.push(error)
					}
				},
			})

			await engine.start()
			engine.stop()

			equal(errors[0].type, 'parse')
			ok(errors[0].message.includes('RELOAD-URI'))
			equal(engine.pathway, undefined)
		})
	})

	describe('invalid Steering Manifest', () => {
		it('reports a parse error for a body that is not JSON and requests again after DEFAULT_TTL', async () => {
			const { engine, errors, requests } = setup(
				'hls',
				{ status: 200, data: '<html>' },
				manifestResponse(MANIFEST),
			)

			await engine.start()

			equal(errors[0].type, 'parse')
			equal(errors[0].status, 200)
			ok(errors[0].cause instanceof SyntaxError)
			equal(errors[0].retryDelay, DEFAULT_TTL * 1000)
			equal(engine.pathway, 'CDN-A')

			await advance(DEFAULT_TTL * 1000)
			engine.stop()

			equal(requests.length, 2)
		})

		it('reports a parse error for a Steering Manifest without a positive TTL', async () => {
			const { engine, errors } = setup('hls', manifestResponse({ ...MANIFEST, TTL: 0 }))

			await engine.start()
			engine.stop()

			equal(errors[0].type, 'parse')
			equal(errors[0].retryDelay, DEFAULT_TTL * 1000)
		})

		it('reports a parse error for a TTL too large to be finite', async () => {
			const data = '{"VERSION":1,"TTL":1e400,"PATHWAY-PRIORITY":["CDN-B","CDN-A"]}'
			const { engine, errors } = setup('hls', { status: 200, data })

			await engine.start()
			engine.stop()

			equal(errors[0].type, 'parse')
			equal(errors[0].retryDelay, DEFAULT_TTL * 1000)
		})

		it('names the finite rule in the message for a TTL that is not finite', async () => {
			const data = '{"VERSION":1,"TTL":1e400,"PATHWAY-PRIORITY":["CDN-B","CDN-A"]}'
			const { engine, errors } = setup('hls', { status: 200, data })

			await engine.start()
			engine.stop()

			equal(errors[0].message, 'The Steering Manifest has no positive, finite TTL.')
		})

		it('keeps the previous state after an invalid Steering Manifest', async () => {
			const { engine, errors } = setup(
				'hls',
				manifestResponse(MANIFEST),
				manifestResponse({ ...MANIFEST, 'PATHWAY-PRIORITY': [] }),
			)

			await engine.start()
			await advance(60000)
			engine.stop()

			equal(errors[0].type, 'parse')
			equal(errors[0].retryDelay, 60000)
			equal(engine.pathway, 'CDN-B')
		})

		it('retries after a VERSION other than 1 for HLS', async () => {
			const { engine, errors } = setup('hls', manifestResponse({ ...MANIFEST, VERSION: 2 }))

			await engine.start()
			engine.stop()

			equal(errors[0].type, 'parse')
			equal(errors[0].retryDelay, DEFAULT_TTL * 1000)
		})

		it('writes a string VERSION with quotes in the message', async () => {
			const data = JSON.stringify({ ...MANIFEST, VERSION: '1' })
			const { engine, errors } = setup('hls', { status: 200, data })

			await engine.start()
			engine.stop()

			equal(errors[0].message, 'The Steering Manifest has VERSION "1", not 1.')
		})

		it('reports a parse error and retries when the DASH response body is a Uint8Array', async () => {
			const { engine, errors, requests } = setup(
				'dash',
				{ status: 200, data: new Uint8Array([1, 2, 3]) },
				manifestResponse(MANIFEST),
			)

			await engine.start()

			equal(errors[0].type, 'parse')
			equal(errors[0].retryDelay, DEFAULT_TTL * 1000)
			equal(engine.pathway, 'CDN-A')

			await advance(DEFAULT_TTL * 1000)
			engine.stop()

			equal(requests.length, 2)
		})

		it('ends the requests after a VERSION other than 1 for DASH and uses the fallback priority list', async () => {
			const { engine, errors, requests } = setup(
				'dash',
				manifestResponse(MANIFEST),
				manifestResponse({ ...MANIFEST, VERSION: 2 }),
			)

			await engine.start()
			equal(engine.pathway, 'CDN-B')

			await advance(60000)
			equal(errors[0].type, 'parse')
			equal(errors[0].retryDelay, undefined)

			engine.penalize()
			equal(engine.pathway, 'CDN-A')

			await advance(3600000)
			engine.stop()

			equal(requests.length, 2)
		})

		it('says that no request follows a DASH VERSION error', async () => {
			const { engine, errors } = setup('dash', manifestResponse({ ...MANIFEST, VERSION: 2 }))

			await engine.start()
			engine.stop()

			ok(errors[0].message.includes('No request follows.'))
		})

		it('ends the requests after a Steering Manifest without VERSION for DASH', async () => {
			const { engine, errors, requests } = setup(
				'dash',
				manifestResponse({ TTL: 60, 'PATHWAY-PRIORITY': ['CDN-B'] }),
			)

			await engine.start()
			await advance(3600000)
			engine.stop()

			equal(requests.length, 1)
			ok(errors[0].message.includes('No request follows.'))
		})

		it('drops the clones after a DASH VERSION error', async () => {
			const { engine } = setup(
				'dash',
				manifestResponse({
					...MANIFEST,
					'PATHWAY-PRIORITY': ['CDN-A-CLONE', 'CDN-B'],
					'PATHWAY-CLONES': [CLONE],
				}),
				manifestResponse({ ...MANIFEST, VERSION: 2 }),
			)

			await engine.start()
			equal(engine.pathway, 'CDN-A-CLONE')

			await advance(60000)
			engine.stop()

			equal(engine.pathway, 'CDN-A')
			deepEqual(engine.priority, ['CDN-A', 'CDN-B'])
		})

		it('keeps a priority list from update() when a DASH VERSION error ends steering', async () => {
			const { engine, requests } = setup('dash', manifestResponse({ ...MANIFEST, VERSION: 2 }))

			engine.update({ priority: ['CDN-B', 'CDN-A'] })
			await engine.start()
			await advance(3600000)
			engine.stop()

			equal(requests.length, 1)
			equal(engine.pathway, 'CDN-B')
			deepEqual(engine.priority, ['CDN-B', 'CDN-A'])
		})
	})

	describe('HTTP 410', () => {
		it('ends the requests and uses the fallback priority list when no Steering Manifest arrived', async () => {
			const { engine, errors, requests } = setup('hls', { status: 410 })

			await engine.start()

			equal(errors[0].type, 'load')
			equal(errors[0].status, 410)
			equal(errors[0].retryDelay, undefined)
			equal(engine.pathway, 'CDN-A')

			engine.penalize()
			equal(engine.pathway, 'CDN-B')

			await advance(3600000)
			engine.stop()

			equal(requests.length, 1)
		})

		it('keeps the priority list of the last valid Steering Manifest', async () => {
			const { engine } = setup(
				'hls',
				manifestResponse({ ...MANIFEST, 'PATHWAY-PRIORITY': ['CDN-B'] }),
				{ status: 410 },
			)

			await engine.start()
			await advance(60000)

			engine.penalize()
			engine.stop()

			equal(engine.pathway, 'CDN-B')
		})

		it('keeps the clones of the last valid Steering Manifest after a 410', async () => {
			const { engine } = setup(
				'hls',
				manifestResponse({
					...MANIFEST,
					'PATHWAY-PRIORITY': ['CDN-A-CLONE', 'CDN-B'],
					'PATHWAY-CLONES': [CLONE],
				}),
				{ status: 410 },
			)

			await engine.start()
			await advance(60000)
			engine.stop()

			equal(engine.pathway, 'CDN-A-CLONE')
			deepEqual(engine.priority, ['CDN-A-CLONE', 'CDN-B'])
		})

		it('keeps a priority list from update() when a 410 ends steering', async () => {
			const { requester } = createStubRequester({ status: 410 })
			const engine = createSteeringEngine({
				protocol: 'hls',
				uri: 'https://steering.example.com/a/manifest.json',
				pathways: ['CDN-A', 'CDN-B', 'CDN-C'],
				pathway: 'CDN-A',
				requester,
			})

			engine.update({ priority: ['CDN-A', 'CDN-C', 'CDN-B'] })
			await engine.start()
			engine.stop()

			deepEqual(engine.priority, ['CDN-A', 'CDN-C', 'CDN-B'])
		})

		it('selects the first pathway of the fallback priority list after a 410 for an engine without a configured pathway', async () => {
			const { requester } = createStubRequester({ status: 410 })
			const engine = createSteeringEngine({
				protocol: 'hls',
				uri: 'https://steering.example.com/a/manifest.json',
				pathways: ['CDN-A', 'CDN-B'],
				requester,
			})

			await engine.start()
			engine.stop()

			equal(engine.pathway, 'CDN-A')
			deepEqual(engine.priority, ['CDN-A', 'CDN-B'])
		})
	})

	describe('HTTP 429', () => {
		it('requests again after the Retry-After seconds', async () => {
			const { engine, errors, requests } = setup(
				'hls',
				{ status: 429, headers: { 'Retry-After': '120' } },
				manifestResponse(MANIFEST),
			)

			await engine.start()

			equal(errors[0].status, 429)
			equal(errors[0].retryDelay, 120000)

			await advance(119999)
			equal(requests.length, 1)

			await advance(1)
			engine.stop()

			equal(requests.length, 2)
		})

		it('requests again at the Retry-After HTTP date', async () => {
			const { engine, errors } = setup('hls', {
				status: 429,
				headers: { 'retry-after': 'Sun, 06 Nov 1994 08:51:37 GMT' },
			})

			await engine.start()
			engine.stop()

			equal(errors[0].retryDelay, 120000)
		})

		it('requests again at a Retry-After date in the asctime format', async () => {
			const { engine, errors } = setup('hls', {
				status: 429,
				headers: { 'retry-after': 'Sun Nov  6 08:51:37 1994' },
			})

			await engine.start()
			engine.stop()

			equal(errors[0].retryDelay, 120000)
		})

		it('keeps the remaining Retry-After wait across stop() and start()', async () => {
			const { engine, requests } = setup(
				'hls',
				{ status: 429, headers: { 'retry-after': '120' } },
				manifestResponse(MANIFEST),
			)

			await engine.start()
			await advance(30000)
			engine.stop()
			await advance(60000)

			await engine.start()
			await advance(29999)
			equal(requests.length, 1)

			await advance(1)
			engine.stop()

			equal(requests.length, 2)
		})

		it('uses the previous TTL for a Retry-After HTTP date in the past', async () => {
			const { engine, errors } = setup('hls', {
				status: 429,
				headers: { 'retry-after': 'Sun, 06 Nov 1994 08:00:00 GMT' },
			})

			await engine.start()
			engine.stop()

			equal(errors[0].retryDelay, DEFAULT_TTL * 1000)
		})

		it('ignores a Retry-After with too many digits to be finite', async () => {
			const { engine, errors } = setup('hls', {
				status: 429,
				headers: { 'retry-after': '9'.repeat(400) },
			})

			await engine.start()
			engine.stop()

			equal(errors[0].retryDelay, DEFAULT_TTL * 1000)
		})

		it('uses the previous TTL without a valid Retry-After', async () => {
			const { engine, errors } = setup('hls', { status: 429, headers: { 'retry-after': 'soon' } })

			await engine.start()
			engine.stop()

			equal(errors[0].retryDelay, DEFAULT_TTL * 1000)
		})

		it('requests again after the previous TTL when a 429 response has no headers', async () => {
			const { engine, errors } = setup('hls', { status: 429 })

			await engine.start()
			engine.stop()

			equal(errors[0].status, 429)
			equal(errors[0].retryDelay, DEFAULT_TTL * 1000)
		})

		it('does not change the TTL for HLS', async () => {
			const { engine, errors } = setup(
				'hls',
				manifestResponse(MANIFEST),
				{ status: 429, headers: { 'retry-after': '5' } },
				{ status: 500 },
			)

			await engine.start()
			await advance(60000)
			await advance(5000)
			engine.stop()

			equal(errors[1].status, 500)
			equal(errors[1].retryDelay, 60000)
		})

		it('replaces the TTL with the Retry-After value for DASH', async () => {
			const { engine, errors } = setup(
				'dash',
				manifestResponse(MANIFEST),
				{ status: 429, headers: { 'retry-after': '5' } },
				{ status: 500 },
			)

			await engine.start()
			await advance(60000)
			await advance(5000)
			engine.stop()

			equal(errors[1].status, 500)
			equal(errors[1].retryDelay, 5000)
		})

		it('does not change the TTL for DASH when the Retry-After has too many digits to be finite', async () => {
			const { engine, errors } = setup(
				'dash',
				manifestResponse(MANIFEST),
				{ status: 429, headers: { 'retry-after': '9'.repeat(400) } },
				{ status: 500 },
			)

			await engine.start()
			await advance(60000)
			await advance(60000)
			engine.stop()

			equal(errors[1].status, 500)
			equal(errors[1].retryDelay, 60000)
		})

		it('ignores a Retry-After of 0 for DASH and keeps the previous TTL for retries and penalties', async () => {
			const { engine, errors, requests } = setup(
				'dash',
				manifestResponse(MANIFEST),
				{ status: 429, headers: { 'retry-after': '0' } },
				{ status: 503 },
			)

			await engine.start()
			equal(engine.pathway, 'CDN-B')

			await advance(60000)
			equal(errors[0].status, 429)
			equal(errors[0].retryDelay, 60000)
			equal(requests.length, 2)

			await advance(60000)
			equal(errors[1].status, 503)
			equal(errors[1].retryDelay, 60000)
			equal(requests.length, 3)

			engine.penalize()
			equal(engine.pathway, 'CDN-A')

			await advance(59999)
			equal(engine.pathway, 'CDN-A')

			await advance(1)
			engine.stop()

			equal(engine.pathway, 'CDN-B')
		})
	})

	describe('other failures', () => {
		it('reports a load error for another status and requests again after the previous TTL', async () => {
			const { engine, errors } = setup('hls', manifestResponse(MANIFEST), { status: 503 })

			await engine.start()
			await advance(60000)
			engine.stop()

			equal(errors[0].type, 'load')
			equal(errors[0].status, 503)
			equal(errors[0].retryDelay, 60000)
			equal(engine.pathway, 'CDN-B')
		})

		it('ignores a Retry-After header on a status other than 429', async () => {
			const { engine, errors } = setup('hls', {
				status: 503,
				headers: { 'retry-after': '5' },
			})

			await engine.start()
			engine.stop()

			equal(errors[0].status, 503)
			equal(errors[0].retryDelay, DEFAULT_TTL * 1000)
		})

		it('reports a load error for a network error', async () => {
			const cause = new TypeError('Failed to fetch')
			const { engine, errors } = setup('hls', cause)

			await engine.start()
			engine.stop()

			equal(errors[0].type, 'load')
			equal(errors[0].status, undefined)
			equal(errors[0].cause, cause)
			equal(errors[0].url, 'https://steering.example.com/a/manifest.json?_HLS_pathway=CDN-A')
		})

		it('reports a load error with the thrown value when the requester throws without a promise', async () => {
			const cause = new TypeError('Failed to fetch')
			const errors: RequestError[] = []
			const engine = createSteeringEngine({
				protocol: 'hls',
				uri: 'https://steering.example.com/a/manifest.json',
				pathways: ['CDN-A', 'CDN-B'],
				pathway: 'CDN-A',
				requester: () => {
					throw cause
				},
				onError: error => {
					if (error.type !== SteeringErrorType.CALLBACK) {
						errors.push(error)
					}
				},
			})

			await engine.start()
			engine.stop()

			equal(errors[0].type, 'load')
			equal(errors[0].cause, cause)
			equal(engine.pathway, 'CDN-A')
		})

		it('reports a load error and requests again when the requester resolves a value that is not a response object', async () => {
			const errors: RequestError[] = []
			const engine = createSteeringEngine({
				protocol: 'hls',
				uri: 'https://steering.example.com/a/manifest.json',
				pathways: ['CDN-A', 'CDN-B'],
				pathway: 'CDN-A',
				// @ts-expect-error - a requester that forgets to return a response
				requester: () => Promise.resolve(undefined),
				onError: error => {
					if (error.type !== SteeringErrorType.CALLBACK) {
						errors.push(error)
					}
				},
			})

			await engine.start()
			engine.stop()

			equal(errors[0].type, 'load')
			equal(errors[0].retryDelay, DEFAULT_TTL * 1000)
			equal(engine.pathway, 'CDN-A')
		})
	})

	describe('SVTA2070 codes', () => {
		it('sets the load code on a request error', async () => {
			const { engine, errors } = setup('hls', { status: 500 })

			await engine.start()
			engine.stop()

			equal(errors[0].type, 'load')
			equal(errors[0].code, SVTA_CONTENT_STEERING_MANIFEST_LOAD_ERROR)
		})

		it('sets the parse code on an invalid Steering Manifest', async () => {
			const { engine, errors } = setup('hls', manifestResponse({ ...MANIFEST, TTL: 0 }))

			await engine.start()
			engine.stop()

			equal(errors[0].type, 'parse')
			equal(errors[0].code, SVTA_CONTENT_STEERING_MANIFEST_PARSE_ERROR)
		})
	})
})
