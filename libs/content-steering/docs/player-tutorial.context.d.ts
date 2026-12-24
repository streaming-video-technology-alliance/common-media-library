// Declarations that the example check prepends to the blocks of player-tutorial.md.
type Variant = { uri: string; pathwayId: string; stableVariantId?: string }
declare const playlist: {
	uri: string
	steering: { serverUri: string; pathwayId?: string }
	variants: Variant[]
}
declare const mpdUri: string
declare const player: {
	getThroughput(): number | undefined
	selectVariant(variants: Variant[]): void
	retry(): void
	fail(): void
	log(message: string): void
}
declare const engine: import('@svta/cml-content-steering').SteeringEngine
declare let activeRequest: XMLHttpRequest | undefined
declare let variants: Variant[]
declare let clones: readonly import('@svta/cml-content-steering').PathwayClone[]
declare const usedPathways: Set<string>
declare function sendSteeringRequest(
	request: import('@svta/cml-utils').HttpRequest,
): Promise<import('@svta/cml-utils').HttpResponse>
declare function addClones(
	base: readonly Variant[],
	clones: readonly import('@svta/cml-content-steering').PathwayClone[],
): Variant[]
declare function getVariants(): Variant[]
declare function readSteering(
	mpd: Document,
): { uri: string; pathways: string[]; pathway: string; queryBeforeStart: boolean } | undefined
declare const steering: NonNullable<ReturnType<typeof readSteering>>
