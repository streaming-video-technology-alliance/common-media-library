import type { SubSampleInformationSubsample } from './SubSampleInformationSubsample.ts'

/**
 * An entry of the Sub-Sample Information Box (`subs`).
 *
 * @typeParam S - The type of a sub-sample. The default is the sub-sample of a version 0 or version 1 box.
 *
 * @public
 */
export type SubSampleInformationEntry<S = SubSampleInformationSubsample> = {
	sampleDelta: number
	subsamples: S[]
}
