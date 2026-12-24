import type { IsoBoxWriteConfig } from '../IsoBoxWriteConfig.ts'
import { writeArdi } from './writeArdi.ts'
import { writeAudioSampleEntry } from './writeAudioSampleEntry.ts'
import { writeAvc1 } from './writeAvc1.ts'
import { writeAvc2 } from './writeAvc2.ts'
import { writeAvc3 } from './writeAvc3.ts'
import { writeAvc4 } from './writeAvc4.ts'
import { writeAvcC } from './writeAvcC.ts'
import { writeCo64 } from './writeCo64.ts'
import { writeCtts } from './writeCtts.ts'
import { writeDref } from './writeDref.ts'
import { writeElng } from './writeElng.ts'
import { writeElst } from './writeElst.ts'
import { writeEmsg } from './writeEmsg.ts'
import { writeEnca } from './writeEnca.ts'
import { writeEncv } from './writeEncv.ts'
import { writeEsds } from './writeEsds.ts'
import { writeFree } from './writeFree.ts'
import { writeFrma } from './writeFrma.ts'
import { writeFtyp } from './writeFtyp.ts'
import { writeHdlr } from './writeHdlr.ts'
import { writeHev1 } from './writeHev1.ts'
import { writeHvc1 } from './writeHvc1.ts'
import { writeIden } from './writeIden.ts'
import { writeImda } from './writeImda.ts'
import { writeKind } from './writeKind.ts'
import { writeLabl } from './writeLabl.ts'
import { writeMdat } from './writeMdat.ts'
import { writeMdhd } from './writeMdhd.ts'
import { writeMehd } from './writeMehd.ts'
import { writeMeta } from './writeMeta.ts'
import { writeMfhd } from './writeMfhd.ts'
import { writeMfro } from './writeMfro.ts'
import { writeMp4a } from './writeMp4a.ts'
import { writeMvhd } from './writeMvhd.ts'
import { writePasp } from './writePasp.ts'
import { writePayl } from './writePayl.ts'
import { writePrft } from './writePrft.ts'
import { writePrsl } from './writePrsl.ts'
import { writePssh } from './writePssh.ts'
import { writeSaio } from './writeSaio.ts'
import { writeSaiz } from './writeSaiz.ts'
import { writeSchm } from './writeSchm.ts'
import { writeSdtp } from './writeSdtp.ts'
import { writeSenc } from './writeSenc.ts'
import { writeSidx } from './writeSidx.ts'
import { writeSkip } from './writeSkip.ts'
import { writeSmhd } from './writeSmhd.ts'
import { writeSsix } from './writeSsix.ts'
import { writeSsrt } from './writeSsrt.ts'
import { writeStco } from './writeStco.ts'
import { writeSthd } from './writeSthd.ts'
import { writeStsc } from './writeStsc.ts'
import { writeStsd } from './writeStsd.ts'
import { writeStss } from './writeStss.ts'
import { writeStsz } from './writeStsz.ts'
import { writeSttg } from './writeSttg.ts'
import { writeStts } from './writeStts.ts'
import { writeStyp } from './writeStyp.ts'
import { writeStz2 } from './writeStz2.ts'
import { writeSubs } from './writeSubs.ts'
import { writeTenc } from './writeTenc.ts'
import { writeTfdt } from './writeTfdt.ts'
import { writeTfhd } from './writeTfhd.ts'
import { writeTfra } from './writeTfra.ts'
import { writeTkhd } from './writeTkhd.ts'
import { writeTrex } from './writeTrex.ts'
import { writeTrun } from './writeTrun.ts'
import { writeUrl } from './writeUrl.ts'
import { writeUrn } from './writeUrn.ts'
import { writeVlab } from './writeVlab.ts'
import { writeVisualSampleEntry } from './writeVisualSampleEntry.ts'
import { writeVmhd } from './writeVmhd.ts'
import { writeVttC } from './writeVttC.ts'
import { writeVtte } from './writeVtte.ts'

/**
 * Create a default writer configuration with every writer except the container writers, such as `writeMoov`.
 * `writeIsoBoxes` writes a container box that has no writer.
 *
 * @returns An `IsoBoxWriteConfig` with all available writers pre-configured, except the container writers
 *
 * @example
 * {@includeCode ../../test/writers/createDefaultWriterConfig.test.ts#example}
 *
 * @public
 */
export function createDefaultWriterConfig(): Required<IsoBoxWriteConfig> {
	return {
		writers: {
			'ac-3': writeAudioSampleEntry,
			'ac-4': writeAudioSampleEntry,
			ardi: writeArdi,
			av01: writeVisualSampleEntry,
			avc1: writeAvc1,
			avc2: writeAvc2,
			avc3: writeAvc3,
			avc4: writeAvc4,
			avcC: writeAvcC,
			co64: writeCo64,
			ctts: writeCtts,
			dav1: writeVisualSampleEntry,
			dref: writeDref,
			dva1: writeVisualSampleEntry,
			dvav: writeVisualSampleEntry,
			dvh1: writeVisualSampleEntry,
			dvhe: writeVisualSampleEntry,
			'ec-3': writeAudioSampleEntry,
			elng: writeElng,
			elst: writeElst,
			emsg: writeEmsg,
			enca: writeEnca,
			encv: writeEncv,
			esds: writeEsds,
			fLaC: writeAudioSampleEntry,
			free: writeFree,
			frma: writeFrma,
			ftyp: writeFtyp,
			hdlr: writeHdlr,
			hev1: writeHev1,
			hvc1: writeHvc1,
			iden: writeIden,
			imda: writeImda,
			kind: writeKind,
			labl: writeLabl,
			mdat: writeMdat,
			mdhd: writeMdhd,
			mehd: writeMehd,
			meta: writeMeta,
			mfhd: writeMfhd,
			mfro: writeMfro,
			mp4a: writeMp4a,
			mvhd: writeMvhd,
			Opus: writeAudioSampleEntry,
			pasp: writePasp,
			payl: writePayl,
			prft: writePrft,
			prsl: writePrsl,
			pssh: writePssh,
			saio: writeSaio,
			saiz: writeSaiz,
			schm: writeSchm,
			sdtp: writeSdtp,
			senc: writeSenc,
			sidx: writeSidx,
			skip: writeSkip,
			smhd: writeSmhd,
			ssix: writeSsix,
			ssrt: writeSsrt,
			stco: writeStco,
			sthd: writeSthd,
			stsc: writeStsc,
			stsd: writeStsd,
			stss: writeStss,
			stsz: writeStsz,
			sttg: writeSttg,
			stts: writeStts,
			styp: writeStyp,
			stz2: writeStz2,
			subs: writeSubs,
			tenc: writeTenc,
			tfdt: writeTfdt,
			tfhd: writeTfhd,
			tfra: writeTfra,
			tkhd: writeTkhd,
			trex: writeTrex,
			trun: writeTrun,
			'url ': writeUrl,
			'urn ': writeUrn,
			vlab: writeVlab,
			vmhd: writeVmhd,
			vp09: writeVisualSampleEntry,
			vttC: writeVttC,
			vtte: writeVtte,
		},
	}
}
