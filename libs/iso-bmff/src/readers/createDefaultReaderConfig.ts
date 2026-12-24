import type { IsoBoxReadConfig } from '../IsoBoxReadConfig.ts'
import type { IsoInt64 } from '../IsoInt64.ts'
import type { IsoInt64Reader } from '../IsoInt64Reader.ts'
import { readArdi } from './readArdi.ts'
import { readAudioSampleEntry } from './readAudioSampleEntry.ts'
import { readAvc1 } from './readAvc1.ts'
import { readAvc2 } from './readAvc2.ts'
import { readAvc3 } from './readAvc3.ts'
import { readAvc4 } from './readAvc4.ts'
import { readAvcC } from './readAvcC.ts'
import { readCo64 } from './readCo64.ts'
import { readCtts } from './readCtts.ts'
import { readDref } from './readDref.ts'
import { readElng } from './readElng.ts'
import { readElst } from './readElst.ts'
import { readEmsg } from './readEmsg.ts'
import { readEnca } from './readEnca.ts'
import { readEncv } from './readEncv.ts'
import { readEsds } from './readEsds.ts'
import { readFree } from './readFree.ts'
import { readFrma } from './readFrma.ts'
import { readFtyp } from './readFtyp.ts'
import { readHdlr } from './readHdlr.ts'
import { readHev1 } from './readHev1.ts'
import { readHvc1 } from './readHvc1.ts'
import { readIden } from './readIden.ts'
import { readImda } from './readImda.ts'
import { readKind } from './readKind.ts'
import { readLabl } from './readLabl.ts'
import { readMdat } from './readMdat.ts'
import { readMdhd } from './readMdhd.ts'
import { readMehd } from './readMehd.ts'
import { readMeta } from './readMeta.ts'
import { readMfhd } from './readMfhd.ts'
import { readMfro } from './readMfro.ts'
import { readMp4a } from './readMp4a.ts'
import { readMvhd } from './readMvhd.ts'
import { readPasp } from './readPasp.ts'
import { readPayl } from './readPayl.ts'
import { readPrft } from './readPrft.ts'
import { readPrsl } from './readPrsl.ts'
import { readPssh } from './readPssh.ts'
import { readSaio } from './readSaio.ts'
import { readSaiz } from './readSaiz.ts'
import { readSchm } from './readSchm.ts'
import { readSdtp } from './readSdtp.ts'
import { readSenc } from './readSenc.ts'
import { readSidx } from './readSidx.ts'
import { readSkip } from './readSkip.ts'
import { readSmhd } from './readSmhd.ts'
import { readSsix } from './readSsix.ts'
import { readSsrt } from './readSsrt.ts'
import { readStco } from './readStco.ts'
import { readSthd } from './readSthd.ts'
import { readStsc } from './readStsc.ts'
import { readStsd } from './readStsd.ts'
import { readStss } from './readStss.ts'
import { readStsz } from './readStsz.ts'
import { readSttg } from './readSttg.ts'
import { readStts } from './readStts.ts'
import { readStyp } from './readStyp.ts'
import { readStz2 } from './readStz2.ts'
import { readSubs } from './readSubs.ts'
import { readTenc } from './readTenc.ts'
import { readTfdt } from './readTfdt.ts'
import { readTfhd } from './readTfhd.ts'
import { readTfra } from './readTfra.ts'
import { readTkhd } from './readTkhd.ts'
import { readTrex } from './readTrex.ts'
import { readTrun } from './readTrun.ts'
import { readUrl } from './readUrl.ts'
import { readUrn } from './readUrn.ts'
import { readVlab } from './readVlab.ts'
import { readVisualSampleEntry } from './readVisualSampleEntry.ts'
import { readVmhd } from './readVmhd.ts'
import { readVttC } from './readVttC.ts'
import { readVtte } from './readVtte.ts'

/**
 * Create a default reader configuration with every reader except the container readers, such as `readMoov`.
 * `readIsoBoxes` reads a container box that has no reader.
 *
 * The `int64` option selects the type of every 64-bit integer field.
 * The readers of the configuration have the types of that option.
 * Pass the option here and do not add it to the configuration afterward.
 *
 * @param options - The options for the configuration.
 * @returns An `IsoBoxReadConfig` with all available readers pre-configured, except the container readers
 *
 * @example
 * {@includeCode ../../test/readers/createDefaultReaderConfig.test.ts#example}
 *
 * @public
 */
export function createDefaultReaderConfig<V extends IsoInt64 = number>(options?: {
	/**
	 * The function that reads every 64-bit integer field of the built-in readers.
	 */
	int64?: IsoInt64Reader<V>
}): IsoBoxReadConfig<V>
export function createDefaultReaderConfig(options?: { int64?: IsoInt64Reader }): IsoBoxReadConfig {
	return {
		...options,
		readers: {
			'ac-3': readAudioSampleEntry,
			'ac-4': readAudioSampleEntry,
			ardi: readArdi,
			av01: readVisualSampleEntry,
			avc1: readAvc1,
			avc2: readAvc2,
			avc3: readAvc3,
			avc4: readAvc4,
			avcC: readAvcC,
			co64: readCo64,
			ctts: readCtts,
			dav1: readVisualSampleEntry,
			dref: readDref,
			dva1: readVisualSampleEntry,
			dvav: readVisualSampleEntry,
			dvh1: readVisualSampleEntry,
			dvhe: readVisualSampleEntry,
			'ec-3': readAudioSampleEntry,
			elng: readElng,
			elst: readElst,
			emsg: readEmsg,
			enca: readEnca,
			encv: readEncv,
			esds: readEsds,
			fLaC: readAudioSampleEntry,
			free: readFree,
			frma: readFrma,
			ftyp: readFtyp,
			hdlr: readHdlr,
			hev1: readHev1,
			hvc1: readHvc1,
			iden: readIden,
			imda: readImda,
			kind: readKind,
			labl: readLabl,
			mdat: readMdat,
			mdhd: readMdhd,
			mehd: readMehd,
			meta: readMeta,
			mfhd: readMfhd,
			mfro: readMfro,
			mp4a: readMp4a,
			mvhd: readMvhd,
			Opus: readAudioSampleEntry,
			pasp: readPasp,
			payl: readPayl,
			prft: readPrft,
			prsl: readPrsl,
			pssh: readPssh,
			saio: readSaio,
			saiz: readSaiz,
			schm: readSchm,
			sdtp: readSdtp,
			senc: readSenc,
			sidx: readSidx,
			skip: readSkip,
			smhd: readSmhd,
			ssix: readSsix,
			ssrt: readSsrt,
			stco: readStco,
			sthd: readSthd,
			stsc: readStsc,
			stsd: readStsd,
			stss: readStss,
			stsz: readStsz,
			sttg: readSttg,
			stts: readStts,
			styp: readStyp,
			stz2: readStz2,
			subs: readSubs,
			tenc: readTenc,
			tfdt: readTfdt,
			tfhd: readTfhd,
			tfra: readTfra,
			tkhd: readTkhd,
			trex: readTrex,
			trun: readTrun,
			'url ': readUrl,
			'urn ': readUrn,
			vlab: readVlab,
			vmhd: readVmhd,
			vp09: readVisualSampleEntry,
			vttC: readVttC,
			vtte: readVtte,
		},
	}
}
