import type { TrackRunBox } from '../boxes/TrackRunBox.ts'

/**
 * The sample defaults that `resolveTrunSamples` reads from a `tfhd` box or a `trex` box.
 * The fields are the defaults for the fields of a `TrackRunSample`.
 *
 * A `TrackFragmentHeaderBox` and a `TrackExtendsBox` are assignable to the type.
 * An object with only these fields is also valid, for defaults that do not come from a parsed box.
 *
 * @example
 * {@includeCode ../../test/resolveTrunSamples.test.ts#defaults}
 *
 * @public
 */
export type TrackRunSampleDefaults = {
	/** The default duration of a sample, in the timescale of the track. */
	readonly defaultSampleDuration?: number
	/** The default size of a sample in bytes. */
	readonly defaultSampleSize?: number
	/** The default flags of a sample. `decodeSampleFlags` returns the fields of the value. */
	readonly defaultSampleFlags?: number
}

/**
 * One sample of a `trun` box with the values that the `tfhd` and `trex` defaults supply.
 *
 * A field is `undefined` when the `trun` box, the `tfhd` box, and the `trex` box have no value for it.
 * With a `trex` box, `resolveTrunSamples` returns `Required<ResolvedTrackRunSample>`, and every field is a number.
 *
 * @public
 */
export type ResolvedTrackRunSample = {
	/** The duration of the sample, in the timescale of the track. */
	sampleDuration?: number
	/** The size of the sample in bytes. */
	sampleSize?: number
	/** The flags of the sample, as the `sample_flags` field of ISO/IEC 14496-12, clause 8.8.3.1. `decodeSampleFlags` returns the fields of the value. */
	sampleFlags?: number
	/** The composition time offset of the sample. A box with no offsets has 0. */
	sampleCompositionTimeOffset: number
}

/**
 * Resolves the fields of each sample of a `trun` box from the defaults of the `tfhd` box and the `trex` box.
 *
 * ISO/IEC 14496-12:2015 - 8.8.8.1
 *
 * A sample field of the `trun` box has priority. A missing field takes the default of the `tfhd` box, then the default of the `trex` box.
 * `firstSampleFlags` of the `trun` box replaces the default flags of the first sample only.
 * A missing composition time offset is 0.
 *
 * The `trex` box is the one of the track of the fragment: `tfhd.trackId === trex.trackId`. The function does not check the track.
 *
 * The function creates one object for each sample, also for a box with `sampleCount` and no `samples`.
 * The size of that box sets no limit on `sampleCount`. For data from the network, check `sampleCount` before the call.
 *
 * The function reads only the three default fields of the `tfhd` box and the `trex` box.
 * Each parameter also accepts an object with only those fields.
 *
 * @param trun - The `trun` box.
 * @param tfhd - The `tfhd` box of the same `traf` box, or its sample defaults, or `null`. An object with a `type` field must have the type `'tfhd'`.
 * @param trex - The `trex` box of the track, from the `moov` box, or its three sample defaults. An object with a `type` field must have the type `'trex'`.
 * @returns One object for each sample of the `trun` box, in the order of the box. Every field is a number.
 *
 * @example
 * {@includeCode ../../test/resolveTrunSamples.test.ts#example}
 *
 * @public
 */
export function resolveTrunSamples(
	trun: TrackRunBox,
	tfhd: (TrackRunSampleDefaults & { readonly type?: 'tfhd' }) | null | undefined,
	trex: Required<TrackRunSampleDefaults> & { readonly type?: 'trex' },
): Required<ResolvedTrackRunSample>[]
/**
 * Resolves the fields of each sample of a `trun` box from the defaults of the `tfhd` box, with no `trex` box.
 *
 * ISO/IEC 14496-12:2015 - 8.8.8.1
 *
 * A sample field of the `trun` box has priority. A missing field takes the default of the `tfhd` box.
 * A field with no value in a box is `undefined`. A missing composition time offset is 0.
 *
 * The function creates one object for each sample, also for a box with `sampleCount` and no `samples`.
 * The size of that box sets no limit on `sampleCount`. For data from the network, check `sampleCount` before the call.
 *
 * @param trun - The `trun` box.
 * @param tfhd - The `tfhd` box of the same `traf` box, or its sample defaults. The parameter is optional and accepts `null`. An object with a `type` field must have the type `'tfhd'`.
 * @param trex - The `trex` box of the track, or its sample defaults. The parameter is optional and accepts `null`. An object with a `type` field must have the type `'trex'`.
 * @returns One object for each sample of the `trun` box, in the order of the box.
 *
 * @public
 */
export function resolveTrunSamples(
	trun: TrackRunBox,
	tfhd?: (TrackRunSampleDefaults & { readonly type?: 'tfhd' }) | null,
	trex?: (TrackRunSampleDefaults & { readonly type?: 'trex' }) | null,
): ResolvedTrackRunSample[]
export function resolveTrunSamples(
	trun: TrackRunBox,
	tfhd?: TrackRunSampleDefaults | null,
	trex?: TrackRunSampleDefaults | null,
): ResolvedTrackRunSample[] {
	const duration = tfhd?.defaultSampleDuration ?? trex?.defaultSampleDuration
	const size = tfhd?.defaultSampleSize ?? trex?.defaultSampleSize
	const flags = tfhd?.defaultSampleFlags ?? trex?.defaultSampleFlags
	const result: ResolvedTrackRunSample[] = []
	const { samples, sampleCount } = trun
	let first = trun.firstSampleFlags

	if (samples) {
		for (const sample of samples) {
			result.push({
				sampleDuration: sample.sampleDuration ?? duration,
				sampleSize: sample.sampleSize ?? size,
				sampleFlags: sample.sampleFlags ?? first ?? flags,
				sampleCompositionTimeOffset: sample.sampleCompositionTimeOffset ?? 0,
			})
			first = undefined
		}
	} else {
		for (let i = 0; i < sampleCount; i++) {
			result.push({
				sampleDuration: duration,
				sampleSize: size,
				sampleFlags: first ?? flags,
				sampleCompositionTimeOffset: 0,
			})
			first = undefined
		}
	}

	return result
}
