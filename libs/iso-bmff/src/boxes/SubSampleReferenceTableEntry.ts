/**
 * The properties of a sub-sample of a Sub-Sample Information Box (`subs`) of version 2.
 *
 * ISO/IEC 14496-12:2026 - 8.7.7 and 8.7.10
 *
 * An entry of the Sub-Sample Reference Table Box (`ssrt`) has the same properties.
 *
 * @public
 */
export type SubSampleReferenceTableEntry = {
	discardable: number
	/** The number of bytes of `codecSpecificParameters` in the box, minus 1. The value is 0 to 3. */
	cspLengthMinus1: number
	/** `undefined` if the box has no priority for the sub-sample. */
	subsamplePriority?: number
	/** `undefined` if the box has no codec parameters for the sub-sample. */
	codecSpecificParameters?: number
}
