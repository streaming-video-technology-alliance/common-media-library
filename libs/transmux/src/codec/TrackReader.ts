import type { TrackOutput } from './TrackOutput.ts'

/**
 * The reader of one elementary stream. It converts PES payloads to samples and keeps the state of the stream between calls.
 *
 * @internal
 */
export type TrackReader = {
	/**
	 * Reads the payload of one PES packet.
	 *
	 * @param pts - The PTS of the PES packet in 90 kHz units, after the rollover extension.
	 * @param dts - The DTS of the PES packet. The value is the PTS if the header has no DTS.
	 * @param payload - The bytes after the PES header.
	 * @param output - Receives the samples and the defects.
	 */
	push(
		pts: number | undefined,
		dts: number | undefined,
		payload: Uint8Array,
		output: TrackOutput,
	): void
	/** Ends the input. Writes each remaining sample to `output` and copies each byte that stays in the state. */
	flush(output: TrackOutput): void
	/**
	 * Ends the bytes that the next PES payload continues. The demuxer calls it when a PES packet is absent.
	 * A video reader keeps the bytes of the NAL unit in progress, as at `flush`. An audio reader removes its partial frame.
	 */
	drop(output: TrackOutput): void
	/** Returns `true` if the state holds a partial audio frame. */
	hasPartialFrame(): boolean
}
