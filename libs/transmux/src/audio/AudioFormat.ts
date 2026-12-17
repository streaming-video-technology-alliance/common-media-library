import type { DemuxedTrack } from '../DemuxedTrack.ts'
import type { FrameReaderState } from '../util/FrameReaderState.ts'

/**
 * The functions of one audio format that `createAudioReader` calls.
 *
 * @internal
 */
export type AudioFormat<F> = {
	/** Reads the frames that are complete after `data`. Throws a `TransmuxError` for an invalid header. */
	read(state: FrameReaderState, data: Uint8Array): F[]
	/** Returns the number of samples of each channel in the frame. */
	getSampleCount(frame: F): number
	/** Returns the sample rate of the frame in Hz. */
	getSampleRate(frame: F): number
	/** Returns the bytes of the frame for the `units` of its sample. */
	getUnit(frame: F): Uint8Array
	/** Returns a number for the format of the frame. Two frames with the same `codec`, sample rate, channel count, and `config` have the same number. */
	getFormat(frame: F): number
	/** Creates the track of a result from its first frame, with no sample. */
	describe(frame: F, pid: number): DemuxedTrack
}
