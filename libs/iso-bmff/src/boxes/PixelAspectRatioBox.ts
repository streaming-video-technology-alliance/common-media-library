/**
 * Pixel Aspect Ratio Box (`pasp`).
 *
 * ISO/IEC 14496-12:2026 - 12.1.4
 *
 * The width of a pixel divided by its height is `hSpacing` divided by `vSpacing`.
 *
 * @public
 */
export type PixelAspectRatioBox = {
	type: 'pasp'

	/** The relative width of a pixel. `writePasp` takes a value above 0. */
	hSpacing: number

	/** The relative height of a pixel. `writePasp` takes a value above 0. */
	vSpacing: number
}
