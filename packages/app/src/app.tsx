/*
    Fails Components (Fancy Automated Internet Lecture System - Components)
    Copyright (C)  2015-2017 (original FAILS), 
                   2021- (FAILS Components)  Marten Richter <marten.richter@freenet.de>

    This program is free software: you can redistribute it and/or modify
    it under the terms of the GNU Affero General Public License as
    published by the Free Software Foundation, either version 3 of the
    License, or (at your option) any later version.

    This program is distributed in the hope that it will be useful,
    but WITHOUT ANY WARRANTY; without even the implied warranty of
    MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
    GNU Affero General Public License for more details.

    You should have received a copy of the GNU Affero General Public License
    along with this program.  If not, see <https://www.gnu.org/licenses/>.
*/

import React, { Component, Fragment } from 'react'
/* eslint-disable import/extensions */
import { Button } from 'primereact/button'
import { ProgressSpinner } from 'primereact/progressspinner'
import { Card } from 'primereact/card'
import { Tree } from 'primereact/tree'
import type TreeNode from 'primereact/treenode'
import { InputText } from 'primereact/inputtext'
import { ScrollPanel } from 'primereact/scrollpanel'
import { Dropdown } from 'primereact/dropdown'
import { Calendar } from 'primereact/calendar'
import type { CalendarProps } from 'primereact/calendar'
import { Dialog } from 'primereact/dialog'
import { Toast } from 'primereact/toast'
import { FileUpload } from 'primereact/fileupload'
import { locale, addLocale } from 'primereact/api'
import { ToggleButton } from 'primereact/togglebutton'
import { confirmDialog } from 'primereact/confirmdialog'
import { OverlayPanel } from 'primereact/overlaypanel'
import { MultiSelect } from 'primereact/multiselect'
import { DataTable } from 'primereact/datatable'
import { Column } from 'primereact/column'
import { Chips } from 'primereact/chips'
import type TooltipOptions from 'primereact/tooltip/tooltipoptions'
/* eslint-enable import/extensions */
import { PictureSelect } from './pictureselect.tsx'
import type { PictureSelectItem } from './pictureselect.tsx'
// eslint-disable-next-line camelcase
import jwt_decode from 'jwt-decode'
import axios from 'axios'
import type { AxiosRequestConfig } from 'axios'
import moment from 'moment'
import Pica from 'pica'
import ImageBlobReduce from 'image-blob-reduce'
import { PDFGenerator } from './pdfgenerator.ts'
import type {
  PDFBackgroundInfo,
  PDFBoardData,
  PDFGeneratorOptions,
  PDFLectureInfo
} from './pdfgenerator.ts'
import type {
  ApiErrorResponse,
  AppTokenPayload,
  AppVersion,
  CloudStatusResponse,
  CourseDetailsPatch,
  LectureCopyRequest,
  LectureDetailsPatch,
  LectureDetailsResponse,
  LecturePictureInfo,
  LectureSummary,
  MessageResponse,
  NotebookDownloadMode,
  NotebookPatch,
  PollPatch,
  PollRemovePatch,
  TokenResponse
} from '@fails-components/data/app-api-types'
import fileDownload from 'js-file-download'
import { UAParser } from 'ua-parser-js'
import { FailsConfig } from '@fails-components/config'
import failsLogo from './logo/logo2.svg'
import failsLogoLong from './logo/logo1.svg'
import failsLogoExp from './logo/logo2exp.svg'
import failsLogoLongExp from './logo/logo1exp.svg'
import powerByJupyterLogo from './jupyterlogo/poweredbyjupyter-rec-lightbg.svg'
import Dexie from 'dexie'
import type { Table } from 'dexie'
import JSZip from 'jszip'
import QrScanner from 'qr-scanner'
import { JupyterEdit } from '@fails-components/jupyter-react-edit'
import katex from 'katex'
import 'katex/dist/katex.min.css'
import workerUrl from 'qr-scanner/qr-scanner-worker.min.js?url'

QrScanner.WORKER_PATH = workerUrl

window.parent.postMessage(
  JSON.stringify({ subject: 'lti.frameResize', height: '90vh' }),
  '*'
) // tell the lms that the frame should be big, if the lms support this kind of message

const pica = Pica({ features: ['js', 'wasm', 'cib'] })
const reduce = new ImageBlobReduce({ pica })

const cfg = new FailsConfig({ react: true })

axios.defaults.baseURL = cfg.getURL('app')

console.log('axios base', axios.defaults.baseURL, cfg.getURL('app'))

addLocale('de', {
  firstDayOfWeek: 1,
  dayNames: [
    'Sonntag',
    'Montag',
    'Dienstag',
    'Mittwoch',
    'Donnerstag',
    'Freitag',
    'Samstag'
  ],
  dayNamesShort: ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'],
  dayNamesMin: ['S', 'M', 'D', 'M', 'D', 'F', 'S'],
  monthNames: [
    'Januar',
    'Februar',
    'März',
    'April',
    'Mai',
    'Juni',
    'Juli',
    'August',
    'September',
    'Oktober',
    'November',
    'Dezember'
  ],
  monthNamesShort: [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'Mai',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dez'
  ],
  today: 'Heute',
  clear: 'Leer',
  dateFormat: 'dd.mm.yy'
})
locale('de')

const jupyterProxyDomains: string[] =
  import.meta.env.REACT_APP_JUPYTER_PROXY_DOMAINS.split(' ').map(
    (el) => 'https://' + el
  )

type QRScanCallback = (result: string) => void

interface QRScanProps {
  onScan: QRScanCallback
}

interface QRScanState {
  qron: boolean
  nocamera?: boolean
}

interface StoredLecture {
  uuid: string
  title?: string
  coursetitle?: string
  instructors?: string[]
  boards?: string[]
}

interface StoredLectureBoard {
  uuidboard: string
  uuid: string
  board: string | number
  boarddata: ArrayBuffer
}

type FailsDatabase = Dexie & {
  lectures: Table<StoredLecture, string>
  lectureboards: Table<StoredLectureBoard, string>
}

interface AppSupportInfo {
  text?: string
  url?: string
}

interface AppConfigJson {
  maintenance?: { message?: string }
  support?: AppSupportInfo
}

interface ProxyConfigJson {
  allowedSites?: string[]
}

interface PrivacyConfigJson {
  dataProcessingAgreementURL?: string
  dataProcessingAgreementLabel?: string
  imprintURL?: string
  imprintLabel?: string
}

interface PDFDataResponse extends ApiErrorResponse {
  info: PDFLectureInfo & {
    backgroundpdf?: PDFBackgroundInfo & { none?: boolean }
    usedpictures: LecturePictureInfo[]
  }
  boards: PDFBoardData[]
}

type JupyterDocument = NonNullable<
  React.ComponentProps<typeof JupyterEdit>['document']
>

interface JupyterAppletEntry {
  appname?: string
  appid?: string
  [key: string]: unknown
}

interface JupyterFailsAppMetadata {
  applets?: JupyterAppletEntry[]
  [key: string]: unknown
}

interface AppJupyterState {
  dirty?: boolean
  failsApp?: JupyterFailsAppMetadata
  kernelspec?: Record<string, unknown>
}

interface SelectedJupyterApp {
  appname: string
  appid?: string
}

interface PDFGenerateState {
  message: string
  filetype: 'PDF' | 'RAW'
  pdf?: Uint8Array
  zip?: Uint8Array
}

interface PollTreeNode extends TreeNode {
  id: string
  type: 'question' | 'answer' | 'add'
  name?: string
  note?: string
  parentid?: string
  multi?: boolean
  children?: PollTreeNode[]
}

interface JupyterTreeNode extends TreeNode {
  id: string
  type: 'notebook' | 'app' | 'upload'
  name?: string
  filename?: string
  url?: string
  date?: moment.Moment
  presentDownload?: NotebookDownloadMode
  note?: string
  ipynbid?: string
  presentToStudents?: boolean
  children?: JupyterTreeNode[]
}

interface LectureTreeNode extends TreeNode {
  type: 'folder' | 'lecture'
  children?: LectureTreeNode[]
}

interface PrimeReactFile extends File {
  objectURL?: string
}

interface PDFGenerateOptions {
  color: boolean
  lectureuuid?: string
}

interface JupyterLicensePackage {
  name?: string
  versionInfo?: string
  licenseId?: string
  extractedText?: string
}

interface JupyterLicenseBundle {
  packages?: JupyterLicensePackage[]
}

interface JupyterLicensesResponse {
  licenses: {
    bundles: Record<string, JupyterLicenseBundle>
  }
}

type AppProps = Record<string, never>

interface AppState {
  token?: string
  decodedtoken?: AppTokenPayload
  showrenew: number | false
  requestappversion?: AppVersion
  requestfeatures: string[]
  logindia?: boolean
  logincode: string
  lectdetail?: LectureDetailsResponse
  lectures?: LectureSummary[]
  selLecture: string | null
  editDisplaynames?: string[]
  pictIndex: number
  haslectnotes?: boolean
  incllectnotes: boolean
  pdfgenerate?: PDFGenerateState | null
  polledittext: Record<string, string>
  ispolledit: Record<string, boolean>
  polledittextnote: Record<string, string>
  ispolledittextnote: Record<string, boolean>
  jupyteredit: boolean
  jupytereditname: Record<string, string>
  isjupytereditname: Record<string, boolean>
  jupytereditnote: Record<string, string>
  isjupytereditnote: Record<string, boolean>
  ipynbuploadname?: string
  jupyterDocument?: JupyterDocument
  jupyterFilename?: string
  jupyterId?: string
  jupyterRerunStartup?: boolean
  jupyterState?: AppJupyterState
  selectedJupyterApp?: SelectedJupyterApp
  cloudstatus?: boolean
  curcloudstate?: CloudStatusResponse
  nocamera?: boolean
  hiddensupport: boolean
  support?: AppSupportInfo
  allowedSites?: string[]
  dataProcessingAgreementURL?: string
  dataProcessingAgreementLabel?: string
  imprintURL?: string
  imprintLabel?: string
}

class QRScan extends Component<QRScanProps, QRScanState> {
  private videoele: React.RefObject<HTMLVideoElement | null>
  private qrscan: QrScanner | null = null

  constructor(props: QRScanProps) {
    super(props)
    this.state = {
      qron: false
    }

    this.videoele = React.createRef<HTMLVideoElement>()

    this.turnQRon = this.turnQRon.bind(this)
  }

  private async turnQRon(): Promise<void> {
    if (this.videoele.current) {
      this.qrscan = new QrScanner(
        this.videoele.current,
        (result) => {
          console.log('qrcode scanned', result.data)
          this.props.onScan(result.data)
        },
        { returnDetailedScanResult: true }
      )
      if (await QrScanner.hasCamera()) {
        console.log('start qr scanning')
        await this.qrscan.start()
        this.setState({ qron: true })
      } else {
        console.log('no camera')
        this.qrscan.destroy()
        this.qrscan = null
        this.setState({ nocamera: true })
      }
    }
  }

  private turnQRoff(): void {
    if (this.qrscan) {
      this.qrscan.stop()
      this.qrscan.destroy()
      this.qrscan = null
    }
    this.setState({ qron: false })
  }

  componentWillUnmount(): void {
    this.turnQRoff()
  }

  render(): React.JSX.Element {
    return (
      <Fragment>
        {this.state.nocamera && <div>No camera available</div>}
        <video
          ref={this.videoele}
          style={{ display: this.state.qron ? 'block' : 'none', width: '60vw' }}
        ></video>
        {!this.state.qron && (
          <Button
            icon='pi pi-camera'
            label='Turn on QR reader'
            className='p-button-primary p-p-1'
            onClick={this.turnQRon}
          />
        )}
      </Fragment>
    )
  }
}

class DBManager {
  private static manager: DBManager | undefined = undefined
  private db: FailsDatabase

  constructor() {
    this.db = new Dexie('FailsDatabase') as FailsDatabase
    this.db.version(1).stores({
      lectures: 'uuid, title, coursetitle', // also includes boards
      lectureboards: 'uuidboard, uuid, board'
    })
  }

  public async getLecture(uuid: string): Promise<StoredLecture | undefined> {
    return await this.db.lectures.get(uuid)
  }

  public async getBoards(uuid: string): Promise<StoredLectureBoard[]> {
    return await this.db.lectureboards
      .where('uuid')
      .equals(uuid)
      .sortBy('board')
  }

  public static getDBManager(): DBManager {
    if (DBManager.manager) return DBManager.manager
    DBManager.manager = new DBManager()
    return DBManager.manager
  }
}

class App extends Component<AppProps, AppState> {
  private pictureupload: React.RefObject<FileUpload | null>
  private bgpdfupload: React.RefObject<FileUpload | null>
  private jupyteredit: React.RefObject<JupyterEdit | null>
  private messages: Toast | null = null
  private copyingop: OverlayPanel | null = null
  private tokentimerid?: number
  private tokentimeout?: moment.Moment
  private tokenrenewing = false

  constructor(props: AppProps) {
    super(props)
    let token: string | undefined
    let decodedtoken: AppTokenPayload | undefined
    let requestappversion: AppVersion | undefined
    let requestfeatures: string[] = []

    // get query string
    {
      const search = window.location.search.substring(1) // skip ?
      const pair = search.split('&').find((el) => el.split('=')[0] === 'token')
      if (pair) token = pair.split('=')[1]
      if (token) {
        decodedtoken = jwt_decode<AppTokenPayload>(token)
        axios.defaults.baseURL = cfg.getURL('app', decodedtoken.appversion)
        requestappversion = decodedtoken.appversion
        requestfeatures = decodedtoken.features ?? []
      }
      console.log('this.state.decoded', decodedtoken)
      console.log('pathname', window.location.pathname)
    }

    this.state = {
      pictIndex: 0,
      showrenew: false,
      selLecture: null,
      polledittext: {},
      ispolledit: {},
      polledittextnote: {},
      ispolledittextnote: {},
      jupytereditname: {},
      isjupytereditname: {},
      jupytereditnote: {},
      isjupytereditnote: {},
      logincode: '',
      incllectnotes: true,
      hiddensupport: false,
      jupyteredit: false,
      selectedJupyterApp: {
        appname: 'Edit notebook',
        appid: undefined
      },
      token,
      decodedtoken,
      requestappversion,
      requestfeatures
    }

    this.pictureupload = React.createRef<FileUpload>()
    this.bgpdfupload = React.createRef<FileUpload>()
    this.jupyteredit = React.createRef<JupyterEdit>()

    this.pollTemplate = this.pollTemplate.bind(this)
    this.lectureTemplate = this.lectureTemplate.bind(this)
    this.jupyterTemplate = this.jupyterTemplate.bind(this)

    this.renewToken = this.renewToken.bind(this)
    this.openNotebook = this.openNotebook.bind(this)
    this.openNotebookWarn = this.openNotebookWarn.bind(this)
    this.openStudentNotes = this.openStudentNotes.bind(this)

    this.uploadPicture = this.uploadPicture.bind(this)
    this.uploadBgpdf = this.uploadBgpdf.bind(this)

    this.patchLectureDetails = this.patchLectureDetails.bind(this)

    this.onChangeCalendar = this.onChangeCalendar.bind(this)
    this.changePoll = this.changePoll.bind(this)

    this.pdfGenerate = this.pdfGenerate.bind(this)
    this.downloadPDF = this.downloadPDF.bind(this)

    this.doCopy = this.doCopy.bind(this)
    this.doAuth = this.doAuth.bind(this)

    this.checkTokenRenew = this.checkTokenRenew.bind(this)
  }

  private axiosConfig(): AxiosRequestConfig {
    const config: AxiosRequestConfig = {}
    config.headers = { authorization: 'Bearer ' + this.state.token }
    return config
  }

  componentDidMount(): void {
    this.renewToken()
    this.getLectureDetails().catch((error) =>
      console.log('Problem get Lectdetails:', error)
    )

    if (
      this.state.decodedtoken &&
      this.state.decodedtoken.role.includes('instructor')
    ) {
      this.getLectures()
    }

    if (this.tokentimerid) {
      window.clearInterval(this.tokentimerid)
      delete this.tokentimerid
    }
    this.tokentimerid = window.setInterval(this.checkTokenRenew, 1000)

    // check for features
    if (document.featurePolicy) {
      console.log(
        'allowed website features',
        document.featurePolicy.allowedFeatures()
      )
      if (!document.featurePolicy.allowedFeatures().includes('camera')) {
        if (!this.state.nocamera) this.setState({ nocamera: true })
      }
      console.log(
        'allowed origins for feature camera',
        document.featurePolicy.getAllowlistForFeature('camera')
      )
    }
    if (!navigator.mediaDevices) {
      console.log('no camera supported')
      if (!this.state.nocamera) this.setState({ nocamera: true })
    }
    // check for maintenance messages
    axios<AppConfigJson>({ url: '/config/app.json', baseURL: '/' })
      .then((res) => {
        const config = res.data
        console.log('We got an app config', config)
        if (config?.maintenance?.message) {
          this.messages?.show({
            severity: 'info',
            sticky: true,
            summary: 'Administrative message',
            detail: config.maintenance.message
          })
        }
        if (config?.support) {
          const { text, url } = config.support
          if (text || url) {
            this.setState({ support: { text, url } })
          }
        }
      })
      .catch((error) => {
        console.log(
          'Get config/app.json problem/not found, this must not be an error',
          error
        )
      })
    axios<ProxyConfigJson>({ url: '/config/proxy.json', baseURL: '/' })
      .then((res) => {
        const config = res.data
        console.log('We got a proxy config', config)
        if (config?.allowedSites) {
          this.setState({ allowedSites: config.allowedSites })
        }
      })
      .catch((error) => {
        console.log(
          'Get config/proxy.json problem/not found, this must not be an error',
          error
        )
      })
    axios<PrivacyConfigJson>({ url: '/config/privacy.json', baseURL: '/' })
      .then((res) => {
        const config = res.data
        console.log('We got a privacy config', config)
        if (config?.dataProcessingAgreementURL || config?.imprintURL) {
          const {
            dataProcessingAgreementURL,
            dataProcessingAgreementLabel,
            imprintURL,
            imprintLabel
          } = config
          this.setState({
            dataProcessingAgreementURL,
            dataProcessingAgreementLabel,
            imprintURL,
            imprintLabel
          })
        }
      })
      .catch((error) => {
        console.log(
          'Get config/privacy.json problem/not found, this must not be an error',
          error
        )
      })
  }

  componentWillUnmount(): void {
    if (this.tokentimerid) {
      window.clearInterval(this.tokentimerid)
      delete this.tokentimerid
    }
  }

  private onChangeCalendar(
    e: Parameters<NonNullable<CalendarProps['onChange']>>[0]
  ): void {
    console.log('onChangeCal', e)
    if (e.value instanceof Date) {
      this.patchLectureDetails({ date: e.value })
    }
  }

  private errorMessage(error: unknown): void {
    console.log('Error', error)
    if (this.messages) {
      const name = error instanceof Error ? error.name : 'Error'
      const message = error instanceof Error ? error.message : String(error)
      this.messages.show({
        severity: 'error',
        summary: name,
        detail: message
      })
    }
  }

  private async downloadRawData({
    lectureuuid
  }: {
    lectureuuid?: string
  }): Promise<void> {
    this.setState({ pdfgenerate: { message: 'Load data...', filetype: 'RAW' } })
    const params: { lectureuuid?: string } = {}
    if (lectureuuid) params.lectureuuid = lectureuuid
    try {
      const response = await axios.get<PDFDataResponse>('/lecture/pdfdata', {
        ...this.axiosConfig(),
        params
      })
      if (response) {
        if (response.data.error) {
          this.messages?.show({
            severity: 'error',
            summary: 'get /app/lecture/pdfdata failed',
            detail: response.data.error
          })
        } else {
          console.log('data', response.data)
          const data = response.data
          const usedpictures = data.info?.usedpictures
          const bgpdfUrl = data.info?.backgroundpdf?.url
          const bgpdfSha = data.info?.backgroundpdf?.sha
          const hasBgpdf = Boolean(
            data.info.backgroundpdfuse &&
            data.info.backgroundpdf &&
            !data.info.backgroundpdf.none
          )
          // remove url
          const exportInfo = {
            ...data.info,
            ...(usedpictures && {
              usedpictures: usedpictures.map((el) => ({
                ...el,
                url: undefined,
                urlthumb: undefined
              }))
            }),
            ...(data.info?.backgroundpdf && {
              backgroundpdf: {
                ...data.info.backgroundpdf,
                url: undefined
              }
            })
          }

          const zip = new JSZip()
          zip.file('info.json', JSON.stringify(exportInfo, null, 2))
          if (data.boards)
            data.boards.forEach((el) => {
              zip.file(el.name + '.json', JSON.stringify(el, null, 2))
            })
          // now download all pictures
          if (usedpictures) {
            await Promise.all(
              usedpictures.map(async (el) => {
                const picResponse = await fetch(el.url)
                zip.file('assets/' + el.sha, picResponse.arrayBuffer())
              })
            )
          }
          if (hasBgpdf && bgpdfUrl && bgpdfSha) {
            const content = await fetch(bgpdfUrl)
            zip.file('assets/' + bgpdfSha, content.arrayBuffer())
          }
          this.setState({
            pdfgenerate: {
              message: 'Creating zip file... please wait...',
              filetype: 'RAW'
            }
          })
          const zipfile = await zip.generateAsync({ type: 'uint8array' })

          this.setState({
            pdfgenerate: {
              message: 'RAW zip file generated!',
              zip: zipfile,
              filetype: 'RAW'
            }
          })
        }
      }
    } catch (error) {
      this.errorMessage(error)
    }
  }

  private async pdfGenerate({
    color,
    lectureuuid
  }: PDFGenerateOptions): Promise<void> {
    this.setState({ pdfgenerate: { message: 'Load data...', filetype: 'PDF' } })
    const params: { lectureuuid?: string } = {}
    if (lectureuuid) params.lectureuuid = lectureuuid
    try {
      const response = await axios.get<PDFDataResponse>('/lecture/pdfdata', {
        ...this.axiosConfig(),
        params
      })
      if (response) {
        if (response.data.error) {
          this.messages?.show({
            severity: 'error',
            summary: 'get /app/lecture/pdfdata failed',
            detail: response.data.error
          })
        } else {
          const pdfargs: PDFGeneratorOptions = {
            ...response.data,
            color
          }
          if (this.state.haslectnotes && this.state.incllectnotes) {
            this.setState({
              pdfgenerate: {
                message: 'Fetch student notes...please wait...',
                filetype: 'PDF'
              }
            })
            const dbman = DBManager.getDBManager()
            const targetUuid =
              lectureuuid || this.state?.decodedtoken?.course?.lectureuuid
            const boards = targetUuid ? await dbman.getBoards(targetUuid) : []
            if (boards) {
              pdfargs.boardsnotes = boards.map((el) => ({
                name: el.board,
                data: el.boarddata
              }))
            }
          }
          this.setState({
            pdfgenerate: {
              message: 'Start generating PDF...please wait...',
              filetype: 'PDF'
            }
          })
          pdfargs.statusCB = (page) => {
            this.setState({
              pdfgenerate: {
                message: '\nGenerating page: ' + page,
                filetype: 'PDF'
              }
            })
          }

          const pdfgen = new PDFGenerator(pdfargs)
          await pdfgen.initPDF(response.data)
          const mypdf = await pdfgen.createPDF()
          this.setState({
            pdfgenerate: {
              message: 'PDF generated!',
              pdf: mypdf,
              filetype: 'PDF'
            }
          })
        }
      }
    } catch (error) {
      this.errorMessage(error)
    }
  }

  private downloadPDF(): void {
    if (!this.state.pdfgenerate) return

    if (this.state.pdfgenerate.pdf) {
      const theblob = new Blob(
        [this.state.pdfgenerate.pdf as Uint8Array<ArrayBuffer>],
        {
          type: 'application/pdf'
        }
      )
      fileDownload(theblob, 'lecture.pdf')
      this.setState({ pdfgenerate: null })
    } else if (this.state.pdfgenerate.zip) {
      const theblob = new Blob(
        [this.state.pdfgenerate.zip as Uint8Array<ArrayBuffer>],
        {
          type: 'application/zip'
        }
      )
      fileDownload(theblob, 'lecture.zip')
      this.setState({ pdfgenerate: null })
    }
  }

  private openNotebookWarn(): void {
    confirmDialog({
      message:
        'After starting no removal, change or adding of a background PDF is possible, proceed?',
      header: 'Confirm lecture start',
      icon: 'pi pi-exclamation-triangle',
      accept: this.openNotebook,
      reject: () => {} // do nothing
    })
  }

  private getAppURL(): string {
    let targeturl = cfg.getURL('appweb', this.state?.decodedtoken?.appversion)
    if (targeturl[0] === '/')
      targeturl =
        window.location.protocol +
        '//' +
        window.location.hostname +
        (window.location.port !== '' ? ':' + window.location.port : '') +
        targeturl
    const appurl = targeturl + '?token=' + this.state.token
    console.log('appurl', appurl)
    return appurl
  }

  private async openStudentNotes(): Promise<void> {
    console.log('open studentnotes')

    try {
      console.log(
        'debug target url config',
        cfg.getURL('web', this.state?.decodedtoken?.appversion)
      )
      let targeturl = cfg.getURL('web', this.state?.decodedtoken?.appversion)
      if (targeturl[0] === '/')
        targeturl =
          window.location.protocol +
          '//' +
          window.location.hostname +
          (window.location.port !== '' ? ':' + window.location.port : '') +
          targeturl
      console.log('debug target url', targeturl)

      const newwindow = window.open(
        targeturl /* +"?token="+response.data.token */,
        '_blank'
      )
      const response = await axios.get<TokenResponse>(
        '/lecture/studenttoken',
        this.axiosConfig()
      )
      if (response) {
        if (response.data.error) {
          this.messages?.show({
            severity: 'error',
            summary: 'get /app/lecture/studenttoken failed',
            detail: response.data.error
          })
          newwindow?.close()
        } else {
          this.messages?.show({
            severity: 'info',
            summary: 'Open student notes..',
            detail: 'in new tab!'
          })

          if (!newwindow) {
            this.messages?.show({
              severity: 'error',
              summary: 'opening new window failed!',
              detail: response.data.error
            })
            console.log('Opening window failed')
          } else {
            // newwindow.failspurpose = "lecture";
            // console.log("token to pass",response.data.token);
            // newwindow.failstoken = response.data.token;

            let postcount = 0
            const intervalId = window.setInterval(() => {
              newwindow.postMessage(
                { token: response.data.token, purpose: 'notes' },
                targeturl
              )
              if (postcount === 50) window.clearInterval(intervalId) // if it was not loaded after 10 seconds forget about it
              postcount++
            }, 200)
            const messageHandle = (event: MessageEvent): void => {
              if (event && event.data && event.data.failsTokenOk) {
                window.clearInterval(intervalId)
                window.removeEventListener('message', messageHandle)
              }
            }
            window.addEventListener('message', messageHandle)
          }
        }
      }
    } catch (error) {
      this.errorMessage(error)
    }
  }

  private async openNotebook(): Promise<void> {
    console.log('open notebook')

    try {
      console.log(
        'debug target url config',
        cfg.getURL('web', this.state?.decodedtoken?.appversion)
      )
      let targeturl = cfg.getURL('web', this.state?.decodedtoken?.appversion)
      if (targeturl[0] === '/')
        targeturl =
          window.location.protocol +
          '//' +
          window.location.hostname +
          (window.location.port !== '' ? ':' + window.location.port : '') +
          targeturl
      console.log('debug target url', targeturl)
      const newwindow = window.open(
        targeturl /* +"?token="+response.data.token */,
        '_blank'
      )

      const response = await axios.get<TokenResponse>(
        '/lecture/notepadtoken',
        this.axiosConfig()
      )
      if (response) {
        if (response.data.error) {
          this.messages?.show({
            severity: 'error',
            summary: 'get /app/lecture/notepadtoken failed',
            detail: response.data.error
          })
          newwindow?.close()
        } else {
          this.messages?.show({
            severity: 'info',
            summary: 'Open notebook..',
            detail: 'in new tab!'
          })
          /* console.log("Notebook data", response.data);
          console.log("processenv", process.env);
          console.log("URL", process.env.REACT_APP_NOTEPAD_BASE_URL); */

          if (!newwindow) {
            this.messages?.show({
              severity: 'error',
              summary: 'opening new window failed!',
              detail: response.data.error
            })
            console.log('Opening window failed')
          } else {
            // newwindow.failspurpose = "lecture";
            // console.log("token to pass",response.data.token);
            // newwindow.failstoken = response.data.token;
            let postcount = 0
            const intervalId = window.setInterval(() => {
              newwindow.postMessage(
                { token: response.data.token, purpose: 'lecture' },
                targeturl
              )
              if (postcount === 50) window.clearInterval(intervalId) // if it was not loaded after 10 seconds forget about it
              postcount++
            }, 200)
            const messageHandle = (event: MessageEvent): void => {
              if (event && event.data && event.data.failsTokenOk) {
                window.clearInterval(intervalId)
                window.removeEventListener('message', messageHandle)
              }
            }
            window.addEventListener('message', messageHandle)
          }
        }
      }
    } catch (error) {
      this.errorMessage(error)
    }
  }

  private async uploadPicture(input: {
    files?: PrimeReactFile[]
  }): Promise<void> {
    if (input.files && input.files.length > 0) {
      if (this.messages)
        this.messages.show({
          severity: 'info',
          summary: 'File upload started',
          detail: 'We started a fileupload and creating a thumbnail!'
        })
      // ok fine we have now to generate a thumbnail
      try {
        const picture = input.files[0]
        const supportedMime = ['image/jpeg', 'image/png']
        let blob: Blob
        if (supportedMime.includes(picture.type)) {
          blob = picture.objectURL
            ? await fetch(picture.objectURL).then((r) => r.blob())
            : picture
        } else {
          // use reduce as image converter
          blob = await reduce.toBlob(picture, { max: 1920 })
        }
        const thumbnail = await reduce.toBlob(picture, { max: 100 })

        const data = new FormData()
        data.append('filename', picture.name)
        data.append('SIZE_file', String(blob.size))
        data.append('file', blob)
        data.append('SIZE_filethumbnail', String(thumbnail.size))
        data.append('filethumbnail', thumbnail)

        const response = await axios.post<ApiErrorResponse>(
          '/lecture/picture',
          data,
          this.axiosConfig()
        )
        if (response) {
          if (response.data.error) {
            this.messages?.show({
              severity: 'error',
              summary: 'get /app/lecture/picture failed',
              detail: response.data.error
            })
          } else {
            this.messages?.show({
              severity: 'info',
              summary: 'File upload completed',
              detail: 'Picture and thumbnail upload successfully completed!'
            })
          }
        }

        /* console.log("uploadpicture picture", picture);
        console.log("uploadpicture thumbnail", thumbnail);

        console.log("picture col", { filename: picture.name, picture: blob, thumbnail: thumbnail }); */

        if (this.pictureupload.current) this.pictureupload.current.clear()
        this.getLectureDetails().catch((error) =>
          console.log('Problem get Lectdetails:', error)
        )
      } catch (error) {
        this.errorMessage(error)
      }
    }
  }

  private async uploadBgpdf(input: { files?: File[] }): Promise<void> {
    // ok fine we have now to generate a thumbnail
    try {
      let none = true
      const data = new FormData()
      if (input.files && input.files.length > 0) {
        if (this.messages)
          this.messages.show({
            severity: 'info',
            summary: 'File upload started',
            detail: 'We started a PDF upload!'
          })
        const pdf = input.files[0]
        const blob = new Blob([pdf], { type: 'application/pdf' }) // await fetch(pdf.objectURL).then(r => r.blob());
        data.append('filename', pdf.name)
        data.append('SIZE_file', String(blob.size))
        data.append('file', blob)
        none = false
      } else {
        data.append('none', 'true')
      }

      const response = await axios.post<ApiErrorResponse>(
        '/lecture/bgpdf',
        data,
        this.axiosConfig()
      )
      if (response) {
        if (response.data.error) {
          if (this.messages)
            this.messages.show({
              severity: 'error',
              summary: 'get /app/lecture/bgpdf failed',
              detail: response.data.error
            })
        } else {
          if (!none)
            this.messages?.show({
              severity: 'info',
              summary: 'File upload completed',
              detail: 'PDF upload successfully completed!'
            })
        }
      }

      if (this.bgpdfupload.current) this.bgpdfupload.current.clear()
      this.getLectureDetails().catch((error) =>
        console.log('Problem get Lectdetails:', error)
      )
    } catch (error) {
      this.errorMessage(error)
    }
  }

  private async uploadJupyter(
    file: JupyterDocument | undefined
  ): Promise<void> {
    if (file) {
      const filename = this.state.jupyterFilename?.trim()
      const id = this.state.jupyterId?.trim()
      const name = this.state.ipynbuploadname?.trim()
      if (!id || !filename || !name) {
        this.errorMessage(new Error('Missing notebook metadata'))
        return
      }
      if (this.messages)
        this.messages.show({
          severity: 'info',
          summary: 'File upload started',
          detail: 'We started a upload for your Jupyter notebook!'
        })
      // ok fine we have now to generate a thumbnail
      try {
        const fileData = JSON.stringify(file)
        const blob = new Blob([fileData], { type: 'application/x-ipynb+json' })

        const metadata = file.metadata as
          { failsApp?: { applets?: unknown } } | undefined
        const data = new FormData()
        data.append('filename', filename)
        data.append('id', id)
        data.append(
          'applets',
          JSON.stringify(metadata?.failsApp?.applets || {})
        )
        data.append('name', name)
        data.append('SIZE_file', String(blob.size))
        data.append('file', blob)

        const response = await axios.post<ApiErrorResponse>(
          '/lecture/ipynb',
          data,
          this.axiosConfig()
        )
        if (response) {
          if (response.data.error) {
            this.messages?.show({
              severity: 'error',
              summary: 'get /app/lecture/ipynb failed',
              detail: response.data.error
            })
          } else {
            this.messages?.show({
              severity: 'info',
              summary: 'File upload completed',
              detail: 'Jupyter notebook upload completed!'
            })
          }
        }

        this.getLectureDetails().catch((error) =>
          console.log('Problem get Lectdetails:', error)
        )
      } catch (error) {
        this.errorMessage(error)
      }
    }
  }

  private checkTokenRenew(): void {
    if (!this.tokentimeout) return
    const delay = this.tokentimeout.diff(moment()).valueOf()
    if (
      delay < 61 * 1000 ||
      (this.state.showrenew !== false &&
        Math.abs(delay - this.state.showrenew) > 60 * 1000)
    ) {
      if (this.state.decodedtoken && this.state.decodedtoken.maxrenew < 1) {
        this.tokentimeout = moment() // we can not renew so time out!
        this.setState({ showrenew: -1 })
      }
      if (this.state.jupyteredit && delay > 0 && !this.tokenrenewing) {
        // auto renew while in jupyter edit mode
        console.log('Auto renew token (jupyter active) with delay', delay)
        this.renewToken()
      } else {
        this.setState({ showrenew: delay })
      }
    }
  }

  private async renewToken(): Promise<void> {
    if (this.tokenrenewing) return
    this.tokenrenewing = true
    axios
      .get<TokenResponse>('/token', this.axiosConfig())
      .catch((error: unknown) => {
        if (axios.isAxiosError(error)) {
          console.log('Error', error.toJSON())
        } else {
          console.log('Error', error)
        }
        if (this.messages) {
          const name = error instanceof Error ? error.name : 'Error'
          const message = error instanceof Error ? error.message : String(error)
          this.messages.show({
            severity: 'error',
            summary: name,
            detail: message
          })
        }
        this.tokenrenewing = false
      })
      .then((response) => {
        if (response) {
          if (response.data.error) {
            if (this.messages)
              this.messages.show({
                severity: 'error',
                summary: 'get /app/token failed',
                detail: response.data.error
              })
            console.log(
              'Server error token renewal',
              response.data.error,
              response
            )
          } else {
            const decodedtoken = jwt_decode<AppTokenPayload>(
              response.data.token
            )
            console.log('token details', decodedtoken)
            // console.log(moment.unix(jwt_decode(response.data.token).exp).format() );
            this.tokentimeout = moment.unix(decodedtoken.exp)
            this.setState({
              token: response.data.token,
              decodedtoken,
              showrenew: false
            })
          }
        }
        this.tokenrenewing = false
      })
      .catch((error) => {
        console.log('Problem in renewToken:', error)
      })
  }

  private async doCopy(para: LectureCopyRequest): Promise<void> {
    // console.log("post",para);
    try {
      const response = await axios.post<MessageResponse>(
        '/lecture/copy',
        para,
        this.axiosConfig()
      )
      // console.log("post response", response);
      if (response) {
        if (response.data.error) {
          if (this.messages)
            this.messages.show({
              severity: 'error',
              summary: 'post /app/lecture/copy failed',
              detail: response.data.error
            })
        } else {
          this.getLectureDetails().catch((error) =>
            console.log('Problem get Lectdetails:', error)
          )
        }
      }
    } catch (error) {
      this.errorMessage(error)
    }
  }

  private async doAuth(id: string): Promise<void> {
    console.log('doauth', id)
    try {
      const response = await axios.post<MessageResponse>(
        '/lecture/auth',
        { id },
        this.axiosConfig()
      )
      // console.log("post response", response);
      if (response) {
        if (response.data.error) {
          if (this.messages)
            this.messages.show({
              severity: 'error',
              summary: 'post /app/lecture/auth failed',
              detail: response.data.error
            })
        } else {
          this.setState({ logincode: '', logindia: false })
        }
      }
    } catch (error) {
      this.errorMessage(error)
    }
  }

  private setToggleRequestAppversion(): void {
    const newversion: AppVersion =
      this.state.requestappversion === 'stable' ? 'experimental' : 'stable'
    this.patchCourseDetails({ appversion: newversion })
      .then(() => {
        this.setState({ requestappversion: newversion })
      })
      .catch((error) => {
        console.log('Problem patch appversion course:', error)
      })
  }

  private changeFeatures(value: string[]): void {
    const newfeatures = value
    this.patchCourseDetails({ features: newfeatures })
      .then(() => {
        this.setState({ requestfeatures: newfeatures })
      })
      .catch((error) => {
        console.log('Problem patch features course:', error)
      })
  }

  private async patchCourseDetails(patch: CourseDetailsPatch): Promise<void> {
    // console.log("patch",patch);
    try {
      const response = await axios.patch<ApiErrorResponse>(
        '/lecture/course',
        patch,
        this.axiosConfig()
      )
      // console.log("patch response", response);
      if (response) {
        if (response.data.error) {
          if (this.messages)
            this.messages.show({
              severity: 'error',
              summary: 'patch /app/lecture/course failed',
              detail: response.data.error
            })
        } else {
          this.getLectureDetails().catch((error) =>
            console.log('Problem patch course details:', error)
          )
        }
      }
    } catch (error) {
      this.errorMessage(error)
    }
  }

  private async patchLectureDetails(patch: LectureDetailsPatch): Promise<void> {
    // console.log("patch",patch);
    try {
      const response = await axios.patch<ApiErrorResponse>(
        '/lecture',
        patch,
        this.axiosConfig()
      )
      // console.log("patch response", response);
      if (response) {
        if (response.data.error) {
          if (this.messages)
            this.messages.show({
              severity: 'error',
              summary: 'patch /app/lecture failed',
              detail: response.data.error
            })
        } else {
          this.getLectureDetails().catch((error) =>
            console.log('Problem patch Lectdetails:', error)
          )
        }
      }
    } catch (error) {
      this.errorMessage(error)
    }
  }

  private async getLectureDetails(): Promise<void> {
    let uuid: string | undefined
    try {
      const response = await axios.get<LectureDetailsResponse>(
        '/lecture',
        this.axiosConfig()
      )
      if (response) {
        if (response.data.error) {
          if (this.messages)
            this.messages.show({
              severity: 'error',
              summary: 'get /app/lecture failed',
              detail: response.data.error
            })
          return
        }
        console.log('lecture details', response.data)
        uuid = response.data.uuid
        this.setState({ lectdetail: response.data })
      }
    } catch (error) {
      this.errorMessage(error)
    }
    if (uuid) {
      const dbman = DBManager.getDBManager()
      try {
        const lect = await dbman.getLecture(uuid)
        this.setState({ haslectnotes: !!lect })
      } catch (error) {
        console.log('Problem opening db:', error)
      }
    }
  }

  private async getLectures(): Promise<void> {
    try {
      const response = await axios.get<LectureSummary[] | ApiErrorResponse>(
        '/lectures',
        this.axiosConfig()
      )
      if (response) {
        if (!Array.isArray(response.data) && response.data.error) {
          if (this.messages)
            this.messages.show({
              severity: 'error',
              summary: 'get /app/lectures failed',
              detail: response.data.error
            })
        } else if (Array.isArray(response.data)) {
          console.log('lectures', response.data)
          this.setState({ lectures: response.data })
        }
      }
    } catch (error) {
      this.errorMessage(error)
    }
  }

  private async fetchCloudState(): Promise<void> {
    try {
      const response = await axios.get<CloudStatusResponse>(
        '/cloudstatus',
        this.axiosConfig()
      )
      if (response) {
        if (response.data.error) {
          if (this.messages)
            this.messages.show({
              severity: 'error',
              summary: 'get /cloudstatus failed',
              detail: response.data.error
            })
        } else {
          console.log('cloud state', response.data)
          this.setState({ curcloudstate: response.data })
        }
      }
    } catch (error) {
      this.errorMessage(error)
    }
  }

  private async jupyterLicense(): Promise<void> {
    if (!this.jupyteredit.current) return
    const { licenses } =
      (await this.jupyteredit.current.getLicenses()) as JupyterLicensesResponse
    const lines: string[] = []
    for (const [key, value] of Object.entries(licenses.bundles)) {
      lines.push(
        key + '\n' + '#'.repeat(key.length) + '\n\n',
        'Dependencies:\n'
      )
      const text = value?.packages
        ?.map?.(
          ({ name, versionInfo = '', licenseId = '', extractedText = '' }) => {
            const heading = name + '(' + versionInfo + ', ' + licenseId + ')'
            return (
              heading +
              ':\n' +
              '-'.repeat(heading.length) +
              '\n' +
              extractedText
            )
          }
        )
        ?.join('\n')
      if (text) lines.push(text)
    }
    // now generate a blob and download
    const blob = new Blob([lines.join('')], {
      type: 'text/plain'
    })
    const url = URL.createObjectURL(blob)
    window.open(url, '_blank')
    URL.revokeObjectURL(url)
  }

  private changePoll(changes: PollPatch): void {
    if (!changes.id) return
    const tochange: PollPatch = { id: changes.id }
    if (changes.name) tochange.name = changes.name
    if ('note' in changes) tochange.note = changes.note
    if (changes.parentid) tochange.parentid = changes.parentid
    if ('multi' in changes) tochange.multi = changes.multi

    this.patchLectureDetails({ polls: tochange })
  }

  private deletePoll(changes: PollRemovePatch): void {
    if (!changes.id) return
    const tochange: PollRemovePatch = { id: changes.id }
    if (changes.parentid) tochange.parentid = changes.parentid

    this.patchLectureDetails({ removepolls: tochange })
  }

  private pollTemplate(treeNode: TreeNode): React.ReactNode {
    const node = treeNode as PollTreeNode
    const ttopts: TooltipOptions = {
      className: 'teal-tooltip',
      position: 'top',
      showDelay: 1000
    }
    let changepollid = node.id
    if (node.type === 'add')
      changepollid = Math.random().toString(36).substr(2, 9)
    const changepolltext = () => {
      this.changePoll({
        id: changepollid,
        parentid: node.parentid,
        name: this.state.polledittext[node.id]
      })
      this.setState((state) => {
        const toret = {
          polledittext: state.polledittext,
          ispolledit: state.ispolledit
        }
        toret.polledittext[node.id] = ''
        toret.ispolledit[node.id] = false
        return toret
      })
    }

    const changepollnote = () => {
      this.changePoll({
        id: changepollid,
        parentid: node.parentid,
        note: this.state.polledittextnote[node.id]
      })
      this.setState((state) => {
        const toret = {
          polledittextnote: state.polledittextnote,
          ispolledittextnote: state.ispolledittextnote
        }
        toret.polledittextnote[node.id] = ''
        toret.ispolledittextnote[node.id] = false
        return toret
      })
    }

    const deletepoll = () => {
      this.deletePoll({ id: changepollid, parentid: node.parentid })
      this.setState((state) => {
        const toret = {
          polledittext: state.polledittext,
          ispolledit: state.ispolledit
        }
        toret.polledittext[node.id] = ''
        toret.ispolledit[node.id] = false
        return toret
      })
    }

    const starteditpoll = () => {
      this.setState((state) => {
        const toret = {
          polledittext: state.polledittext,
          ispolledit: state.ispolledit
        }
        toret.polledittext[node.id] = node.name ? node.name : ''
        toret.ispolledit[node.id] = true
        return toret
      })
    }

    const starteditpollnote = () => {
      this.setState((state) => {
        const toret = {
          polledittextnote: state.polledittextnote,
          ispolledittextnote: state.ispolledittextnote
        }
        toret.polledittextnote[node.id] = node.note ? node.note : ''
        toret.ispolledittextnote[node.id] = true
        return toret
      })
    }

    switch (node.type) {
      case 'question': {
        return (
          <span className='p-buttonset'>
            {!this.state.ispolledit[node.id] ? (
              <Button
                className='p-button-text p-button-secondary fails-tree'
                tooltip={'Question text'}
                tooltipOptions={ttopts}
              >
                <span className='p-button-label p-c'>
                  {node.name ? this.maybeUseLatex(node.name) : ''}
                </span>
              </Button>
            ) : (
              <React.Fragment>
                <InputText
                  value={this.state.polledittext[node.id]}
                  onChange={(e) =>
                    this.setState((state) => {
                      const toret = { polledittext: state.polledittext }
                      toret.polledittext[node.id] = e.target.value
                      return toret
                    })
                  }
                  placeholder='Edit...'
                  tooltip={'Edit question'}
                  tooltipOptions={ttopts}
                  className='p-inputtext-sm'
                ></InputText>
                <Button
                  icon='pi pi-save'
                  className='p-button-text p-button-sm'
                  tooltip={'Save edited question'}
                  tooltipOptions={ttopts}
                  iconPos='right'
                  onClick={changepolltext}
                />
              </React.Fragment>
            )}
            <ToggleButton
              checked={!!node.multi}
              className='p-button-text p-button-sm p-button-outlined fails-tree'
              onLabel='multiple'
              offLabel='single'
              tooltip={'Switch between single and multiple answers'}
              tooltipOptions={ttopts}
              onChange={(e) =>
                this.changePoll({ id: changepollid, multi: e.value })
              }
            />
            {!this.state.ispolledit[node.id] && (
              <Button
                icon='pi pi-pencil'
                className='p-button-text p-button-sm'
                iconPos='right'
                tooltip={'Edit question text'}
                tooltipOptions={ttopts}
                onClick={starteditpoll}
              />
            )}
            {!this.state.ispolledittextnote[node.id] ? (
              node.note && (
                <Button
                  label={node.note}
                  className='p-button-text p-button-secondary fails-tree'
                  tooltip={'Internal note'}
                  tooltipOptions={ttopts}
                ></Button>
              )
            ) : (
              <React.Fragment>
                <InputText
                  value={this.state.polledittextnote[node.id]}
                  onChange={(e) =>
                    this.setState((state) => {
                      const toret = { polledittextnote: state.polledittextnote }
                      toret.polledittextnote[node.id] = e.target.value
                      return toret
                    })
                  }
                  placeholder='Internal note...'
                  tooltip={'Edit internal note'}
                  tooltipOptions={ttopts}
                  className='p-inputtext-sm'
                ></InputText>
                <Button
                  icon='pi pi-save'
                  className='p-button-text p-button-sm'
                  tooltip={'Save edited internalnote'}
                  tooltipOptions={ttopts}
                  iconPos='right'
                  onClick={changepollnote}
                />
              </React.Fragment>
            )}
            {!this.state.ispolledittextnote[node.id] && (
              <Button
                icon={node.note ? 'pi pi-pencil' : 'pi pi-plus'}
                className='p-button-text p-button-sm'
                iconPos='right'
                tooltip={'Add/Edit internal note'}
                tooltipOptions={ttopts}
                onClick={starteditpollnote}
              />
            )}
            <Button
              icon='pi pi-trash'
              className='p-button-text p-button-sm p-button-danger'
              tooltip={'Delete question'}
              tooltipOptions={ttopts}
              iconPos='right'
              onClick={deletepoll}
            />
          </span>
        )
      }
      case 'answer': {
        return (
          <span className='p-buttonset'>
            {!this.state.ispolledit[node.id] ? (
              <Button
                className='p-button-text p-button-secondary fails-tree'
                tooltip={'Answer text'}
                tooltipOptions={ttopts}
              >
                <span className='p-button-label p-c'>
                  {node.name ? this.maybeUseLatex(node.name) : ''}
                </span>
              </Button>
            ) : (
              <React.Fragment>
                <InputText
                  value={this.state.polledittext[node.id]}
                  onChange={(e) =>
                    this.setState((state) => {
                      const toret = { polledittext: state.polledittext }
                      toret.polledittext[node.id] = e.target.value
                      return toret
                    })
                  }
                  placeholder='Edit...'
                  tooltip={'Edit answer text'}
                  tooltipOptions={ttopts}
                  className='p-inputtext-sm'
                ></InputText>
                <Button
                  icon='pi pi-save'
                  className='p-button-text p-button-sm'
                  iconPos='right'
                  tooltip={'Save answer text'}
                  tooltipOptions={ttopts}
                  onClick={changepolltext}
                />
              </React.Fragment>
            )}
            {!this.state.ispolledit[node.id] && (
              <Button
                icon='pi pi-pencil'
                className='p-button-text p-button-sm'
                iconPos='right'
                tooltip={'Edit answer text'}
                tooltipOptions={ttopts}
                onClick={starteditpoll}
              />
            )}
            <Button
              icon='pi pi-trash'
              className='p-button-text p-button-sm p-button-danger'
              iconPos='right'
              tooltip={'Delete question'}
              tooltipOptions={ttopts}
              onClick={deletepoll}
            />
          </span>
        )
      }
      case 'add': {
        return (
          <div>
            <InputText
              value={this.state.polledittext[node.id]}
              onChange={(e) =>
                this.setState((state) => {
                  const toret = { polledittext: state.polledittext }
                  toret.polledittext[node.id] = e.target.value
                  return toret
                })
              }
              placeholder='Add...'
              tooltip={'Edit new text'}
              tooltipOptions={ttopts}
              className='p-inputtext-sm'
            ></InputText>
            {this.state.polledittext[node.id] &&
              this.state.polledittext[node.id].toString().length > 0 && (
                <Button
                  icon='pi pi-plus'
                  className='p-button-rounded p-button-text'
                  tooltip={'Add element'}
                  tooltipOptions={ttopts}
                  onClick={changepolltext}
                />
              )}
          </div>
        )
      }
      default: {
        return <b>{node.name}</b>
      }
    }
  }

  private changeApplet(changes: NotebookPatch): void {
    if (!changes.id) return
    const tochange: NotebookPatch = { id: changes.id }
    if (changes.name) tochange.name = changes.name
    if ('note' in changes) tochange.note = changes.note
    if ('presentDownload' in changes)
      tochange.presentDownload = changes.presentDownload
    if (changes.applets) {
      const appsch = changes.applets
        .map((el) => ({
          presentToStudents: el.presentToStudents,
          id: el.id
        }))
        .filter((el) => typeof el.presentToStudents !== 'undefined')
      if (appsch.length) tochange.applets = appsch
    }

    this.patchLectureDetails({ ipynbs: tochange })
  }

  private jupyterTemplate(treeNode: TreeNode): React.ReactNode {
    const node = treeNode as JupyterTreeNode
    let isStudent = false
    let canEdit = false
    if (this.state.token && this.state.decodedtoken) {
      if (this.state.decodedtoken.role.includes('instructor')) {
        canEdit = true
      }
      if (this.state.decodedtoken.role.includes('audience')) {
        isStudent = true
      }
    }
    const ttopts: TooltipOptions = {
      className: 'teal-tooltip',
      position: 'top',
      showDelay: 1000
    }
    switch (node.type) {
      case 'notebook': {
        const starteditname = () => {
          this.setState((state) => {
            const toret = {
              jupytereditname: state.jupytereditname,
              isjupytereditname: state.isjupytereditname
            }
            toret.jupytereditname[node.id] = node.name ? node.name : ''
            toret.isjupytereditname[node.id] = true
            return toret
          })
        }
        const changeeditname = () => {
          this.changeApplet({
            id: node.id,
            name: this.state.jupytereditname[node.id]
          })
          this.setState((state) => {
            const toret = {
              jupytereditname: state.jupytereditname,
              isjupytereditname: state.isjupytereditname
            }
            toret.jupytereditname[node.id] = ''
            toret.isjupytereditname[node.id] = false
            return toret
          })
        }
        const starteditnote = () => {
          this.setState((state) => {
            const toret = {
              jupytereditnote: state.jupytereditnote,
              isjupytereditnote: state.isjupytereditnote
            }
            toret.jupytereditnote[node.id] = node.note ? node.note : ''
            toret.isjupytereditnote[node.id] = true
            return toret
          })
        }
        const changeeditnote = () => {
          this.changeApplet({
            id: node.id,
            note: this.state.jupytereditnote[node.id]
          })
          this.setState((state) => {
            const toret = {
              jupytereditnote: state.jupytereditnote,
              isjupytereditnote: state.isjupytereditnote
            }
            toret.jupytereditnote[node.id] = ''
            toret.isjupytereditnote[node.id] = false
            return toret
          })
        }
        return (
          <span className='p-buttonset'>
            {!this.state.isjupytereditname[node.id] ? (
              <Button
                label={
                  node.name +
                  (canEdit && node.date
                    ? ' (' + node.date.format('D.M.YYYY') + ')'
                    : '')
                }
                className='p-button-text p-button-secondary fails-tree'
                tooltip={node.filename}
                tooltipOptions={ttopts}
              ></Button>
            ) : (
              <React.Fragment>
                <InputText
                  value={this.state.jupytereditname[node.id]}
                  onChange={(e) =>
                    this.setState((state) => {
                      const toret = { jupytereditname: state.jupytereditname }
                      toret.jupytereditname[node.id] = e.target.value
                      return toret
                    })
                  }
                  placeholder='Edit...'
                  tooltip={'Edit notebook name'}
                  tooltipOptions={ttopts}
                  className='p-inputtext-sm'
                ></InputText>
                <Button
                  icon='pi pi-save'
                  className='p-button-text p-button-sm'
                  iconPos='right'
                  tooltip={'Save poll name'}
                  tooltipOptions={ttopts}
                  onClick={changeeditname}
                />
              </React.Fragment>
            )}
            {canEdit && (
              <Fragment>
                {!this.state.isjupytereditname[node.id] && (
                  <Button
                    icon='pi pi-pencil'
                    className='p-button-text p-button-sm'
                    iconPos='right'
                    onClick={starteditname}
                    tooltip='Edit notebook name'
                    tooltipOptions={ttopts}
                  />
                )}
                <ToggleButton
                  checked={node.presentDownload !== 'no'}
                  className='p-button-text p-button-sm p-button-outlined fails-tree'
                  onLabel={
                    node.presentDownload === 'downloadAndEdit'
                      ? 'Download and Edit'
                      : 'Download'
                  }
                  onChange={() => {
                    let presentDownload: NotebookDownloadMode = 'no'
                    switch (node.presentDownload) {
                      case 'no':
                        presentDownload = 'download'
                        break
                      case 'download':
                        presentDownload = 'downloadAndEdit'
                        break
                      default:
                        presentDownload = 'no'
                    }
                    this.changeApplet({ id: node.id, presentDownload })
                  }}
                  tooltip='Select download and edit options for students.'
                  tooltipOptions={ttopts}
                  offLabel='No download'
                />
                {!this.state.isjupytereditnote[node.id] ? (
                  node.note &&
                  node.note.length > 0 && (
                    <Button
                      label={node.note}
                      className='p-button-text p-button-secondary fails-tree'
                      tooltip='Internal note'
                      tooltipOptions={ttopts}
                    ></Button>
                  )
                ) : (
                  <React.Fragment>
                    <InputText
                      value={this.state.jupytereditnote[node.id]}
                      onChange={(e) =>
                        this.setState((state) => {
                          const toret = {
                            jupytereditnote: state.jupytereditnote
                          }
                          toret.jupytereditnote[node.id] = e.target.value
                          return toret
                        })
                      }
                      placeholder='Edit...'
                      className='p-inputtext-sm'
                    ></InputText>
                    <Button
                      icon='pi pi-save'
                      className='p-button-text p-button-sm'
                      iconPos='right'
                      onClick={changeeditnote}
                    />
                  </React.Fragment>
                )}
                {!this.state.isjupytereditnote[node.id] && (
                  <Button
                    icon={
                      node.note && node.note.length > 0
                        ? 'pi pi-pencil'
                        : 'pi pi-plus'
                    }
                    className='p-button-text p-button-sm'
                    iconPos='right'
                    onClick={starteditnote}
                    tooltip='Add/Edit interal note'
                    tooltipOptions={ttopts}
                  />
                )}
              </Fragment>
            )}
            {((node.presentDownload === 'downloadAndEdit' && isStudent) ||
              canEdit) && (
              <Button
                icon='pi pi-folder-open'
                className='p-button-text p-button-sm p-button-danger'
                iconPos='right'
                tooltip='Edit notebook'
                tooltipOptions={ttopts}
                onClick={() => {
                  if (!node.url) return
                  fetch(node.url)
                    .then(async (response) => {
                      if (!response.ok)
                        throw new Error(
                          'Fetch failed with code: ' +
                            response.status +
                            ' ' +
                            response.statusText
                        )
                      this.setState({
                        jupyterDocument: {
                          ...((await response.json()) as JupyterDocument),
                          // eslint-disable-next-line camelcase
                          nbformat_minor: 5
                        },
                        jupyterFilename: node.filename,
                        ipynbuploadname: node.name || 'Dummy title',
                        jupyterId: node.id,
                        jupyteredit: true,
                        jupyterRerunStartup: false,
                        selectedJupyterApp: undefined
                      })
                    })
                    .catch((error) => {
                      this.messages?.show({
                        severity: 'error',
                        summary: 'Download notebook failed',
                        detail: String(error)
                      })
                    })
                }}
              />
            )}
            {((node.presentDownload &&
              ['download', 'downloadAndEdit'].includes(node.presentDownload) &&
              isStudent) ||
              canEdit) && (
              <a
                href={node.url}
                download={node.filename}
                target='_blank'
                rel='noopener noreferrer'
                className='p-button p-component p-button-text p-button-sm p-button-danger p-button-icon-only'
              >
                <span className='p-button-icon p-c pi pi-download'></span>
              </a>
            )}
            {canEdit && (
              <Button
                icon='pi pi-trash'
                className='p-button-text p-button-sm p-button-danger'
                iconPos='right'
                tooltip='Delete notebook'
                tooltipOptions={ttopts}
                onClick={() => {
                  confirmDialog({
                    message:
                      'Do you really want to delete this notebook permanently? (Can not be undone!)',
                    header: 'Confirm deletion',
                    icon: 'pi pi-exclamation-triangle',
                    accept: () => {
                      this.patchLectureDetails({
                        removeipynb: {
                          id: node.id
                        }
                      })
                    },
                    reject: () => {} // do nothing
                  })
                }}
              />
            )}
          </span>
        )
      }
      case 'app': {
        return (
          <span className='p-buttonset'>
            {
              <Button
                label={node.name}
                className='p-button-text p-button-secondary'
              ></Button>
            }
            {canEdit && (
              <ToggleButton
                checked={!!node.presentToStudents}
                className='p-button-text p-button-sm p-button-outlined fails-tree'
                onLabel='Show'
                offLabel='Hide'
                onChange={(e) => {
                  if (!node.ipynbid) return
                  this.changeApplet({
                    id: node.ipynbid,
                    applets: [{ id: node.id, presentToStudents: e.value }]
                  })
                }}
                tooltip='Show or hide app for students outside of the lecture'
                tooltipOptions={ttopts}
              />
            )}
            {node.presentToStudents && isStudent && (
              <Fragment>
                <Button
                  icon='pi pi-play'
                  className='p-button-text p-button-sm p-button-danger'
                  iconPos='right'
                  onClick={() => {
                    if (!node.url) return
                    fetch(node.url)
                      .then(async (response) => {
                        if (!response.ok)
                          throw new Error(
                            'Fetch failed with code: ' +
                              response.status +
                              ' ' +
                              response.statusText
                          )
                        this.setState({
                          jupyterDocument:
                            (await response.json()) as JupyterDocument,
                          jupyterFilename: node.filename,
                          ipynbuploadname: node.name || 'Dummy title',
                          jupyterId: node.ipynbid,
                          jupyteredit: true,
                          jupyterRerunStartup: true,
                          selectedJupyterApp: {
                            appid: node.id,
                            appname: node.name || 'Unnamed applet'
                          }
                        })
                      })
                      .catch((error) => {
                        this.messages?.show({
                          severity: 'error',
                          summary: 'Download notebook failed',
                          detail: String(error)
                        })
                      })
                  }}
                />
              </Fragment>
            )}
          </span>
        )
      }
      case 'upload': {
        const newId = Math.random().toString(36).slice(2, 11)
        const fileInputRef = React.createRef<HTMLInputElement>()
        return (
          <div>
            <InputText
              value={this.state.ipynbuploadname || ''}
              onChange={(e) =>
                this.setState((state) => {
                  const toret = { ipynbuploadname: state.ipynbuploadname }
                  toret.ipynbuploadname = e.target.value
                  return toret
                })
              }
              placeholder='Enter name for new or upload notebook ...'
              tooltip='Name for new jupyter notebook'
              tooltipOptions={ttopts}
              className='p-inputtext-sm'
              size={35}
            ></InputText>
            {this.state.ipynbuploadname &&
              this.state.ipynbuploadname.toString().length > 0 && (
                <Button
                  icon='pi pi-file'
                  className='p-button-rounded p-button-text'
                  tooltip='Create new jupyter notebook'
                  tooltipOptions={ttopts}
                  onClick={() => {
                    const uploadName = this.state.ipynbuploadname?.trim()
                    if (!uploadName) {
                      this.messages?.show({
                        severity: 'error',
                        summary: 'Invalid notebook name',
                        detail: 'Please enter a non-empty notebook name.'
                      })
                      return
                    }
                    this.setState({
                      jupyterDocument: {
                        metadata: {
                          // eslint-disable-next-line camelcase
                          orig_nbformat: 4,
                          kernelspec: {
                            // eslint-disable-next-line camelcase
                            display_name: 'Python (XPython)',
                            language: 'python',
                            name: 'xpython'
                          },
                          // eslint-disable-next-line camelcase
                          language_info: {
                            name: 'python'
                          }
                        },
                        // eslint-disable-next-line camelcase
                        nbformat_minor: 5,
                        nbformat: 4,
                        cells: []
                      },
                      jupyterFilename:
                        uploadName.replace(/[^a-zA-Z0-9]/g, '_').toLowerCase() +
                        '.ipynb',
                      jupyterId: newId,
                      jupyteredit: true,
                      selectedJupyterApp: undefined
                    })
                  }}
                />
              )}
            {this.state.ipynbuploadname && (
              <Button
                icon='pi pi-upload'
                className='p-button-rounded p-button-text'
                tooltip='Upload jupyter notebook'
                tooltipOptions={ttopts}
                onClick={() => {
                  fileInputRef?.current?.click()
                }}
              >
                <input
                  ref={fileInputRef}
                  type='file'
                  onChange={async (e) => {
                    const files = e.target.files
                    if (files && files.length > 0) {
                      const file = files[0]
                      console.log('File peek', file)
                      try {
                        this.setState({
                          jupyterDocument: JSON.parse(
                            await file.text()
                          ) as JupyterDocument,
                          jupyterFilename: file.name,
                          jupyterId: newId,
                          jupyteredit: true,
                          jupyterRerunStartup: false,
                          selectedJupyterApp: undefined
                        })
                      } catch (error) {
                        this.errorMessage(error)
                        console.log('Error parsing file:', error)
                      }
                    }
                  }}
                  hidden
                  accept='application/x-ipynb+json,.ipynb'
                />
              </Button>
            )}
          </div>
        )
      }

      default:
        return null
    }
  }

  private lectureTemplate(node: TreeNode): React.ReactNode {
    return <b>{node.label}</b>
  }

  // latex duplicate to lecture app, maybe move to other package
  private maybeUseLatex(item: string): string | React.JSX.Element[] {
    return this.detectLatex(item) ? this.convertToLatex(item) : item
  }

  private detectLatex(input: string): boolean {
    return input.indexOf('$') !== -1
  }

  private convertToLatex(input: string): React.JSX.Element[] {
    const retarray: React.JSX.Element[] = []
    let secstart = 0
    let seclatex = false
    for (let curpos = 0; curpos < input.length; curpos++) {
      const curchar = input.charAt(curpos)
      if (curchar === '$') {
        if (seclatex) {
          const html = katex.renderToString(input.substring(secstart, curpos), {
            throwOnError: false,
            displayMode: false
          })
          retarray.push(
            <span
              key={'latex-' + retarray.length}
              dangerouslySetInnerHTML={{ __html: html }}
            ></span>
          )
          secstart = curpos + 1
          seclatex = false
        } else {
          retarray.push(
            <React.Fragment key={'latex-' + retarray.length}>
              {input.substring(secstart, curpos - 1)}{' '}
            </React.Fragment>
          )
          secstart = curpos + 1
          seclatex = true
        }
      }
    }

    retarray.push(
      <React.Fragment key={'latex-' + retarray.length}>
        {input.substring(secstart, input.length)}{' '}
      </React.Fragment>
    )

    return retarray
  }

  render(): React.JSX.Element {
    let polldata: PollTreeNode[] = []
    let jupyterdata: JupyterTreeNode[] = [
      /* {
        id: 'jupyterid1',
        key: 'jupyterkey1',
        presentDownload: 'onlyDownload', // 'No', 'onlyDownload', 'downloadAndEdit'
        name: 'Pendel und andere langweilige Dinge',
        filename: 'pendelzeug.ipynb',
        type: 'notebook',
        date: moment(),
        children: [
          {
            id: 'appid1',
            key: 'appkey1',
            type: 'app',
            name: 'App 1',
            presentToStudents: true
          }
        ],
        note: 'Chapter 2.1'
      } */
    ]
    const lecturedata: LectureTreeNode[] = []
    if (this.state.lectures) {
      const lecturebuckets: Record<string, LectureTreeNode> = {}
      const nobucket: LectureTreeNode[] = []
      this.state.lectures.forEach((el) => {
        let titleadd = ''
        if (el.lms.course_id) {
          if (!lecturebuckets[el.lms.course_id])
            lecturebuckets[el.lms.course_id] = {
              label: 'no name',
              key: el.lms.course_id,
              children: [],
              type: 'folder',
              selectable: false
            }
          if (el.coursetitle)
            lecturebuckets[el.lms.course_id].label = el.coursetitle
          if (el.date) {
            lecturebuckets[el.lms.course_id].label +=
              ' (' + new Date(el.date).getFullYear() + ')'
            titleadd = ' (' + new Date(el.date).toLocaleDateString() + ')'
          }
          lecturebuckets[el.lms.course_id].children?.push({
            label: (el.title || 'Untitled lecture') + titleadd,
            key: el.uuid,
            type: 'lecture'
          })
        } else {
          if (el.date)
            titleadd = ' (' + new Date(el.date).toLocaleDateString() + ')'
          nobucket.push({
            label: (el.title || 'Untitled lecture') + titleadd,
            key: el.uuid,
            type: 'lecture'
          })
        }
      })
      //
      for (const item in lecturebuckets) {
        lecturedata.push(lecturebuckets[item])
      }
      for (const item of nobucket) {
        lecturedata.push(item)
      }
    }

    let picts: PictureSelectItem[] = []

    let displayname = 'loading...'
    let coursename = 'loading...'
    let lecturename = 'loading...'
    let displaynames = 'loading...'

    let joinlecture = false
    let cloudstatus = false
    let startlecture = false
    let editlecturers = false
    let pictures = false
    let pastlectures = false
    let polls = false
    let jupyter = false
    let showemptyjupyter = false
    let jupytersave = false

    let bgpdfrem = false
    let bgpdfup = true
    let bgpdfname: React.ReactNode = 'loading...'
    let helpurl = '/static/docs/docs/students/intro/'

    let date = new Date()

    const availFeatures = [
      {
        name: 'Audio and Video (deprecated)',
        id: 'avbroadcast'
      },
      {
        name: 'Jupytersupport (deprecated)',
        id: 'jupyter'
      }
    ]

    const lectdetail = this.state.lectdetail
    const experimental = this.state.decodedtoken?.appversion !== 'stable'
    let running = false
    let bgpdfixed = false
    if (lectdetail) {
      if (lectdetail.title) lecturename = lectdetail.title
      if (lectdetail.coursetitle) coursename = lectdetail.coursetitle
      if (
        lectdetail.ownersdisplaynames &&
        lectdetail.ownersdisplaynames.length > 0
      )
        displaynames = lectdetail.ownersdisplaynames.join(', ')
      if (lectdetail.running) running = true
      if (lectdetail.pictures) {
        picts = lectdetail.pictures.map((el) => ({
          itemImageSrc: el.url,
          thumbnailImageSrc: el.urlthumb,
          title: el.name,
          id: el.sha
        }))
      }
      if (lectdetail.date) date = new Date(lectdetail.date)
      if (lectdetail.bgpdf) {
        const bgpdf = lectdetail.bgpdf
        let bgpdfLabel = 'loading...'
        if (bgpdf.sha) {
          bgpdfrem = true
          bgpdfLabel = 'Unknown_filename.pdf'
        }
        if (bgpdf.name) {
          bgpdfrem = true
          bgpdfLabel = bgpdf.name
        }
        if (bgpdf.none) {
          bgpdfrem = false
          bgpdfname = 'None'
        } else if (bgpdf.url) {
          bgpdfname = (
            <a
              href={bgpdf.url}
              type='application/pdf'
              target='_blank'
              download={bgpdfLabel}
              rel='noreferrer'
            >
              {bgpdfLabel}{' '}
            </a>
          )
        } else {
          bgpdfname = bgpdfLabel
        }
        if (bgpdf.fixed) {
          bgpdfup = false
          bgpdfrem = false
          bgpdfixed = true
        }
      }
      if (lectdetail.polls) {
        polldata = lectdetail.polls.map((el) => {
          const toret: PollTreeNode = {
            id: el.id,
            key: el.id,
            type: 'question',
            name: el.name,
            note: el.note,
            children: [],
            multi: !!el.multi
          }
          if (el.children) {
            toret.children = el.children.map((el2) => ({
              id: el2.id,
              key: el2.id,
              type: 'answer',
              parentid: el.id,
              name: el2.name
            }))
          }
          toret.children?.push({
            id: el.id + 'ADD',
            type: 'add',
            parentid: el.id
          })
          return toret
        })
      }
      polldata.push({ id: 'ADD', type: 'add', key: 'add' })
    }

    const jupyterAppletOptions = (): SelectedJupyterApp[] => {
      const applets = this.state.jupyterState?.failsApp?.applets ?? []
      const options: SelectedJupyterApp[] = applets.map((el, index) => ({
        ...el,
        appname: el.appname || 'Applet ' + (index + 1)
      }))
      options.unshift({
        appname: 'Edit notebook mode',
        appid: undefined
      })
      return options
    }

    if (this.state.token && this.state.decodedtoken) {
      displayname = this.state.decodedtoken.user.displayname
      // coursename=this.state.decodedtoken.course.coursetitle; // may be move to lecture details
      // lecturename=this.state.decodedtoken.course.title; // may be move to lecture details
      if (this.state.requestfeatures.includes('jupyter')) {
        jupyter = true
      }
      if (this.state.decodedtoken.role.includes('instructor')) {
        helpurl = '/static/docs/docs/docents/intro/'
        startlecture = true
        editlecturers = true
        if (this.state.lectures && this.state.lectures.length > 1)
          pastlectures = true
        polls = true
        pictures = true
        if (jupyter) {
          jupyterdata.push({
            id: 'uploadid',
            key: 'uploadkey',
            type: 'upload'
          })
          showemptyjupyter = true
          jupytersave = true
        }
      }
      if (this.state.decodedtoken.role.includes('audience')) {
        joinlecture = true
      }
      if (this.state.decodedtoken.role.includes('administrator')) {
        cloudstatus = true
      }
    }

    if (lectdetail?.ipynbs) {
      const ipynbs: JupyterTreeNode[] = lectdetail.ipynbs.map((el) => ({
        id: el.id,
        key: el.id + 'key',
        url: el.url,
        presentDownload: el.presentDownload, // 'No', 'onlyDownload', 'downloadAndEdit'
        name: el.name,
        filename: el.filename,
        type: 'notebook',
        date: el.date ? moment(el.date) : undefined,
        children:
          el.applets?.map?.((applet) => ({
            id: applet.appid,
            ipynbid: el.id,
            key: applet.appid + 'key',
            url: el.url,
            filename: el.filename,
            type: 'app',
            name: applet.appname,
            presentToStudents:
              typeof applet.presentToStudents !== 'undefined'
                ? applet.presentToStudents
                : false
          })) || [],
        note: el.note
      }))
      jupyterdata = [...ipynbs, ...jupyterdata]
    }
    const selLecture = this.state.selLecture
    const uaparser = new UAParser()
    const inIframe = window.location !== window.parent.location
    return (
      <React.Fragment>
        <Toast
          ref={(el) => {
            this.messages = el
          }}
          position='top-left'
        />
        <Dialog
          header='Session renewal'
          visible={
            this.state.showrenew !== false && this.state.showrenew < 60 * 1000
          }
          closable={false}
          onHide={() => {}}
          footer={
            this.state.showrenew !== false && this.state.showrenew > 0 ? (
              <Button
                label={'Renew token'}
                className='p-m-2'
                onClick={this.renewToken}
              ></Button>
            ) : null
          }
        >
          <div className='p-grid p-align-center'>
            <div className='p-col-3'>
              <img
                src={experimental ? failsLogoExp : failsLogo}
                style={{ width: '120px' }}
                alt='FAILS logo'
              />
            </div>
            <div className='p-col-9'>
              {this.state.showrenew !== false && this.state.showrenew > 0 && (
                <p>
                  {' '}
                  Your session will expire in less than{' '}
                  {(this.state.showrenew / 1000).toFixed(0)} seconds. Do you
                  want to extend the session?
                </p>
              )}
              {this.state.showrenew !== false && this.state.showrenew < 0 && (
                <p> Your session is expired! You have to reload the page!</p>
              )}
            </div>
          </div>
        </Dialog>

        {this.state.pdfgenerate && (
          <Dialog
            header={this.state.pdfgenerate.filetype + ' generation'}
            closable={false}
            onHide={() => {}}
            style={{ width: '30vw' }}
            visible={Boolean(this.state.pdfgenerate)}
            footer={
              this.state.pdfgenerate.pdf || this.state.pdfgenerate.zip ? (
                <Button
                  label='Download'
                  className='p-m-2'
                  onClick={this.downloadPDF}
                ></Button>
              ) : (
                <span> Wait for download to finish..</span>
              )
            }
          >
            <div className='p-grid p-align-center'>
              <div className='p-col-3'>
                <img
                  src={experimental ? failsLogoExp : failsLogo}
                  style={{ width: '80px' }}
                  alt='FAILS logo'
                />
              </div>
              <div className='p-col-9'>
                <p>
                  The system is generating {this.state.pdfgenerate.filetype}
                  .{' '}
                </p>
                <p>
                  Current status is: <br />{' '}
                  {this.state.pdfgenerate.message}{' '}
                </p>
              </div>
            </div>
          </Dialog>
        )}
        {!this.state.token && <h2>No valid token!</h2>}
        {!this.state.lectdetail && <h2>Loading... or no token refresh!</h2>}
        {this.state.token && this.state.lectdetail && (
          <div>
            <div className='p-grid p-align-center'>
              <div className='p-col-fixed' style={{ width: '150px' }}>
                <img
                  src={experimental ? failsLogoExp : failsLogo}
                  alt='FAILS logo'
                />
              </div>
              <div className='p-col'>
                <h2 style={{ margin: '4px 0' }}>Course: {coursename}</h2>
                <h3 style={{ margin: '2px 0' }}>
                  Lecture: {lecturename}{' '}
                  {date ? '(' + moment(date).format('D.M.YYYY') + ')' : ''}
                </h3>
                <h4 style={{ margin: '2px 0' }}>
                  {this.state.editDisplaynames ? (
                    <Fragment>
                      <Chips
                        value={this.state.editDisplaynames}
                        onChange={({ value }) => {
                          if (
                            (value?.length ?? 0) >= 1 &&
                            value?.includes?.(displayname)
                          ) {
                            this.setState({ editDisplaynames: value })
                          }
                        }}
                      />
                      <Button
                        icon='pi pi-save'
                        className='p-button-text p-button-sm'
                        iconPos='right'
                        tooltip='Save lecturer names'
                        onClick={async () => {
                          this.patchLectureDetails({
                            editDisplaynames: this.state.editDisplaynames
                          })
                          this.setState({ editDisplaynames: undefined })
                        }}
                      />
                      <Button
                        icon='pi pi-times'
                        className='p-button-text p-button-sm'
                        iconPos='right'
                        tooltip='Cancel edit'
                        onClick={async () => {
                          this.setState({ editDisplaynames: undefined })
                        }}
                      />
                    </Fragment>
                  ) : (
                    <Fragment>
                      {' '}
                      {displaynames}{' '}
                      {editlecturers &&
                        (lectdetail?.ownersdisplaynames?.length ?? 0) > 1 && (
                          <Button
                            icon='pi pi-pencil'
                            className='p-button-text p-button-sm'
                            iconPos='right'
                            tooltip={'Edit lecturers'}
                            onClick={() => {
                              this.setState({
                                editDisplaynames: lectdetail?.ownersdisplaynames
                              })
                            }}
                          />
                        )}
                    </Fragment>
                  )}
                </h4>
                <br></br>
                <h4 style={{ margin: '2px 0' }}>Hello {displayname}!</h4>
              </div>
            </div>
            <ScrollPanel
              style={{ width: '100%', height: '75vh' }}
              className='appscroll'
            >
              <div className='p-grid'>
                <div className='p-col-12 p-md-6'>
                  <div className='p-grid'>
                    {startlecture && (
                      <div className='p-col-12 p-md-6'>
                        <Card title='Start/Join lecture'>
                          <div className='p-d-flex p-flex-column'>
                            <div className='p-mb-2'>
                              Date: &nbsp;
                              <Calendar
                                value={date}
                                onChange={this.onChangeCalendar}
                                showIcon
                              />
                            </div>
                            <div className='p-mb-2'>
                              <Button
                                icon='pi pi-pencil'
                                label='Notebook'
                                className='p-m-2 p-p-1'
                                onClick={
                                  bgpdfixed
                                    ? this.openNotebook
                                    : this.openNotebookWarn
                                }
                              ></Button>
                              <Button
                                icon='pi pi-unlock'
                                label='Unlock'
                                className='p-m-2 p-p-1'
                                onClick={(e) =>
                                  this.setState({ logindia: true })
                                }
                              ></Button>
                              {/*   <Button
                            icon='pi pi-eye'
                            label='Screencapture'
                            className='p-m-2'
                          ></Button> */}
                            </div>
                            <div className='p-mb-2'>
                              <div className='p-grid'>
                                {bgpdfup && (
                                  <div className='p-col-2'>
                                    <FileUpload
                                      mode='basic'
                                      name='bgpdfupload'
                                      ref={this.bgpdfupload}
                                      chooseOptions={{
                                        icon: 'pi pi-fw pi-upload',
                                        className:
                                          'custom-choose-btn p-button-rounded p-button-text',
                                        iconOnly: true
                                      }}
                                      auto
                                      accept='application/pdf'
                                      maxFileSize={20000000}
                                      customUpload={true}
                                      uploadHandler={this.uploadBgpdf}
                                    />
                                  </div>
                                )}
                                <div className='p-col-8'>
                                  PDF Background: {bgpdfname}{' '}
                                </div>{' '}
                                {bgpdfrem && (
                                  <div className='p-col-2'>
                                    <Button
                                      icon='pi pi-times'
                                      className='p-button-rounded p-button-danger p-button-text'
                                      onClick={() => {
                                        this.uploadBgpdf({})
                                      }}
                                    ></Button>
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>
                        </Card>
                      </div>
                    )}
                    <div className='p-col-12 p-md-6'>
                      <Card title='Get script'>
                        <Button
                          icon='pi pi-file'
                          label='PDF color'
                          className='p-m-2'
                          onClick={() => this.pdfGenerate({ color: true })}
                        ></Button>
                        &nbsp;
                        <Button
                          icon='pi pi-file'
                          label='PDF bw'
                          className='p-m-2'
                          onClick={() => this.pdfGenerate({ color: false })}
                        ></Button>
                        {this.state.haslectnotes && (
                          <ToggleButton
                            onIcon='pi pi-pencil'
                            offIcon='pi pi-pencil'
                            checked={this.state.incllectnotes}
                            className='p-m-2 p-p-1'
                            onLabel='with notes'
                            offLabel='w/o notes'
                            onChange={(e) =>
                              this.setState({ incllectnotes: e.value })
                            }
                          />
                        )}
                        {!this.state.haslectnotes && inIframe && (
                          <Button
                            className='p-button-text p-button-sm p-button-outlined'
                            label='For your notes press here for fullpage FAILS window.'
                            onClick={() =>
                              window.open(this.getAppURL(), '_blank')
                            }
                          />
                        )}
                      </Card>
                    </div>
                    {joinlecture && running && (
                      <div className='p-col-12 p-md-6'>
                        <Card title='Lecture broadcast'>
                          <ProgressSpinner
                            style={{ width: '30px', height: '30px' }}
                            strokeWidth='4'
                            fill='#EEEEEE'
                            animationDuration='2s'
                          />
                          <Button
                            icon='pi pi-users'
                            label='Join lecture'
                            className='p-m-2'
                            onClick={this.openStudentNotes}
                          ></Button>
                        </Card>
                      </div>
                    )}
                    {joinlecture && !running && (
                      <div className='p-col-12 p-md-6'>
                        <Card title='Lecture broadcast'>
                          During the lecture, you can enter here to watch the
                          live broadcast of the blackboard (including audio and
                          video in the beta test group). You can also add
                          annotations with a pen that can be included in the
                          generated pdfs.
                        </Card>
                      </div>
                    )}
                    {pictures && (
                      <div className='p-col-12 p-md-6'>
                        <Card title='Pictures'>
                          <div className='p-grid'>
                            {picts.length > 0 && (
                              <div className='p-col-12'>
                                <PictureSelect
                                  value={picts}
                                  activeIndex={this.state.pictIndex}
                                  onItemChange={(e) => {
                                    if (!picts || e.index >= picts.length)
                                      return
                                    this.setState({ pictIndex: e.index })
                                  }}
                                />
                              </div>
                            )}

                            <div className='p-col-12 p-md-6'>
                              <FileUpload
                                mode='basic'
                                name='pictureupload'
                                ref={this.pictureupload}
                                chooseOptions={{ icon: 'pi pi-fw pi-upload' }}
                                auto
                                accept='image/png,image/jpeg'
                                maxFileSize={20000000}
                                customUpload={true}
                                uploadHandler={this.uploadPicture}
                                chooseLabel='Upload picture...'
                              />
                            </div>
                          </div>
                        </Card>
                      </div>
                    )}
                    <div className='p-col-12 p-md-6'>
                      <Card title='Help and support'>
                        Read the documentation to get started: <br />
                        <Button
                          icon='pi pi-question'
                          label='Documentation'
                          className='p-m-2'
                          onClick={() => {
                            window.open(helpurl, '_blank')
                          }}
                        ></Button>
                        {(this.state.support?.text && (
                          <div>{this.state.support?.text} </div>
                        )) ||
                          ''}
                        {this.state.support?.url && (
                          <div>
                            <Button
                              icon='pi pi-info-circle'
                              label='Support page'
                              className='p-m-2'
                              onClick={(event) => {
                                if (event.ctrlKey || event.metaKey) {
                                  this.setState({ hiddensupport: true })
                                } else {
                                  window.open(this.state.support?.url, '_blank')
                                }
                              }}
                            ></Button>
                          </div>
                        )}
                        {this.state.hiddensupport && (
                          <Fragment>
                            <div>
                              Uuid:{' '}
                              {this.state?.decodedtoken?.course?.lectureuuid}
                            </div>
                            <div>
                              <Button
                                icon='pi pi-cloud-download'
                                label='RAW data'
                                className='p-m-2'
                                onClick={() => this.downloadRawData({})}
                              ></Button>
                            </div>
                            <div>
                              <ToggleButton
                                onLabel='Experimental app'
                                offLabel='Stable app'
                                checked={
                                  this.state.requestappversion ===
                                  'experimental'
                                }
                                onChange={(e) =>
                                  this.setToggleRequestAppversion()
                                }
                              />{' '}
                              <br />
                              Features:
                              <br />
                              <MultiSelect
                                value={this.state.requestfeatures}
                                onChange={(e) => this.changeFeatures(e.value)}
                                options={availFeatures}
                                optionLabel='name'
                                optionValue='id'
                                display='chip'
                                placeholder='Select Features'
                                className='w-full md:w-20rem'
                              />
                              <br />
                              {this.state.decodedtoken &&
                              (this.state.requestappversion !==
                                this.state.decodedtoken.appversion ||
                                this.state.requestfeatures.some(
                                  (el) =>
                                    !this.state.decodedtoken?.features.includes(
                                      el
                                    )
                                ) ||
                                this.state.decodedtoken.features.some(
                                  (el) =>
                                    !this.state.requestfeatures.includes(el)
                                ))
                                ? 'Reload required for changes to take effect'
                                : ''}
                            </div>
                          </Fragment>
                        )}
                      </Card>
                    </div>
                    {cloudstatus && (
                      <div className='p-col-12 p-md-6'>
                        <Card title='Cloud status'>
                          <Button
                            icon='pi pi-cloud'
                            label='Open'
                            className='p-m-2'
                            onClick={(event) => {
                              this.fetchCloudState()
                              this.setState({
                                cloudstatus: true
                              })
                            }}
                          ></Button>
                        </Card>
                      </div>
                    )}
                  </div>
                </div>
                <div className='p-col-12 p-md-6'>
                  <div className='p-grid'>
                    {pastlectures && (
                      <div className='p-col-12'>
                        <Card title='Other lectures'>
                          <Tree
                            value={lecturedata}
                            className='fails-tree-scrollable'
                            nodeTemplate={this.lectureTemplate}
                            selectionMode='single'
                            selectionKeys={this.state.selLecture}
                            onSelectionChange={(e) => {
                              const val: unknown = e.value
                              this.setState({
                                selLecture: typeof val === 'string' ? val : null
                              })
                            }}
                          ></Tree>
                          {selLecture && (
                            <div className='p-grid'>
                              {!bgpdfixed && (
                                <div className='p-col-3'>
                                  <Button
                                    icon='pi pi-copy'
                                    label='Copy'
                                    className='p-m-2'
                                    onClick={() =>
                                      this.doCopy({
                                        fromuuid: selLecture,
                                        what: 'all'
                                      })
                                    }
                                  ></Button>
                                </div>
                              )}
                              <div className='p-col-3'>
                                <Button
                                  icon='pi pi-images'
                                  label='Get pictures'
                                  className='p-m-2'
                                  onClick={() =>
                                    this.doCopy({
                                      fromuuid: selLecture,
                                      what: 'pictures'
                                    })
                                  }
                                ></Button>
                              </div>
                              <div className='p-col-3'>
                                <Button
                                  icon='pi pi-tags'
                                  label='Get polls '
                                  className='p-m-2'
                                  onClick={() =>
                                    this.doCopy({
                                      fromuuid: selLecture,
                                      what: 'polls'
                                    })
                                  }
                                ></Button>
                              </div>
                              <div className='p-col-3'>
                                <Button
                                  icon='pi pi-cog'
                                  label='Get jupyter'
                                  className='p-m-2'
                                  onClick={() =>
                                    this.doCopy({
                                      fromuuid: selLecture,
                                      what: 'ipynbs'
                                    })
                                  }
                                ></Button>
                              </div>
                              <div className='p-col-3'>
                                <Button
                                  icon='pi pi-file'
                                  label='PDF'
                                  className='p-m-2'
                                  onClick={() =>
                                    this.pdfGenerate({
                                      color: true,
                                      lectureuuid: selLecture
                                    })
                                  }
                                ></Button>
                              </div>
                              {this.state.hiddensupport && (
                                <div className='p-col-3'>
                                  <Button
                                    icon='pi pi-cloud-download'
                                    label='RAW'
                                    className='p-m-2'
                                    onClick={() =>
                                      this.downloadRawData({
                                        lectureuuid: selLecture
                                      })
                                    }
                                  ></Button>
                                </div>
                              )}
                            </div>
                          )}
                        </Card>
                      </div>
                    )}
                    {polls && (
                      <div className='p-col-12'>
                        <Card title='Polls'>
                          <Tree
                            value={polldata}
                            className='fails-tree-scrollable'
                            nodeTemplate={this.pollTemplate}
                          ></Tree>
                        </Card>
                      </div>
                    )}
                    {jupyter &&
                      (jupyterdata.length >= 1 || showemptyjupyter) && (
                        <div className='p-col-12'>
                          <Card title='Jupyter notebooks and apps'>
                            <Tree
                              value={jupyterdata}
                              className='fails-tree-scrollable'
                              nodeTemplate={this.jupyterTemplate}
                            ></Tree>
                          </Card>
                        </div>
                      )}
                  </div>
                </div>
              </div>
              <div className='p-grid p-align-center'>
                <div className='p-col-fixed' style={{ width: '300px' }}>
                  <img
                    src={experimental ? failsLogoLongExp : failsLogoLong}
                    alt='About FAILS'
                    style={{ cursor: 'pointer' }}
                    onClick={(e) => this.copyingop?.toggle(e, null)}
                  />
                </div>
                {this.state.dataProcessingAgreementURL && (
                  <div className='legalURL'>
                    <a
                      href={this.state.dataProcessingAgreementURL}
                      target='_blank'
                      rel='noopener noreferrer'
                    >
                      {this.state.dataProcessingAgreementLabel ||
                        'Data Processing Agreement'}
                    </a>
                  </div>
                )}
                {this.state.imprintURL && (
                  <div className='legalURL'>
                    <a
                      href={this.state.imprintURL}
                      target='_blank'
                      rel='noopener noreferrer'
                    >
                      {this.state.imprintLabel || 'Imprint'}
                    </a>
                  </div>
                )}
              </div>
              <OverlayPanel
                ref={(el) => {
                  this.copyingop = el
                }}
              >
                <div className='p-grid'>
                  <div className='p-col-3'>
                    <img
                      src={experimental ? failsLogoExp : failsLogo}
                      alt='FAILS logo'
                    />
                  </div>
                  <div className='p-col-9'>
                    <h4>
                      <b>FAILS</b> - components <br />
                      (Fancy automated internet lecture system)
                    </h4>
                    Copyright (C) 2015-2017 (original FAILS), <br />
                    2021- (FAILS Components) Marten Richter
                  </div>
                </div>
                FAILS logo by chadkills <br />
                Custom icons by icon_xpert786 and petedesignworks
                <br /> <br />
                Released under GNU Affero General Public License Version 3.{' '}
                <br /> <br />
                Download the source code from{' '}
                <a href='https://github.com/fails-components'>
                  https://github.com/fails-components
                </a>{' '}
                <br /> <br />
                Build upon the shoulders of giants, see{' '}
                <a href='/static/oss'> OSS attribution and licensing.</a>
                <br /> <br />
                App version {import.meta.env.REACT_APP_VERSION}{' '}
                {experimental && <b>(Experimental version)</b>} <br /> Browser:{' '}
                {uaparser.getBrowser().name} (Version:{' '}
                {uaparser.getBrowser().version}) with Engine:{' '}
                {uaparser.getEngine().name} (Version:{' '}
                {uaparser.getEngine().version})
              </OverlayPanel>
              {cloudstatus && (
                <Dialog
                  visible={Boolean(this.state.cloudstatus)}
                  modal={true}
                  closable={true}
                  header={
                    <Fragment>
                      <h3>
                        Current cloud status{' '}
                        <Button
                          icon='pi pi-refresh'
                          className='p-button-text p-button-sm'
                          iconPos='right'
                          tooltip='Refresh data'
                          onClick={() => {
                            this.fetchCloudState()
                          }}
                        />{' '}
                      </h3>
                    </Fragment>
                  }
                  position='top'
                  onHide={() => {
                    if (!this.state.cloudstatus) return
                    this.setState({ cloudstatus: undefined })
                  }}
                >
                  {this.state.curcloudstate && (
                    <Fragment>
                      <h4> Available AVS routers</h4>
                      {this.state.curcloudstate.routerDetails && (
                        <DataTable
                          value={this.state.curcloudstate.routerDetails}
                          paginator
                          rows={5}
                          scrollable
                          scrollHeight='flex'
                          rowsPerPageOptions={[5, 10, 25, 50]}
                          tableStyle={{ minWidth: '50rem' }}
                        >
                          <Column field='region' header='Region'></Column>
                          <Column
                            field='url'
                            header='Server URL'
                            bodyClassName='urlTableEntry'
                          ></Column>
                          <Column
                            field='maxClients'
                            header='Max clients'
                          ></Column>
                          <Column field='numClients' header='Clients'></Column>
                          <Column
                            field='numLocalClients'
                            header='Local sending clients'
                          ></Column>
                          <Column
                            field='numRemoteClients'
                            header='Remote sending clients'
                          ></Column>
                          <Column
                            field='numRouterClients'
                            header='Router clients'
                          ></Column>
                          <Column
                            field='primaryLectureNum'
                            header='Primary lectures'
                          ></Column>
                          <Column
                            field='isPrimary'
                            header='My primary router'
                            body={(rowData) =>
                              rowData.isPrimary ? 'Yes' : 'No'
                            }
                          ></Column>
                        </DataTable>
                      )}
                      <h4> Running lectures</h4>
                      {this.state.curcloudstate.lectureDetails && (
                        <DataTable
                          value={this.state.curcloudstate.lectureDetails}
                          paginator
                          rows={5}
                          scrollable
                          scrollHeight='flex'
                          rowsPerPageOptions={[5, 10, 25, 50]}
                          tableStyle={{ minWidth: '50rem' }}
                        >
                          <Column
                            field='coursetitle'
                            header='Course'
                            bodyClassName='urlTableEntry'
                          ></Column>
                          <Column
                            field='title'
                            header='Title'
                            bodyClassName='urlTableEntry'
                          ></Column>
                          <Column
                            field='numberOfIdents'
                            header='Active identities'
                          ></Column>
                          <Column
                            field='numberOfNotescreens'
                            header='Number of notepads/screens'
                          ></Column>
                          <Column field='uuid' header='UUID'></Column>
                        </DataTable>
                      )}
                    </Fragment>
                  )}
                  {!this.state.curcloudstate && (
                    <Fragment> No cloud status retrieved</Fragment>
                  )}
                </Dialog>
              )}
              {jupyter && (
                <Dialog
                  visible={this.state.jupyteredit}
                  modal={true}
                  closable={false}
                  onHide={() => {}}
                  position='top'
                  className='jupyterDialog'
                  header={
                    <Fragment>
                      <Button
                        label={
                          jupytersave
                            ? 'Edit Jupyter ' + this.state.jupyterFilename
                            : this.state.ipynbuploadname
                        }
                        style={{ fontWeight: 'bold' }}
                        className='p-button-text p-button-secondary'
                      ></Button>
                      {this.state.jupyterState?.dirty && jupytersave && (
                        <Button
                          icon='pi pi-save'
                          className='p-button-text p-button-sm'
                          iconPos='right'
                          tooltip='Save jupyter notebook'
                          onClick={async () => {
                            if (this.jupyteredit.current) {
                              const toSave =
                                await this.jupyteredit.current.saveJupyter()
                              await this.uploadJupyter(toSave)
                            }
                          }}
                        />
                      )}
                      {this.state.jupyterState?.dirty &&
                        !this.state.selectedJupyterApp && (
                          <Button
                            icon='pi pi-download'
                            className='p-button-text p-button-sm'
                            iconPos='right'
                            tooltip='Download jupyter notebook'
                            onClick={async () => {
                              if (this.jupyteredit.current) {
                                const toSave =
                                  await this.jupyteredit.current.saveJupyter()
                                const theblob = new Blob(
                                  [JSON.stringify(toSave)],
                                  {
                                    type: 'application/x-ipynb+json'
                                  }
                                )
                                fileDownload(
                                  theblob,
                                  this.state.jupyterFilename ?? 'notebook.ipynb'
                                )
                              }
                            }}
                          />
                        )}
                      <Button
                        icon='pi pi-play'
                        className='p-button-text p-button-sm'
                        iconPos='right'
                        tooltip='Test restart kernel and reruns cell, this is done automatically during the lecture at startup!'
                        onClick={async () => {
                          if (this.jupyteredit.current) {
                            const toRerun =
                              await this.jupyteredit.current.restartKernelAndRunCells()
                            console.log('Attempt to rerun', toRerun)
                          }
                        }}
                      />
                      <Button
                        icon='pi pi-times'
                        className='p-button-text p-button-sm'
                        iconPos='right'
                        onClick={() => {
                          if (this.state.jupyterState?.dirty && jupytersave) {
                            confirmDialog({
                              message:
                                'You have unsaved changes. Do you really want to exit?',
                              header: 'Unsaved changes',
                              icon: 'pi pi-exclamation-triangle',
                              accept: () => {
                                this.setState({
                                  jupyteredit: false,
                                  jupyterRerunStartup: false,
                                  jupyterDocument: undefined,
                                  jupyterFilename: undefined,
                                  jupyterId: undefined,
                                  ipynbuploadname: undefined
                                })
                              },
                              reject: () => {} // do nothing
                            })
                          } else {
                            this.setState({
                              jupyteredit: false,
                              jupyterRerunStartup: false,
                              jupyterDocument: undefined,
                              jupyterFilename: undefined,
                              jupyterId: undefined,
                              ipynbuploadname: undefined
                            })
                          }
                        }}
                      />
                      {(this.state.jupyterState?.failsApp?.applets?.length ??
                        0) > 0 &&
                        jupytersave && (
                          <Dropdown
                            value={this.state.selectedJupyterApp}
                            onChange={(e) => {
                              this.setState({ selectedJupyterApp: e.value })
                            }}
                            placeholder='Select an applet to test...'
                            options={jupyterAppletOptions()}
                            optionLabel='appname'
                            appendTo='self'
                          />
                        )}
                    </Fragment>
                  }
                  footer={
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between'
                      }}
                    >
                      <img
                        src={powerByJupyterLogo}
                        style={{ width: '120px', marginRight: '10px' }}
                        alt='powered by jupyter logo'
                      />
                      <div
                        style={{
                          marginLeft: 'auto',
                          wordWrap: 'break-word',
                          textAlign: 'right'
                        }}
                      >
                        Build upon the shoulders of giants, see{' '}
                        <button
                          onClick={() => {
                            if (this.jupyteredit.current) {
                              this.jupyterLicense()
                            }
                          }}
                          className='link-button'
                        >
                          {' '}
                          OSS attribution and licensing
                        </button>
                        of Jupyter Lite related code.
                      </div>
                    </div>
                  }
                  style={
                    this.state?.selectedJupyterApp?.appid
                      ? { width: 'fit-content', height: 'fit-content' }
                      : { width: '90%', height: '90%' }
                  }
                  contentStyle={{
                    overflowY: 'visible',
                    paddingBottom: '0rem'
                  }}
                >
                  <JupyterEdit
                    editActivated={this.state.jupyteredit}
                    jupyterurl={window.location.origin + '/jupyter/index.html'}
                    ref={this.jupyteredit}
                    document={this.state.jupyterDocument}
                    filename={this.state.jupyterFilename ?? ''}
                    appid={this.state.selectedJupyterApp?.appid}
                    rerunAtStartup={Boolean(this.state.jupyterRerunStartup)}
                    installScreenShotPatches={false}
                    GDPRProxy={{
                      proxySites: jupyterProxyDomains,
                      allowedSites: this.state.allowedSites || [],
                      proxyURL: globalThis.location.origin + '/jupyter/proxy/'
                    }}
                    stateCallback={(stateChange) => {
                      this.setState((state) => ({
                        jupyterState: {
                          ...(state.jupyterState || {}),
                          ...(stateChange as AppJupyterState)
                        }
                      }))
                    }}
                  />
                </Dialog>
              )}
              <Dialog
                visible={Boolean(this.state.logindia)}
                onHide={() => this.setState({ logindia: false })}
                showHeader={false}
              >
                <h3> Login window(s)</h3>
                <div className='p-d-flex p-flex-column'>
                  <div className='p-mb-2 p-as-center'>
                    {!this.state.nocamera && (
                      <QRScan onScan={this.doAuth}></QRScan>
                    )}
                  </div>
                  <div className='p-mb-2 p-as-centers'>
                    <div className='p-inputgroup'>
                      <InputText
                        placeholder='Login code'
                        value={this.state.logincode}
                        onChange={(e) =>
                          this.setState({ logincode: e.target.value })
                        }
                      />
                      {this.state.logincode &&
                        this.state.logincode.length === 7 && (
                          <Button
                            icon='pi pi-unlock'
                            className='p-button-success'
                            onClick={() => this.doAuth(this.state.logincode)}
                          />
                        )}
                      <Button
                        icon='pi pi-times'
                        className='p-button-danger'
                        onClick={() => this.setState({ logindia: false })}
                      />
                    </div>
                  </div>
                </div>
              </Dialog>
            </ScrollPanel>
          </div>
        )}
      </React.Fragment>
    )
  }
}

export default App
