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

// Shared Worker <-> Main-Thread and MessagePort protocols for SocketWorker & SocketInterface.

import type { IncomingKeyObject } from '@fails-components/avkeystore'
import type { NetCommands } from '@fails-components/data'
import type {
  LecturePictureInfo,
  LecturePollInfo
} from '@fails-components/data/app-api-types'
import type {
  AVOfferEmitPayload,
  CastVoteAckResponse,
  CastVoteRequest,
  CreateNotepadAckResponse,
  CreateScreenAckResponse,
  FoGPayload,
  GetRoutingRequest,
  GetTransportInfoRequest,
  ReloadBoardPayload,
  ServerToClientEvents,
  SocketAppletInfo,
  SocketIpynbInfo,
  SocketPurpose,
  SocketTokenPayload,
  UploadPictureAckResponse
} from '@fails-components/data/socket-api-types'

export type ForwardedListenEvent =
  keyof ServerToClientEvents | 'connect' | 'disconnect'

export type SimpleEmitEvent =
  | 'createchannel'
  | 'removechannel'
  | 'addnotescreentochannel'
  | 'updatesizes'
  | 'avoffer'
  | 'allowvideoquestion'
  | 'closevideoquestion'
  | 'chatquestion'
  | 'startPoll'
  | 'finishPoll'
  | 'switchAppMaster'

export interface ClientIdentitySummary {
  displayname: string
  userhash: string
  purpose: SocketPurpose
  lastaccess: number
}

export type SocketWorkerIncomingMessage =
  | { task: 'on'; command: ForwardedListenEvent }
  | { task: 'sendToken'; token: string | null }
  | { task: 'boardchannel'; pipe: MessagePort }
  | { task: 'avchannel'; pipe: MessagePort }
  | { task: 'connectNotepad' }
  | { task: 'connectScreen' }
  | { task: 'connectNotes' }
  | { task: 'disconnect' }
  | { task: 'createScreen' }
  | { task: 'createNotepad' }
  | { task: 'getAvailablePicts' }
  | { task: 'getAvailableIpynbs' }
  | {
      task: 'uploadPicture'
      name: string
      picture: ArrayBuffer
      thumbnail: ArrayBuffer
      type: string
    }
  | { task: 'getPolls' }
  | { task: 'castVote'; data: CastVoteRequest }
  | { task: 'simpleEmit'; command: SimpleEmitEvent; data?: unknown }

export type SocketWorkerOutgoingMessage =
  | { task: 'on'; command: ForwardedListenEvent; data: unknown }
  | {
      task: 'servererror'
      code: number | string | null
      message: string
      type: string | null
    }
  | { task: 'setReloading'; reloading: boolean }
  | { task: 'setExpiredToken'; expiredToken: boolean }
  | { task: 'createScreen'; data: CreateScreenAckResponse }
  | { task: 'createNotepad'; data: CreateNotepadAckResponse }
  | { task: 'getAvailablePicts'; data: LecturePictureInfo[] | undefined }
  | { task: 'getAvailableIpynbs'; data: SocketIpynbInfo[] | undefined }
  | { task: 'uploadPicture'; data: UploadPictureAckResponse }
  | { task: 'getPolls'; data: LecturePollInfo[] | undefined }
  | { task: 'castVote'; data: CastVoteAckResponse }
  | {
      task: 'setToken'
      token: string | undefined
      decodedToken: SocketTokenPayload | undefined
    }
  | { task: 'setUserhash'; userhash: string }
  | { task: 'idinform'; id: string | undefined }
  | {
      task: 'informIdentities'
      idents: ClientIdentitySummary[]
      masterdigest: string | null
    }
  | { task: 'keychange'; keyobject: IncomingKeyObject }
  | { task: 'keyreset' }

export type BlackboardToSocketMessage =
  | { command: 'drawcommand'; data: NetCommands }
  | { command: 'FoG'; data: FoGPayload }

export type SocketToBlackboardMessage =
  | { type: 'replaceData'; data: ReloadBoardPayload }
  | { type: 'receiveData'; data: NetCommands }
  | {
      type: 'receivePictInfo'
      data: {
        uuid: string
        url: string
        urlthumb: string
        mimetype: string
      }
    }
  | {
      type: 'receiveIpynbInfo'
      data: {
        name: string
        filename?: string
        note?: string
        id: string
        mimetype: string
        sha: string
        url: string
        appletMaster?: boolean
        applets?: SocketAppletInfo[]
      }
    }
  | { type: 'switchAppMaster'; data: { appletMaster: boolean } }
  | { type: 'receiveFoG'; data: FoGPayload }

export type AVToSocketMessage =
  | { command: 'gettransportinfo'; data?: GetTransportInfoRequest }
  | {
      command: 'getrouting'
      data: GetRoutingRequest
      webworkid: number
      queryid: number
    }
  | { command: 'avoffer'; data: AVOfferEmitPayload }
