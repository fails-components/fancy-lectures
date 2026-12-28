import { FailsAssets } from '@fails-components/assets'
import type {
  AssetListEntry,
  AssetSaveFileType,
  AssetsOptions
} from '@fails-components/assets'

try {
  process.loadEnvFile()
} catch {
  /* optional .env */
}

type StoragePrefix = 'FILE' | 'CLOUD'

type MigrationAction =
  '2cloud' | '2files' | 'syncmissing' | 'syncCloudToFiles' | 'syncFilesToCloud'

const parseSaveFileType = (
  envVarName: string,
  value: string | undefined
): AssetSaveFileType => {
  if (!value) return 'fs'
  if (value === 'fs' || value === 'openstackswift' || value === 's3') {
    return value
  }
  throw new Error(
    `Invalid ${envVarName} "${value}". Expected one of: fs, openstackswift, s3`
  )
}

const requireEnv = (name: string): string => {
  const value = process.env[name]
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`)
  }
  return value
}

const buildAssetsOptions = (prefix: StoragePrefix): AssetsOptions => {
  const savefile = parseSaveFileType(
    `${prefix}_TYPE`,
    process.env[`${prefix}_TYPE`]
  )
  const options: AssetsOptions = {
    datadir: process.env[`${prefix}DIR`],
    savefile
  }

  if (savefile === 'openstackswift') {
    options.swift = {
      account: requireEnv(`${prefix}_SWIFT_ACCOUNT`),
      container: requireEnv(`${prefix}_SWIFT_CONTAINER`),
      key: requireEnv(`${prefix}_SWIFT_KEY`),
      baseurl: requireEnv(`${prefix}_SWIFT_BASEURL`),
      authbaseurl: requireEnv(`${prefix}_SWIFT_AUTH_BASEURL`),
      username: requireEnv(`${prefix}_SWIFT_USERNAME`),
      password: requireEnv(`${prefix}_SWIFT_PASSWORD`),
      domain: requireEnv(`${prefix}_SWIFT_DOMAIN`),
      project: requireEnv(`${prefix}_SWIFT_PROJECT`)
    }
  } else if (savefile === 's3') {
    options.s3 = {
      AK: requireEnv(`${prefix}_S3_AK`),
      SK: requireEnv(`${prefix}_S3_SK`),
      region: requireEnv(`${prefix}_S3_REGION`),
      bucket: requireEnv(`${prefix}_S3_BUCKET`),
      host: requireEnv(`${prefix}_S3_HOST`)
    }
  }

  return options
}

const parseMigrationAction = (
  arg: string | undefined
): MigrationAction | undefined => {
  if (arg === undefined) return undefined
  switch (arg) {
    case '2cloud':
    case '2files':
    case 'syncmissing':
    case 'syncCloudToFiles':
    case 'syncFilesToCloud':
      return arg
    default:
      throw new Error(
        `Unknown migration action "${arg}". Expected one of: 2cloud, 2files, syncmissing, syncCloudToFiles, syncFilesToCloud`
      )
  }
}

const transferAsset = async (
  source: FailsAssets,
  target: FailsAssets,
  entry: AssetListEntry,
  actionLabel: string
): Promise<void> => {
  console.log(actionLabel, entry.id)
  let mime = entry.mime
  const mimecall: string | ((detectedMime: string) => void) = mime
    ? mime
    : (detectedMime: string) => {
        mime = detectedMime
      }
  const stream = await source.readFileStream(entry.id, mimecall)
  if (!mime) {
    throw new Error(`Missing mime type for asset ${entry.id}`)
  }
  await target.saveFile(stream, entry.id, mime, entry.size)
}

const fileassets = new FailsAssets(buildAssetsOptions('FILE'))
const cloudassets = new FailsAssets(buildAssetsOptions('CLOUD'))

const globalfunc = async (): Promise<void> => {
  const [cassets, fassets] = await Promise.all([
    cloudassets.getAssetList(),
    fileassets.getAssetList()
  ])

  const cset = new Set<string>()
  const fset = new Set<string>()
  cassets.forEach((el) => cset.add(el.id))
  fassets.forEach((el) => fset.add(el.id))

  // console.log('cloud assets', cassets)
  // console.log('file assets', fassets)

  // now we filter the unique records out
  const cunique = cassets.filter((el) => !fset.has(el.id))
  const funique = fassets.filter((el) => !cset.has(el.id))

  console.log(
    'Cloud has ',
    cassets.length,
    ' elements with ',
    cassets.reduce(
      (accumulator, currentValue) => accumulator + currentValue.size,
      0
    ),
    'bytes, ',
    cunique.length,
    ' elements are unique'
  )
  console.log(
    'Files has ',
    fassets.length,
    ' elements with ',
    fassets.reduce(
      (accumulator, currentValue) => accumulator + currentValue.size,
      0
    ),
    'bytes, ',
    funique.length,
    ' elements are unique'
  )
  let uploadFiles = false
  let delUniqFiles = false
  let downloadFiles = false
  let delUniqCloud = false
  const action = parseMigrationAction(process.argv[2])
  switch (action) {
    case '2cloud':
      uploadFiles = true
      break
    case '2files':
      downloadFiles = true
      break
    case 'syncmissing':
      uploadFiles = true
      downloadFiles = true
      break
    case 'syncCloudToFiles':
      downloadFiles = true
      delUniqFiles = true
      break
    case 'syncFilesToCloud':
      uploadFiles = true
      delUniqCloud = true
      break
    case undefined:
      break
  }
  if (uploadFiles) {
    console.log('Start uploading files to Cloud')
    for (let i = 0; i < funique.length; i += 1) {
      const portion = funique.slice(i, i + 1)
      try {
        await Promise.all(
          portion.map(async (el) => {
            await transferAsset(fileassets, cloudassets, el, 'upload file')
          })
        )
      } catch (error) {
        console.log('uploading file failed', error)
        throw error
      }
    }
  }
  if (downloadFiles) {
    console.log('Start downloading files to files')
    for (let i = 0; i < cunique.length; i += 1) {
      const portion = cunique.slice(i, i + 1)
      try {
        await Promise.all(
          portion.map(async (el) => {
            await transferAsset(cloudassets, fileassets, el, 'download file')
          })
        )
      } catch (error) {
        console.log('downloading file failed', error)
        throw error
      }
    }
  }
  if (delUniqFiles) {
    console.log('Start delete files')
    for (let i = 0; i < funique.length; i += 10) {
      const portion = funique.slice(i, i + 10)

      await Promise.all(
        portion.map(async (el) => {
          console.log('delete file', el.id)
          await fileassets.shadelete(
            el.id,
            el.mime ? fileassets.mimeToExtensionwoDot(el.mime) : ''
          )
        })
      )
    }
  }
  if (delUniqCloud) {
    console.log('Start delete cloud elements')
    for (let i = 0; i < cunique.length; i += 10) {
      const portion = cunique.slice(i, i + 10)

      await Promise.all(
        portion.map(async (el) => {
          console.log('delete cloud object', el.id)
          await cloudassets.shadelete(
            el.id,
            el.mime ? cloudassets.mimeToExtensionwoDot(el.mime) : ''
          )
        })
      )
    }
  }
}

globalfunc().catch((error: unknown) => {
  console.error('global error', error)
  process.exitCode = 1
})
