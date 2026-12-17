import type { TrackOutput } from '../codec/TrackOutput.ts'
import type { TrackReader } from '../codec/TrackReader.ts'
import { addDefect } from '../codec/addDefect.ts'
import {
	STREAM_DEFECT_CODE_AUDIO_GAP,
	STREAM_DEFECT_CODE_AUDIO_OVERLAP,
	STREAM_DEFECT_CODE_PES_WITHOUT_PTS,
	STREAM_DEFECT_CODE_PTS_BEFORE_DTS,
} from '../StreamDefectCode.ts'
import { createFrameReaderState } from '../util/createFrameReaderState.ts'
import { joinPieces } from '../util/joinPieces.ts'
import type { AudioFormat } from './AudioFormat.ts'

/**
 * Creates the reader of one audio stream. The reader follows RFC 826 contract rules 6 and 9 and the rules of the two audio defects.
 *
 * A frame has a time from the PES headers. The first frame that starts in a PES packet has the PTS of that packet.
 * Each later frame of the packet has the time of the frame before it plus one duration.
 * The first sample of a result has the time from the PES headers. Each later sample of the result follows the sample before it.
 * The reader compares a PTS with the previous frame only if a frame starts in the PES packet.
 *
 * @param format - The functions of the audio format.
 *
 * @internal
 */
export function createAudioReader<F>(format: AudioFormat<F>): TrackReader {
	let frames = createFrameReaderState()
	// The end of the previous frame, from the PES headers.
	let end: number | undefined
	// The time of the partial frame in `frames`, from the PES headers.
	let partialTime = 0
	// The duration of the last frame in 90 kHz units.
	let frameDuration = 0
	// The time of the next sample of the current result.
	let time = 0

	function addSample(frame: F, frameTime: number, output: TrackOutput): void {
		const sampleCount = format.getSampleCount(frame)
		let track = output.track

		if (!track) {
			track = output.track = format.describe(frame, output.pid)
			time = frameTime
		}

		track.samples.push({
			pts: time,
			dts: time,
			duration: sampleCount,
			sync: true,
			units: [format.getUnit(frame)],
		})

		frameDuration = (sampleCount * 90000) / format.getSampleRate(frame)
		time += frameDuration
		end = frameTime + frameDuration
	}

	function drop(): void {
		frames = createFrameReaderState()
	}

	return {
		push(pts, dts, payload, output): void {
			const { pid, defects } = output

			if (pts === undefined) {
				addDefect(defects, STREAM_DEFECT_CODE_PES_WITHOUT_PTS, pid)
				drop()
				return
			}

			if (dts !== undefined && pts < dts) {
				addDefect(defects, STREAM_DEFECT_CODE_PTS_BEFORE_DTS, pid, pts)
			}

			const carried = frames.length > 0
			const list = format.read(frames, payload)
			let index = 0

			if (carried) {
				if (list.length === 0) {
					return
				}

				addSample(list[0], partialTime, output)

				// No frame starts in this PES packet, so its PTS is the time of no frame.
				if (list.length === 1 && frames.length === 0) {
					return
				}

				index = 1
			}

			if (end !== undefined && frameDuration > 0) {
				const difference = pts - end

				if (difference >= frameDuration) {
					addDefect(defects, STREAM_DEFECT_CODE_AUDIO_GAP, pid, pts, difference)
				} else if (difference <= -frameDuration) {
					addDefect(defects, STREAM_DEFECT_CODE_AUDIO_OVERLAP, pid, pts, -difference)
				}
			}

			let frameTime = pts

			for (; index < list.length; index++) {
				addSample(list[index], frameTime, output)
				frameTime += frameDuration
			}

			partialTime = frameTime
		},

		flush(): void {
			if (frames.length > 0) {
				const pieces = frames.pieces

				frames.pieces = [
					pieces.length === 1
						? pieces[0].slice(0, frames.length)
						: joinPieces(pieces, frames.length),
				]
			}
		},

		drop,

		hasPartialFrame(): boolean {
			return frames.length > 0
		},
	}
}
