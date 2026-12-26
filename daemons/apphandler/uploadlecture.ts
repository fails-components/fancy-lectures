import { FailsConfig } from '@fails-components/config'
import { Binary, MongoClient } from 'mongodb'
import { validate as isUUID } from 'uuid'
import { access, constants, readFile } from 'node:fs/promises'
import JSZip from 'jszip'
import path from 'node:path'
import { FailsAssets } from '@fails-components/assets'
import type {
  Lecture,
  LectureBoard,
  MongoFile
} from '@fails-components/commonhandler'

try {
  process.loadEnvFile()
} catch {
  /* optional .env */
}

type RawPictureInfo = Omit<MongoFile, 'sha' | 'tsha'> & {
  sha: string
  tsha?: string
}

interface RawBackgroundPdfInfo {
  name?: string
  sha?: string
  none?: boolean
}

type RawLectureInfo = Pick<
  Lecture,
  'title' | 'coursetitle' | 'ownersdisplaynames' | 'backgroundpdfuse'
> & {
  date?: string
  backgroundpdf?: RawBackgroundPdfInfo
  usedpictures?: RawPictureInfo[]
}

interface RawBoardJson {
  name: string
  data: string
}

interface UploadAsset {
  name: string
  mimetype: string
  sha: Buffer<ArrayBuffer>
}

let mongoclient: MongoClient | undefined

const globalfunc = async (): Promise<void> => {
  const cfg = new FailsConfig()
  const statSecret = cfg.statSecret
  if (typeof statSecret === 'undefined')
    throw new Error('Static secret not set')

  const assets = new FailsAssets({
    datadir: cfg.dataDir,
    dataurl: cfg.getURL('data'),
    savefile: cfg.statSaveType,
    webservertype: cfg.WSType,
    privateKey: statSecret,
    swift: cfg.swift,
    s3: cfg.S3
  })
  console.log('mongo connect string', cfg.mongoURL)

  mongoclient = await MongoClient.connect(cfg.mongoURL)
  const mongodb = mongoclient.db(cfg.mongoDB)

  let uuid: string
  const boardsavetime = Date.now()

  if (process.argv.length > 3) {
    // do the action
    if (!isUUID(process.argv[2]))
      throw new Error('Second argument is not a guid')
    uuid = process.argv[2]

    await access(process.argv[3], constants.R_OK)
  } else throw new Error('wrong number of arguments passed')

  const zip = await JSZip.loadAsync(await readFile(process.argv[3]))
  const infoFile = zip.file('info.json')
  if (!infoFile) throw new Error('info.json missing in zip')

  const rawInfo = JSON.parse(await infoFile.async('text')) as RawLectureInfo
  console.log('original info', rawInfo)

  // now we have to extract the boards
  const boards: string[] = []
  const boardload: Promise<string>[] = []
  zip.forEach((rpath, file) => {
    const mypath = path.parse(rpath)
    if (mypath.ext !== '.json') return
    if (mypath.name === 'info') return
    // it is a board!
    const boardname = mypath.name
    boards.push(boardname)
    // now load board
    boardload.push(file.async('text'))
  })

  const lectureUpdate: Partial<Lecture> = {
    ...(rawInfo.title !== undefined && { title: rawInfo.title }),
    ...(rawInfo.coursetitle !== undefined && {
      coursetitle: rawInfo.coursetitle
    }),
    ...(rawInfo.ownersdisplaynames !== undefined && {
      ownersdisplaynames: rawInfo.ownersdisplaynames
    }),
    ...(rawInfo.date !== undefined && { date: new Date(rawInfo.date) }),
    ...(rawInfo.backgroundpdfuse !== undefined && {
      backgroundpdfuse: rawInfo.backgroundpdfuse
    }),
    ...(rawInfo.usedpictures && {
      usedpictures: rawInfo.usedpictures.map((el) => ({
        name: el.name,
        mimetype: el.mimetype,
        sha: new Binary(Buffer.from(el.sha, 'hex')),
        tsha: new Binary(Buffer.from(el.tsha || el.sha, 'hex'))
      }))
    }),
    ...(rawInfo.backgroundpdf &&
      rawInfo.backgroundpdf.sha &&
      !rawInfo.backgroundpdf.none && {
        backgroundpdf: {
          name: rawInfo.backgroundpdf.name ?? 'background.pdf',
          sha: new Binary(Buffer.from(rawInfo.backgroundpdf.sha, 'hex'))
        }
      }),
    boards,
    boardsavetime
  }

  console.log('info', lectureUpdate)
  const loadedboards: LectureBoard[] = (await Promise.all(boardload))
    .map((el) => JSON.parse(el) as RawBoardJson)
    .map((el) => ({
      board: el.name,
      uuid,
      boarddata: new Binary(Buffer.from(el.data, 'base64')),
      savetime: boardsavetime
    }))
  console.log('Loaded boards', loadedboards)

  const upassets: UploadAsset[] = []
  if (rawInfo.usedpictures) {
    upassets.push(
      ...rawInfo.usedpictures.map((el) => ({
        name: el.name,
        mimetype: el.mimetype,
        sha: Buffer.from(el.sha, 'hex')
      }))
    )
  }
  if (
    rawInfo.backgroundpdf &&
    rawInfo.backgroundpdf.sha &&
    !rawInfo.backgroundpdf.none
  ) {
    upassets.push({
      name: rawInfo.backgroundpdf.name ?? 'background.pdf',
      mimetype: 'application/pdf',
      sha: Buffer.from(rawInfo.backgroundpdf.sha, 'hex')
    })
  }

  await Promise.all(
    upassets.map(async (el) => {
      const file = zip.file('assets/' + el.sha.toString('hex'))
      if (file) {
        const filecontents = await file.async('nodebuffer')
        console.log('Uploading asset', el.name, el.mimetype)
        await assets.saveFile(
          filecontents,
          el.sha,
          el.mimetype,
          filecontents.length
        )
      } else {
        console.log(
          'missing assets',
          'assets/' + el.sha.toString('hex'),
          el.name
        )
      }
    })
  )

  // upload to db
  console.log('Start uploading boards')
  const lbcol = mongodb.collection<LectureBoard>('lectureboards')
  await Promise.all(
    loadedboards.map(
      async (el) =>
        await lbcol.updateOne(
          { uuid, board: el.board },
          { $set: el },
          { upsert: true }
        )
    )
  )
  console.log('Update lecture record')
  await mongodb
    .collection<Lecture>('lectures')
    .updateOne({ uuid }, { $set: lectureUpdate })
  await mongoclient.close()
}

globalfunc().catch((error: unknown) => {
  console.log('usage GUID lecture zipfile')
  console.log('global error', error)
  if (mongoclient)
    mongoclient
      .close()
      .catch((closeError: unknown) =>
        console.log('Problem closing mongo:', closeError)
      )
})
