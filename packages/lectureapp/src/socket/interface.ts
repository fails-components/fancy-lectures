/* global Transferable */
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
import { KeyStore } from '@fails-components/avkeystore'
import type {
  LecturePictureInfo,
  LecturePollInfo
} from '@fails-components/data/app-api-types'
import type {
  CastVoteAckResponse,
  CastVoteRequest,
  ClientToServerEvents,
  CreateNotepadAckResponse,
  CreateScreenAckResponse,
  ServerToClientEvents,
  SocketIpynbInfo,
  SocketTokenPayload,
  UploadPictureAckResponse
} from '@fails-components/data/socket-api-types'
import type {
  ClientIdentitySummary,
  ForwardedListenEvent,
  SimpleEmitEvent,
  SocketWorkerIncomingMessage,
  SocketWorkerOutgoingMessage
} from './protocol.ts'

export type ServerErrorCallback = (
  code: number | string | null,
  message: string,
  type: string | null
) => void

export type ReloadingCallback = (reloading: boolean) => void

export type ExpiredTokenCallback = (expiredToken: boolean) => void

export interface InformIdentitiesPayload {
  idents: ClientIdentitySummary[]
  masterdigest: string | null
}

export type InformIdentsCallback = (data: InformIdentitiesPayload) => void

export type ForwardedListenPayloadMap = {
  [
    EventName in keyof ServerToClientEvents
  ]: ServerToClientEvents[EventName] extends (data: infer EventPayload) => void
    ? EventPayload
    : undefined
} & {
  connect: undefined
  disconnect: string | undefined
}

export type ForwardedListenHandler<EventName extends ForwardedListenEvent> = (
  data: ForwardedListenPayloadMap[EventName]
) => void | Promise<void>

export class SocketInterface {
  private static worker: Worker = new Worker(
    new URL('./worker.ts', import.meta.url),
    {
      type: 'module'
    }
  )

  private static interf: SocketInterface | null = null

  private servererrorhandler: ServerErrorCallback | null = null
  private informIdentshandler: InformIdentsCallback | null = null
  private reloadingHandler: ReloadingCallback | null = null
  private expiredTokenHandler: ExpiredTokenCallback | null = null

  private decodedtoken: SocketTokenPayload | undefined = undefined
  private userhash: string | undefined = undefined
  private networkUserhash: string | undefined = undefined
  private socketId: string | undefined = undefined

  private createScreenReq: PromiseWithResolvers<CreateScreenAckResponse>[] = []
  private createNotepadReq: PromiseWithResolvers<CreateNotepadAckResponse>[] =
    []

  private getAvailablePictsReq: PromiseWithResolvers<
    LecturePictureInfo[] | undefined
  >[] = []

  private getAvailableIpynbsReq: PromiseWithResolvers<
    SocketIpynbInfo[] | undefined
  >[] = []

  private uploadPictureReq: Map<
    string,
    PromiseWithResolvers<UploadPictureAckResponse>[]
  > = new Map()

  private getPollsReq: PromiseWithResolvers<LecturePollInfo[] | undefined>[] =
    []

  private castVoteReq: PromiseWithResolvers<CastVoteAckResponse>[] = []

  private handlers: Map<
    ForwardedListenEvent,
    (data: unknown) => void | Promise<void>
  > = new Map()

  private constructor() {
    this.onMessage = this.onMessage.bind(this)
    this.onError = this.onError.bind(this)
    this.onMessageError = this.onMessageError.bind(this)
  }

  get id(): string | undefined {
    return this.socketId
  }

  setInitialDecodedToken(decodedToken: SocketTokenPayload | undefined): void {
    this.decodedtoken = decodedToken
  }

  static createSocketInterface(): SocketInterface {
    if (SocketInterface.interf !== null) return SocketInterface.interf
    const interf = (SocketInterface.interf = new SocketInterface())
    SocketInterface.worker.addEventListener('message', interf.onMessage)
    SocketInterface.worker.addEventListener('error', interf.onError)
    SocketInterface.worker.addEventListener(
      'messageerror',
      interf.onMessageError
    )
    return SocketInterface.interf
  }

  static getInterface(): SocketInterface {
    if (SocketInterface.interf === null) {
      throw new Error('SocketInterface not initialized')
    }
    return SocketInterface.interf
  }

  private postToWorker(
    message: SocketWorkerIncomingMessage,
    transfer?: Transferable[]
  ): void {
    if (transfer) {
      SocketInterface.worker.postMessage(message, transfer)
    } else {
      SocketInterface.worker.postMessage(message)
    }
  }

  private onMessage(event: MessageEvent<SocketWorkerOutgoingMessage>): void {
    const msg = event.data
    switch (msg.task) {
      case 'on': {
        const handler = this.handlers.get(msg.command)
        if (handler) {
          void handler(msg.data)
        } else {
          throw new Error('Unknown Command: ' + msg.command)
        }
        break
      }
      case 'servererror': {
        console.log('servererror ', msg.code, msg.message, msg.type)
        if (this.servererrorhandler) {
          this.servererrorhandler(msg.code, msg.message, msg.type)
        }
        break
      }
      case 'setReloading':
        if (this.reloadingHandler) this.reloadingHandler(msg.reloading)
        break
      case 'setExpiredToken':
        if (this.expiredTokenHandler) this.expiredTokenHandler(msg.expiredToken)
        break
      case 'createScreen': {
        const pending = this.createScreenReq.shift()
        if (!pending) throw new Error('createScreen without request')
        pending.resolve(msg.data)
        break
      }
      case 'createNotepad': {
        const pending = this.createNotepadReq.shift()
        if (!pending) throw new Error('createNotepad without request')
        pending.resolve(msg.data)
        break
      }
      case 'getAvailablePicts': {
        const pending = this.getAvailablePictsReq.shift()
        if (!pending) throw new Error('getAvailablePicts without request')
        pending.resolve(msg.data)
        break
      }
      case 'getAvailableIpynbs': {
        const pending = this.getAvailableIpynbsReq.shift()
        if (!pending) throw new Error('getAvailableIpynbs without request')
        pending.resolve(msg.data)
        break
      }
      case 'uploadPicture': {
        const queue = this.uploadPictureReq.get(msg.data.name)
        const pending = queue?.shift()
        if (!pending) throw new Error('uploadPicture without request')
        if (msg.data.error) {
          pending.reject(
            msg.data.error instanceof Error
              ? msg.data.error
              : new Error(String(msg.data.error))
          )
        } else {
          pending.resolve(msg.data)
        }
        if (queue && queue.length === 0) {
          this.uploadPictureReq.delete(msg.data.name)
        }
        break
      }
      case 'getPolls': {
        const pending = this.getPollsReq.shift()
        if (!pending) throw new Error('getPolls without request')
        pending.resolve(msg.data)
        break
      }
      case 'castVote': {
        const pending = this.castVoteReq.shift()
        if (!pending) throw new Error('castVote without request')
        pending.resolve(msg.data)
        break
      }
      case 'setToken':
        if (msg.token) sessionStorage.setItem('failstoken', msg.token)
        this.decodedtoken = msg.decodedToken
        void this.updateUserHash()
        break
      case 'setUserhash': // Note this is a network userhash, and not a device userhash
        this.networkUserhash = msg.userhash
        break
      case 'idinform':
        if (msg.id) this.socketId = msg.id
        break
      case 'informIdentities':
        if (msg.idents && this.informIdentshandler) {
          this.informIdentshandler({
            idents: msg.idents,
            masterdigest: msg.masterdigest
          })
        }
        break
      case 'keychange': {
        const keyobj = msg.keyobject
        KeyStore.getKeyStore().incomingKey(keyobj)
        break
      }
      case 'keyreset':
        KeyStore.getKeyStore().reset()
        break
      default:
        console.log('unhandled onMessage', event)
        break
    }
  }

  decodedToken(): SocketTokenPayload | undefined {
    return this.decodedtoken
  }

  private async updateUserHash(): Promise<void> {
    try {
      const useruuid = this.decodedtoken?.user?.useruuid
      if (!useruuid) return // no user uuid
      // now we need unique identifier of the device
      let deviceuuid = localStorage.getItem('failsdeviceuuid')
      if (!deviceuuid) {
        deviceuuid = globalThis.crypto.randomUUID()
        localStorage.setItem('failsdeviceuuid', deviceuuid)
      }
      const data = new TextEncoder().encode(useruuid + ':' + deviceuuid)
      this.userhash = btoa(
        String.fromCharCode(
          ...new Uint8Array(await crypto.subtle.digest('SHA-256', data))
        )
      )
    } catch (error) {
      console.log('Problem updateUserHash', error)
    }
  }

  getUserHash(): string | undefined {
    return this.userhash
  }

  getNetworkUserHash(): string | undefined {
    return this.networkUserhash
  }

  private onMessageError(event: MessageEvent): void {
    console.error('SocketInterface worker messageerror:', event)
  }

  private onError(event: ErrorEvent): void {
    console.error('SocketInterface worker error:', event)
  }

  on<EventName extends ForwardedListenEvent>(
    command: EventName,
    handler: ForwardedListenHandler<EventName>
  ): void {
    this.handlers.set(
      command,
      handler as (data: unknown) => void | Promise<void>
    )

    this.postToWorker({
      task: 'on',
      command
    })
  }

  setServerErrorHandler(handler: ServerErrorCallback | null): void {
    this.servererrorhandler = handler
  }

  setInformIdentsHandler(handler: InformIdentsCallback | null): void {
    this.informIdentshandler = handler
  }

  setReloadingHandler(handler: ReloadingCallback | null): void {
    this.reloadingHandler = handler
  }

  setExpiredTokenHandler(handler: ExpiredTokenCallback | null): void {
    this.expiredTokenHandler = handler
  }

  setBoardChannel(bc: MessagePort): void {
    this.postToWorker(
      {
        task: 'boardchannel',
        pipe: bc
      },
      [bc]
    )
  }

  setAVChannel(av: MessagePort): void {
    this.postToWorker(
      {
        task: 'avchannel',
        pipe: av
      },
      [av]
    )
  }

  createScreen(): Promise<CreateScreenAckResponse> {
    const deferred = Promise.withResolvers<CreateScreenAckResponse>()
    this.createScreenReq.push(deferred)
    this.postToWorker({
      task: 'createScreen'
    })
    return deferred.promise
  }

  createNotepad(): Promise<CreateNotepadAckResponse> {
    const deferred = Promise.withResolvers<CreateNotepadAckResponse>()
    this.createNotepadReq.push(deferred)
    this.postToWorker({
      task: 'createNotepad'
    })
    return deferred.promise
  }

  getAvailablePicts(): Promise<LecturePictureInfo[] | undefined> {
    const deferred = Promise.withResolvers<LecturePictureInfo[] | undefined>()
    this.getAvailablePictsReq.push(deferred)
    this.postToWorker({
      task: 'getAvailablePicts'
    })
    return deferred.promise
  }

  getAvailableIpynbs(): Promise<SocketIpynbInfo[] | undefined> {
    const deferred = Promise.withResolvers<SocketIpynbInfo[] | undefined>()
    this.getAvailableIpynbsReq.push(deferred)
    this.postToWorker({
      task: 'getAvailableIpynbs'
    })
    return deferred.promise
  }

  async uploadPicture(
    name: string,
    picture: Blob,
    thumbnail: Blob
  ): Promise<UploadPictureAckResponse> {
    if (!name) throw new Error('No name passed to upload picture')
    const pictbuffer = await picture.arrayBuffer()
    const thumbbuffer = await thumbnail.arrayBuffer()
    const deferred = Promise.withResolvers<UploadPictureAckResponse>()
    let queue = this.uploadPictureReq.get(name)
    if (!queue) {
      queue = []
      this.uploadPictureReq.set(name, queue)
    }
    queue.push(deferred)
    this.postToWorker(
      {
        task: 'uploadPicture',
        name,
        picture: pictbuffer,
        thumbnail: thumbbuffer,
        type: picture.type
      },
      [pictbuffer, thumbbuffer]
    )
    return deferred.promise
  }

  getPolls(): Promise<LecturePollInfo[] | undefined> {
    const deferred = Promise.withResolvers<LecturePollInfo[] | undefined>()
    this.getPollsReq.push(deferred)
    this.postToWorker({
      task: 'getPolls'
    })
    return deferred.promise
  }

  castVote(data: CastVoteRequest): Promise<CastVoteAckResponse> {
    const deferred = Promise.withResolvers<CastVoteAckResponse>()
    this.castVoteReq.push(deferred)
    this.postToWorker({
      task: 'castVote',
      data
    })
    return deferred.promise
  }

  simpleEmit<EventName extends SimpleEmitEvent>(
    command: EventName,
    ...args: Parameters<ClientToServerEvents[EventName]>
  ): void {
    this.postToWorker({
      task: 'simpleEmit',
      command,
      data: args[0]
    })
  }

  connectNotepad(): void {
    this.sendToken()
    this.postToWorker({
      task: 'connectNotepad'
    })
  }

  connectScreen(): void {
    this.sendToken()
    this.postToWorker({
      task: 'connectScreen'
    })
  }

  connectNotes(): void {
    this.sendToken()
    this.postToWorker({
      task: 'connectNotes'
    })
  }

  disconnect(): void {
    this.postToWorker({
      task: 'disconnect'
    })
  }

  private sendToken(): void {
    console.log('sendtoken', sessionStorage.getItem('failstoken'))
    this.postToWorker({
      task: 'sendToken',
      token: sessionStorage.getItem('failstoken')
    })
  }
}
