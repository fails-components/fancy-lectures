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

// Socket.IO wire DTOs shared between @fails-components/lectureapp and server handlers.

import type {
  AppVersion,
  LectureAppletInfo,
  LecturePictureInfo,
  LecturePollInfo
} from './app-api-types.ts'
import type { NetCommands } from './data.ts'

export type SocketPurpose = 'notepad' | 'screen' | 'notes' | 'lecture'

export interface SocketTokenPayload {
  iss?: string
  sub?: string
  aud?: string[] | string
  exp?: number
  nbf?: number
  iat?: number
  jti?: string
  purpose: SocketPurpose
  lectureuuid: string
  notescreenuuid?: string
  notepadhandler?: string
  noteshandler?: string
  appversion: AppVersion
  features: string[]
  name: string
  maxrenew: number
  color?: string
  user?: {
    useruuid?: string
    displayname?: string
  }
}

export interface WireJsonWebKey {
  alg?: string
  crv?: string
  d?: string
  dp?: string
  dq?: string
  e?: string
  ext?: boolean
  k?: string
  key_ops?: string[]
  kty?: string
  n?: string
  oth?: { d?: string; r?: string; t?: string }[]
  p?: string
  q?: string
  qi?: string
  use?: string
  x?: string
  y?: string
}

export interface WireCryptoIdentity {
  signKey: WireJsonWebKey
  cryptKey: WireJsonWebKey
  displayname: string
  userhash: string
  purpose: SocketPurpose
  lastaccess: string | number
}

export interface KeyInfoPayload {
  cryptKey: WireJsonWebKey
  signKey: WireJsonWebKey
}

export interface SendKeyPayload {
  message: Uint8Array | ArrayBuffer
  signature: ArrayBuffer | Uint8Array
  dest: string
  purpose: SocketPurpose
}

export interface ReceiveKeyPayload {
  message: Uint8Array | ArrayBuffer
  signature: ArrayBuffer | Uint8Array
  id: string
}

export interface ReloadBoardPayload {
  number?: string
  data?: ArrayBuffer | Uint8Array | null
  last: boolean
}

export type SocketAppletInfo = Pick<LectureAppletInfo, 'appid' | 'appname'>

export interface SocketIpynbInfo {
  id: string
  name: string
  filename?: string
  note?: string
  mimetype: string
  sha: string
  url: string
  applets?: SocketAppletInfo[]
}

export interface IpynbInfoPayload {
  ipynbs?: SocketIpynbInfo[]
  appletMaster?: string
}

export interface FoGPayload {
  x: number | null
  y: number | null
  clientid: string
}

export interface BgPdfInfoPayload {
  bgpdfurl?: string
  none?: boolean
}

export interface LectureDetailPayload {
  title?: string
  coursetitle?: string
  instructors?: string[]
  date?: string | Date
}

export interface NoteScreenInfo {
  name: string | null
  purpose: string | null
  channel: string | null
  active: string | null
  lastaccess: string | null
  uuid: string
}

export interface ChannelNoteScreenInfo extends NoteScreenInfo {
  scrollheight: string | null
}

export interface ChannelInfoEntry {
  channeluuid: string
  notescreens: ChannelNoteScreenInfo[]
  type: 'notebooks' | 'screenshare' | string | null
}

export interface ChannelInfoPayload {
  channelinfo: ChannelInfoEntry[]
  casttoscreens: string | null
  backgroundbw: string | null
  showscreennumber: string | null
}

export interface PresInfoPayload {
  casttoscreens: string
  backgroundbw: string
  showscreennumber: string
}

export interface UpdateSizesPayload {
  scrollheight: number
  casttoscreens?: boolean
  backgroundbw?: boolean
  showscreennumber?: boolean
}

export type AVOfferType = 'video' | 'audio' | 'screen'

export interface AVOfferPayload {
  id: string
  type: AVOfferType
  db?: number
  miScChg?: boolean
  channelid?: string
}

export interface AVOfferEmitPayload {
  type: AVOfferType
  db?: number
  miScChg?: boolean
}

export interface AVOfferListItem {
  type: string
  id: string
  time: string
  db?: number
  miScChg?: boolean
  channelid?: string
}

export interface VQOfferPayload {
  id: string
  type: 'video' | 'audio'
  db?: number
}

export interface VideoQuestionPayload {
  id: string
  displayname: string
  userhash: string
}

export interface AVTransportInfoResponse {
  error?: string
  url?: string
  wsurl?: string
  spki?: string
  token?: string
}

export interface RoutingTicketWire {
  aeskey: ArrayBuffer
  payload: ArrayBuffer
  iv: Uint8Array<ArrayBuffer>
}

export interface GetRoutingRequest {
  id: string
  dir: 'in' | 'out'
}

export type GetRoutingResponse =
  | { error: string; notfound?: undefined; tickets?: undefined }
  | { notfound: string; error?: undefined; tickets?: undefined }
  | { tickets: RoutingTicketWire[]; error?: undefined; notfound?: undefined }

export interface GetTransportInfoRequest {
  geopos?: { longitude: number; latitude: number }
}

export interface ChatQuestionEmitPayload {
  text: string
  encData?: ArrayBuffer
  keyindex?: number
  iv?: Uint8Array
  videoquestion?: boolean
  resend?: boolean
  showSendername?: boolean
}

export interface ChatQuestionIncomingPayload {
  displayname?: string
  text: string
  encData?: ArrayBuffer
  keyindex?: number
  iv?: Uint8Array
  videoquestion?: { id: string }
  userhash?: string
  resend?: boolean
  showSendername?: boolean
}

export interface StartPollEmitPayload {
  poll: LecturePollInfo
  limited: boolean
  participants?: string[]
}

export interface StartPollIncomingPayload extends LecturePollInfo {
  participants?: string[]
  canVote?: boolean
}

export interface PollResultEntry {
  id: string
  name: string
  data: number
}

export interface FinishPollEmitPayload {
  pollid: string
  result: PollResultEntry[]
}

export interface FinishPollIncomingPayload {
  id: string
  result: PollResultEntry[]
  participants?: string[]
}

export interface CastVoteRequest {
  pollid: string
  selection: string | string[]
}

export interface CastVoteAckResponse {
  ballot?: string
  error?: string
}

export interface CastVoteIncomingPayload {
  ballotid: string
  vote: string | string[]
  pollid: string
}

export interface CreateScreenAckResponse {
  token: string
  screenurl?: string
}

export interface CreateNotepadAckResponse {
  token: string
  notepadurl?: string
}

export interface UploadPictureAckResponse {
  name: string
  sha?: string
  tsha?: string
  error?: string | Error
}

export interface GetKeyNumAckResponse {
  keynum?: number
  error?: unknown
}

export interface SocketServerErrorPayload {
  code: number | string | null
  message: string
  type: string | null
}

export interface SocketUnauthorizedPayload {
  data: {
    type?: string
    code?: string
  }
}

export interface ServerToClientEvents {
  // Auth & Identity
  authtoken: (data: { token?: string }) => void
  userhash: (userhash: string) => void
  identUpdate: (data: { id: string; identity: WireCryptoIdentity }) => void
  identValidity: (data: { id: string; lastaccess: string | number }) => void
  identDelete: (data: { id: string }) => void
  identList: (data: Record<string, WireCryptoIdentity>) => void

  // Keymaster / E2E Keys
  keymasterQuery: () => void
  keymasterQueryResponse: (data: { keymaster: boolean }) => void
  receiveKey: (data: ReceiveKeyPayload) => void

  // Board & Assets
  reloadBoard: (data: ReloadBoardPayload) => void
  drawcommand: (data: NetCommands) => void
  pictureinfo: (data: LecturePictureInfo[]) => void
  ipynbinfo: (data: IpynbInfoPayload) => void
  switchAppMaster: (data: { appletMaster: string }) => void
  FoG: (data: FoGPayload) => void
  bgpdfinfo: (data: BgPdfInfoPayload) => void
  lecturedetail: (data: LectureDetailPayload) => void

  // Screens & Channels
  availscreens: (data: { screens: NoteScreenInfo[] | null }) => void
  presinfo: (data: PresInfoPayload | null) => void
  channelinfo: (data: ChannelInfoPayload | null) => void

  // AV & Video Questions
  avoffer: (data: AVOfferPayload) => void
  avofferList: (data: { offers: AVOfferListItem[] }) => void
  vqoffer: (data: VQOfferPayload) => void
  videoquestion: (data: VideoQuestionPayload) => void
  closevideoquestion: (data: { id: string }) => void
  videoquestionList: (data: { vquestions: VideoQuestionPayload[] }) => void

  // Chat & Polls
  chatquestion: (data: ChatQuestionIncomingPayload) => void
  startPoll: (data: StartPollIncomingPayload) => void
  finishPoll: (data: FinishPollIncomingPayload) => void
  castvote: (data: CastVoteIncomingPayload) => void

  // Errors (legacy / custom)
  error: (data: SocketServerErrorPayload) => void
  unauthorized: (error: SocketUnauthorizedPayload) => void

  // Legacy / unused server events still registered by UI
  notepadscreens: (data: { screens: NoteScreenInfo[] }) => void
}

export interface ClientToServerEvents {
  // Auth & Crypto
  reauthor: (data?: Record<string, never>) => void
  keyInfo: (data: KeyInfoPayload) => void
  keymasterQuery: () => void
  keymasterQueryResponse: (data: {
    keyMaster: boolean
    bidding: number
  }) => void
  getKeyNum: (callback: (data: GetKeyNumAckResponse) => void) => void
  sendKey: (data: SendKeyPayload) => void

  // Board & Assets
  sendboards: (data?: Record<string, never>) => void
  drawcommand: (data: NetCommands) => void
  FoG: (data: FoGPayload) => void
  switchAppMaster: () => void

  // RPC with ack callbacks
  createscreen: (callback: (ret: CreateScreenAckResponse) => void) => void
  createnotepad: (callback: (ret: CreateNotepadAckResponse) => void) => void
  getAvailablePicts: (
    callback: (ret: LecturePictureInfo[] | undefined) => void
  ) => void
  getAvailableIpynbs: (
    callback: (ret: SocketIpynbInfo[] | undefined) => void
  ) => void
  uploadPicture: (
    name: string,
    type: string,
    picture: ArrayBuffer | Uint8Array,
    thumbnail: ArrayBuffer | Uint8Array,
    callback: (ret: UploadPictureAckResponse) => void
  ) => void
  getPolls: (callback: (ret: LecturePollInfo[] | undefined) => void) => void
  castvote: (
    data: CastVoteRequest,
    callback: (ret: CastVoteAckResponse) => void
  ) => void

  // AV RPC with timeout acks
  gettransportinfo: (
    data: GetTransportInfoRequest | undefined,
    callback: (data: AVTransportInfoResponse) => void
  ) => void
  getrouting: (
    data: GetRoutingRequest,
    callback: (data: GetRoutingResponse) => void
  ) => void

  // Screens, Channels, AV, Chat, Polls (via simpleEmit)
  createchannel: () => void
  removechannel: (data: { channeluuid: string }) => void
  addnotescreentochannel: (data: {
    channeluuid: string
    notescreenuuid: string
  }) => void
  updatesizes: (data: UpdateSizesPayload) => void
  avoffer: (data: AVOfferEmitPayload) => void
  allowvideoquestion: (data: VideoQuestionPayload) => void
  closevideoquestion: (data?: { id: string }) => void
  chatquestion: (data: ChatQuestionEmitPayload) => void
  startPoll: (data: StartPollEmitPayload) => void
  finishPoll: (data: FinishPollEmitPayload) => void
}

export type AuthPurpose = 'lecture' | 'screen' | 'notes'

export interface AuthRequestPayload {
  id: string
  purpose: AuthPurpose
}

export interface AuthRequestEmitPayload {
  reqs: AuthRequestPayload[]
}

export interface ReqProcessedEntry {
  id: string
  purpose: AuthPurpose
  token: string
}

export interface AuthServerToClientEvents {
  reqprocessed: (data: ReqProcessedEntry[]) => void
  error: (data?: unknown) => void
}

export interface AuthClientToServerEvents {
  request: (
    data: AuthRequestEmitPayload,
    callback: (code: string) => void
  ) => void
}
