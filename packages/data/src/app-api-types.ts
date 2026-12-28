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

// HTTP/REST API wire DTOs shared between @fails-components/app and daemons/apphandler.

export type AppVersion = 'experimental' | 'stable'

export interface AppTokenPayload {
  iss?: string
  sub?: string
  aud?: string[] | string
  exp: number
  nbf?: number
  iat?: number
  jti?: string
  role: string[]
  course?: {
    lectureuuid?: string
  }
  user: {
    useruuid?: string
    displayname: string
  }
  appversion: AppVersion
  features: string[]
  context?: 'lti'
  maxrenew: number
}

export interface ApiErrorResponse {
  error?: string
}

export interface TokenResponse extends ApiErrorResponse {
  token: string
}

export interface MessageResponse extends ApiErrorResponse {
  message?: string
}

export interface LecturePictureInfo {
  name: string
  mimetype: string
  sha: string
  url: string
  urlthumb: string
}

export interface LectureBgPdfInfo {
  fixed?: boolean
  none?: boolean
  name?: string
  sha?: string
  url?: string
}

export interface LecturePollOption {
  id: string
  name: string
}

export interface LecturePollInfo {
  id: string
  name: string
  multi?: boolean
  note?: string
  children?: LecturePollOption[]
}

export type NotebookDownloadMode = 'no' | 'download' | 'downloadAndEdit'

export interface LectureAppletInfo {
  appid: string
  appname: string
  presentToStudents?: boolean
}

export interface LectureIpynbInfo {
  id: string
  name: string
  sha: string
  mimetype: string
  filename: string
  date?: string
  presentDownload: NotebookDownloadMode
  note?: string
  url?: string
  applets?: LectureAppletInfo[]
}

export interface LectureDetailsResponse extends ApiErrorResponse {
  title?: string
  uuid: string
  date?: string
  running: boolean
  coursetitle?: string
  ownersdisplaynames?: string[]
  ipynbs?: LectureIpynbInfo[]
  pictures?: LecturePictureInfo[]
  bgpdf?: LectureBgPdfInfo
  polls?: LecturePollInfo[]
}

export interface CourseDetailsPatch {
  appversion?: AppVersion
  features?: string[]
}

export interface PollPatch {
  id: string
  name?: string
  note?: string
  parentid?: string
  multi?: boolean
}

export interface PollRemovePatch {
  id: string
  parentid?: string
}

export interface AppletPatch {
  id: string
  presentToStudents: boolean
}

export interface NotebookPatch {
  id: string
  name?: string
  note?: string
  presentDownload?: NotebookDownloadMode
  applets?: AppletPatch[]
}

export interface LectureDetailsPatch {
  date?: Date | string
  polls?: PollPatch
  removepolls?: PollRemovePatch
  ipynbs?: NotebookPatch
  removeipynb?: { id: string }
  editDisplaynames?: string[]
}

export type LectureCopyTarget =
  'all' | 'pictures' | 'polls' | 'ipynbs' | 'lecture'

export interface LectureCopyRequest {
  fromuuid: string
  what: LectureCopyTarget
}

export interface LectureSummary {
  uuid: string
  title?: string
  coursetitle?: string
  date?: string
  lms: {
    course_id?: string
  }
}

export interface CloudRouterDetail {
  url: string
  isPrimary: boolean | string | undefined
  region: string
  numClients: number
  maxClients: number
  numLocalClients: number
  numRemoteClients: number
  numRouterClients: number
  primaryLectureNum: number
}

export interface CloudLectureDetail {
  uuid: string
  numberOfNotescreens: number
  numberOfIdents: number
  title?: string
  coursetitle?: string
}

export interface CloudStatusResponse extends ApiErrorResponse {
  routerDetails?: CloudRouterDetail[]
  lectureDetails?: CloudLectureDetail[]
}

export interface PrivacyConfig {
  dataProcessingAgreementURL?: string
  dataProcessingAgreementLabel?: string
  imprintURL?: string
  imprintLabel?: string
}
