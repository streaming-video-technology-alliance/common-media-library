/**
 * Returns `true` for a profile whose `avcC` box ends after the picture parameter sets: 66, 77, and 88.
 *
 * @internal
 */
export function isAvcProfileWithoutChroma(profile: number): boolean {
	return profile === 66 || profile === 77 || profile === 88
}
