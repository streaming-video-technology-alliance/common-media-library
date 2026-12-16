/**
 * The payload of one ID3 PES packet, with its PTS.
 *
 * @public
 */
export type TimedMetadataSample = {
	/** The PTS in 90 kHz units, after the rollover extension. */
	pts: number
	/** The payload of the PES packet. A view over the PES buffer. */
	data: Uint8Array
}
