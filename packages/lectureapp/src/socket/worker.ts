/* global JsonWebKey, CryptoKeyPair, Transferable */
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
import { io, type Socket } from 'socket.io-client'
import jwtDecode from 'jwt-decode'
import {
  serialize as BSONserialize,
  deserialize as BSONdeserialize,
  type Binary
} from 'bson'
import type { IncomingKeyObject } from '@fails-components/avkeystore'
import type {
  ClientToServerEvents,
  ServerToClientEvents,
  SocketPurpose,
  SocketTokenPayload,
  WireCryptoIdentity
} from '@fails-components/data/socket-api-types'
import type {
  AVToSocketMessage,
  BlackboardToSocketMessage,
  SocketToBlackboardMessage,
  SocketWorkerIncomingMessage,
  SocketWorkerOutgoingMessage
} from './protocol.ts'

interface SocketWorkerGlobalScope {
  postMessage(message: SocketWorkerOutgoingMessage): void
  addEventListener(
    type: 'message',
    listener: (event: MessageEvent<SocketWorkerIncomingMessage>) => void
  ): void
  readonly location: Location
  readonly crypto: Crypto
}

const workerSelf = globalThis as unknown as SocketWorkerGlobalScope

interface StoredCryptoIdentity {
  signKey: CryptoKey
  cryptKey: CryptoKey
  purpose: SocketPurpose
  lastaccess?: number
  displayname: string
  userhash: string
  myself: boolean
}

interface StoredCryptoIdentityWithId extends StoredCryptoIdentity {
  id: string
}

interface ExportedKeyPayload {
  exptime?: number
  keyRec: ArrayBuffer
  keyE2E: ArrayBuffer
  keynum: number
}

interface ExportedRecKeyPayload {
  exptime?: number
  keyRec: ArrayBuffer
  id: string | undefined
  keynum: number
}

interface WorkerKeyObject {
  exptime?: number
  keynum?: number
  keyRec?: CryptoKey
  keyE2E?: CryptoKey
  digest?: ArrayBuffer
  id?: string
  sendKO?: ExportedKeyPayload
  sendKOforRec?: ExportedRecKeyPayload
}

interface WireKeyMessage {
  exptime?: number
  keyRec?: Uint8Array
  keyE2E?: Uint8Array
  id?: string
  keynum?: number
  dest: string
  verifyKey: JsonWebKey
}

interface DeserializedKeyMessage {
  exptime?: number
  keyRec?: Binary
  keyE2E?: Binary
  id?: string
  keynum?: number
  dest?: string
  verifyKey?: JsonWebKey
}

type FailsSocket = Socket<ServerToClientEvents, ClientToServerEvents>

class SocketWorker {
  private socket: FailsSocket | null = null
  private blackboard: MessagePort | null = null
  private av: MessagePort | null = null
  private myauthtoken: string | undefined
  private lastdectoken: string | undefined
  private decodedTokenInt: SocketTokenPayload | undefined
  private tokenexpired: boolean | undefined
  private userhash: string | undefined
  private reauthorizeTimeout: ReturnType<typeof setTimeout> | null = null
  private cryptKeyPairProm: Promise<CryptoKeyPair>
  private signKeyPairProm: Promise<CryptoKeyPair>
  private cryptKeyPair: CryptoKeyPair | null = null
  private signKeyPair: CryptoKeyPair | null = null
  private idents: Record<string, StoredCryptoIdentity> = {}
  private keyobject: WorkerKeyObject
  private keymasterBidding: number
  private keymaster = false
  private keymasterQueryTime: number | undefined
  private keymasterGeneratingKeys = false
  private pendingReceiveKeys = new Map<
    string,
    Parameters<ServerToClientEvents['receiveKey']>[0]
  >()

  constructor() {
    this.onMessage = this.onMessage.bind(this)

    this.requestReauthor = this.requestReauthor.bind(this)
    this.getToken = this.getToken.bind(this)
    this.authCB = this.authCB.bind(this)
    this.reauthorizeTimeout = null

    this.handleBlackboard = this.handleBlackboard.bind(this)
    this.handleAV = this.handleAV.bind(this)

    this.periodicStatusCheck = this.periodicStatusCheck.bind(this)

    // key generation
    this.cryptKeyPairProm = crypto.subtle.generateKey(
      {
        name: 'RSA-OAEP',
        modulusLength: 4096,
        publicExponent: new Uint8Array([1, 0, 1]),
        hash: 'SHA-256'
      },
      true,
      ['encrypt', 'decrypt']
    )

    this.signKeyPairProm = crypto.subtle.generateKey(
      {
        name: 'ECDSA',
        namedCurve: 'P-384'
      },
      true,
      ['sign', 'verify']
    )

    this.idents = {}

    this.keyobject = { exptime: Date.now() / 1000 + 7.5 + 5 * Math.random() } // we have 20 seconds for a new key

    const bidarray = new Uint32Array(2)
    crypto.getRandomValues(bidarray)
    this.keymasterBidding = (bidarray[0] & 0xfffff) * 2 ** 32 + bidarray[1]
    setInterval(this.periodicStatusCheck, 1000)
  }

  private async periodicStatusCheck(): Promise<void> {
    const token = this.decodedToken()
    const now = Date.now() / 1000
    let expired = true
    if (token && token.exp && token.exp - now > 0) expired = false

    if (this.tokenexpired !== expired) {
      this.setExpiredToken(expired)
      this.tokenexpired = expired
    }

    const keyobject = this.keyobject
    if (!keyobject || (keyobject.exptime && keyobject.exptime - now < 0)) {
      // keys are not present or expired
      if (
        this.socket &&
        (!this.keymasterQueryTime || this.keymasterQueryTime - now < 0)
      ) {
        this.socket.emit('keymasterQuery') // tells the handlers, to query the keymaster
        this.keymasterQueryTime = now + 20 + 10 * Math.random() // give them 20 seconds to fix this
        this.keymaster = false
      }
    } else if (
      this.socket &&
      this.keymaster &&
      (!keyobject.exptime || keyobject.exptime - now - 60 < 0)
    ) {
      // I am the keymaster and I should regenerate keys
      if (!this.keymasterGeneratingKeys) {
        this.keymasterGeneratingKeys = true
        try {
          await this.generateKeysAndSend()
        } catch (error) {
          console.log('generateKeys failed', error)
        }
        this.keymasterGeneratingKeys = false
      }
    }
  }

  private informUpdatedKeys(): void {
    const { keynum, keyE2E, keyRec, exptime, digest } = this.keyobject
    if (
      keynum === undefined ||
      !keyE2E ||
      !keyRec ||
      exptime === undefined ||
      !digest
    )
      return

    console.log(
      'new keypair',
      keynum,
      'master digest',
      Array.from(new Uint16Array(digest))
        .map((el) => String(el).padStart(6, '0'))
        .join(' ')
    )
    const keyobject: IncomingKeyObject = {
      keynum,
      keyE2E,
      keyRec,
      exptime
    }
    this.av?.postMessage({
      task: 'keychange',
      keyobject
    })
    workerSelf.postMessage({
      task: 'keychange',
      keyobject
    })
    this.informIdentities()
  }

  private informIdentities(): void {
    const nowborder = Date.now() - 5 * 60 * 1000 - 10 * 1000
    const idents = Object.entries(this.idents)
      .map(([key, obj]) => ({ id: key, ...obj }))
      .filter((el) => nowborder - Number(el.lastaccess) < 0)
      .map((el) => ({
        displayname: el.displayname,
        userhash: el.userhash,
        purpose: el.purpose,
        lastaccess: Number(el.lastaccess)
      }))
    console.log('informIdentities peak', this.idents, idents)
    let masterdigest: string | null = null
    if (this.keyobject.digest)
      masterdigest = Array.from(new Uint16Array(this.keyobject.digest))
        .map((el) => String(el).padStart(6, '0'))
        .join(' ')

    workerSelf.postMessage({
      task: 'informIdentities',
      idents,
      masterdigest
    })
  }

  private async sendAndEncrypt(
    el: StoredCryptoIdentityWithId,
    socket: FailsSocket
  ): Promise<void> {
    try {
      const signKeyPair =
        this.signKeyPair ?? (this.signKeyPair = await this.signKeyPairProm)

      const useFullKeyObj =
        el.purpose === 'notes' ||
        el.purpose === 'notepad' ||
        el.purpose === 'lecture' ||
        el.purpose === 'screen'

      const source = useFullKeyObj
        ? this.keyobject.sendKO
        : this.keyobject.sendKOforRec
      if (!source) {
        throw new Error('Send key object not initialized')
      }

      const encKeyRecProm = source.keyRec
        ? globalThis.crypto.subtle.encrypt(
            { name: 'RSA-OAEP' },
            el.cryptKey,
            source.keyRec
          )
        : undefined
      const encKeyE2EProm =
        'keyE2E' in source && source.keyE2E
          ? globalThis.crypto.subtle.encrypt(
              { name: 'RSA-OAEP' },
              el.cryptKey,
              source.keyE2E
            )
          : undefined
      const verifyKeyProm = crypto.subtle.exportKey(
        'jwk',
        signKeyPair.publicKey
      )

      const [encKeyRec, encKeyE2E, verifyKey] = await Promise.all([
        encKeyRecProm,
        encKeyE2EProm,
        verifyKeyProm
      ])

      const wireMessage: WireKeyMessage = {
        exptime: source.exptime,
        keynum: source.keynum,
        ...('id' in source ? { id: source.id } : {}),
        ...(encKeyRec ? { keyRec: new Uint8Array(encKeyRec) } : {}),
        ...(encKeyE2E ? { keyE2E: new Uint8Array(encKeyE2E) } : {}),
        dest: el.id,
        verifyKey
      }

      const serialized = BSONserialize(wireMessage) as Uint8Array<ArrayBuffer>

      const cryptMess = {
        message: serialized,
        signature: await crypto.subtle.sign(
          {
            name: 'ECDSA',
            hash: { name: 'SHA-384' }
          },
          signKeyPair.privateKey,
          serialized
        ),
        dest: el.id,
        purpose: el.purpose
      }
      socket.emit('sendKey', cryptMess)
    } catch (error) {
      console.log('error in send and encrypt', error)
    }
  }

  private async generateSendKeyObjs(): Promise<void> {
    const { exptime, keyRec, keyE2E, keynum } = this.keyobject
    if (!keyRec || !keyE2E || keynum === undefined) return // probably we did not generate our keys yet

    const [exportedKeyRec, exportedKeyE2E] = await Promise.all([
      crypto.subtle.exportKey('raw', keyRec),
      crypto.subtle.exportKey('raw', keyE2E)
    ])

    const sendKO: ExportedKeyPayload = {
      exptime,
      keyRec: exportedKeyRec,
      keyE2E: exportedKeyE2E,
      keynum
    }

    const sendKOforRec: ExportedRecKeyPayload = {
      exptime,
      keyRec: exportedKeyRec,
      id: this.socket?.id,
      keynum
    }

    this.keyobject.sendKO = sendKO
    this.keyobject.sendKOforRec = sendKOforRec
  }

  private async generateKeysAndSend(): Promise<void> {
    try {
      if (!this.keymaster || !this.socket) return // safety sanity
      const socket = this.socket
      const signKeyPair =
        this.signKeyPair ?? (this.signKeyPair = await this.signKeyPairProm)

      const keyE2EProm = crypto.subtle.generateKey(
        {
          name: 'AES-GCM',
          length: 256
        },
        true,
        ['encrypt', 'decrypt']
      )

      const keyRecProm = crypto.subtle.generateKey(
        {
          name: 'AES-GCM',
          length: 256
        },
        true,
        ['encrypt', 'decrypt']
      )

      const exptime = Date.now() / 1000 + 60 * 5

      const keynumProm = new Promise<number>((resolve, reject) => {
        socket.emit('getKeyNum', (data) => {
          if (data.keynum && Number.isInteger(data.keynum)) {
            resolve(data.keynum)
          } else reject(new Error('getKeyNum failed'))
        })
      })

      const pubkeyProm = crypto.subtle.exportKey('raw', signKeyPair.publicKey)

      const [keyE2E, keyRec, keynum, pubkey] = await Promise.all([
        keyE2EProm,
        keyRecProm,
        keynumProm,
        pubkeyProm
      ])
      if (this.socket !== socket || !this.keymaster) return

      const digestProm = crypto.subtle.digest('SHA-256', pubkey)

      this.keyobject = {
        exptime,
        keyRec,
        keyE2E,
        id: socket.id,
        keynum
      }

      await this.generateSendKeyObjs()
      if (this.socket !== socket || !this.keymaster) return

      // ok, now we iterate over all identities and send out the stuff
      const nowborder = Date.now() - 60 * 5 * 1000
      const allprom = Object.keys(this.idents)
        .map((id): StoredCryptoIdentityWithId => ({ id, ...this.idents[id] }))
        .filter((el) => el.id !== socket.id)
        .filter((el) => nowborder - Number(el.lastaccess) < 0)
        .map((el) => this.sendAndEncrypt(el, socket))

      this.keyobject.digest = await digestProm

      await Promise.all(allprom)
      if (this.socket !== socket) return
      this.informUpdatedKeys()
    } catch (error) {
      console.log('generateKeysAndSend failed', error)
    }
  }

  private async connectCrypto(): Promise<void> {
    // setup crypto stuff
    this.cryptKeyPair = await this.cryptKeyPairProm
    this.signKeyPair = await this.signKeyPairProm
    // ok we have the keys, now send the public part to the handler
    const keyinfo = {
      cryptKey: await crypto.subtle.exportKey(
        'jwk',
        this.cryptKeyPair.publicKey
      ),
      signKey: await crypto.subtle.exportKey('jwk', this.signKeyPair.publicKey)
    }
    this.socket?.emit('keyInfo', keyinfo)
  }

  private connectNotepad(): void {
    console.log('socket connect notepad')
    let notepadhandler = this.decodedToken()?.notepadhandler
    if (notepadhandler) {
      if (notepadhandler === '/')
        notepadhandler =
          workerSelf.location.protocol +
          '//' +
          workerSelf.location.hostname +
          (workerSelf.location.port !== ''
            ? ':' + workerSelf.location.port
            : '')

      this.socket = io(notepadhandler + '/notepads', {
        auth: this.authCB /* + sessionStorage.getItem("FailsAuthtoken") */,
        path: '/notepad.io',
        multiplex: false,
        transports: ['websocket']
      }) as FailsSocket
      this.initializeSocketHandlersNotepads()
      this.initializeSocketHandlers()
      console.log('socket connect notepad ready')
    }
  }

  private connectScreen(): void {
    console.log('socket connect screen')
    let notepadhandler = this.decodedToken()?.notepadhandler
    if (notepadhandler) {
      if (notepadhandler === '/')
        notepadhandler =
          workerSelf.location.protocol +
          '//' +
          workerSelf.location.hostname +
          (workerSelf.location.port !== ''
            ? ':' + workerSelf.location.port
            : '')

      this.socket = io(notepadhandler + '/screens', {
        auth: this.authCB /* + sessionStorage.getItem("FailsAuthtoken") */,
        path: '/notepad.io',
        multiplex: false,
        transports: ['websocket']
      }) as FailsSocket
      this.initializeSocketHandlersScreens()
      this.initializeSocketHandlers()
      console.log('socket connect screen ready')
    }
  }

  private connectNotes(): void {
    console.log('socket connect notes')
    let noteshandler = this.decodedToken()?.noteshandler
    if (noteshandler) {
      if (noteshandler === '/')
        noteshandler =
          workerSelf.location.protocol +
          '//' +
          workerSelf.location.hostname +
          (workerSelf.location.port !== ''
            ? ':' + workerSelf.location.port
            : '')

      this.socket = io(noteshandler + '/notes', {
        auth: this.authCB /* + sessionStorage.getItem("FailsAuthtoken") */,
        path: '/notes.io',
        multiplex: false,
        transports: ['websocket']
      }) as FailsSocket

      this.initializeSocketHandlersNotes()
      this.initializeSocketHandlers()
      console.log('socket connect notes ready')
    }
  }

  private postToBlackboard(
    message: SocketToBlackboardMessage,
    transfer?: Transferable[]
  ): void {
    if (!this.blackboard) return
    if (transfer && transfer.length > 0) {
      this.blackboard.postMessage(message, transfer)
    } else {
      this.blackboard.postMessage(message)
    }
  }

  private initializeSocketHandlers(): void {
    if (!this.socket) return
    const socket = this.socket

    socket.removeAllListeners('authtoken')
    socket.on('authtoken', (data) => {
      this.myauthtoken = data.token
      workerSelf.postMessage({
        task: 'setToken',
        token: data.token,
        decodedToken: this.decodedToken()
      })
      console.log('authtoken renewed')
      this.scheduleReauthor() // request renewal
    })

    socket.on('userhash', (userhash) => {
      this.userhash = userhash
      workerSelf.postMessage({
        task: 'setUserhash',
        userhash
      })
    })

    const toIden = async (
      iden: WireCryptoIdentity,
      id: string
    ): Promise<StoredCryptoIdentity> => {
      try {
        const toret: StoredCryptoIdentity = {
          signKey: await crypto.subtle.importKey(
            'jwk',
            iden.signKey,
            {
              name: 'ECDSA',
              namedCurve: 'P-384'
            },
            true,
            ['verify']
          ),
          cryptKey: await crypto.subtle.importKey(
            'jwk',
            iden.cryptKey,
            {
              name: 'RSA-OAEP',
              hash: 'SHA-256'
            },
            true,
            ['encrypt']
          ),
          purpose: iden.purpose,
          lastaccess: Number(iden.lastaccess),
          displayname: iden.displayname,
          userhash: iden.userhash,
          myself: id === socket.id
        }
        return toret
      } catch (error) {
        console.log('Problem in toIdent', iden, error)
        throw error
      }
    }

    socket.removeAllListeners('identUpdate')
    socket.on('identUpdate', async (data) => {
      if (data.id && data.identity) {
        const iden = data.identity
        try {
          const el = await toIden(iden, data.id)
          if (this.socket !== socket) return
          this.idents[data.id] = el

          if (
            this.keymaster &&
            data.id !== socket.id &&
            this.keyobject.keyRec &&
            this.keyobject.keyE2E &&
            this.keyobject.keynum !== undefined
          ) {
            await this.generateSendKeyObjs()
            if (this.socket !== socket) return
            await this.sendAndEncrypt({ ...el, id: data.id }, socket)
          }
          await this.flushPendingReceiveKey(data.id, socket)
          if (this.socket !== socket) return
          this.informIdentities()
        } catch (error) {
          console.log('error identUpdate', error, this.keyobject)
        }
      }
    })

    socket.removeAllListeners('identValidity')
    socket.on('identValidity', (data) => {
      console.log('identValidity', data)
      if (data.id && data.lastaccess) {
        if (this.idents[data.id])
          this.idents[data.id].lastaccess = Number(data.lastaccess)
        else console.log('identValidity for unknown', data.id)
        this.informIdentities()
      }
    })

    socket.removeAllListeners('identDelete')
    socket.on('identDelete', (data) => {
      if (data.id) {
        console.log('identDelete2', this.idents[data.id])
        if (this.idents[data.id]) delete this.idents[data.id].lastaccess
        this.pendingReceiveKeys.delete(data.id)
        this.informIdentities()
      }
    })

    socket.removeAllListeners('identList')
    socket.on('identList', async (data) => {
      const now = Date.now()
      for (const id in data) {
        if (this.socket !== socket) return
        if (
          data[id].signKey &&
          data[id].cryptKey &&
          now - 60 * 5 * 1000 - Number(data[id].lastaccess) < 0
        ) {
          const newid = await toIden(data[id], id)
          if (this.socket !== socket) return
          this.idents[id] = newid
          await this.flushPendingReceiveKey(id, socket)
          // console.log('identList added', id)
        } else {
          delete this.idents[id]
          this.pendingReceiveKeys.delete(id)
        }
        if (this.socket !== socket) return
        this.informIdentities()
      }
    })

    socket.removeAllListeners('keymasterQuery')
    socket.on('keymasterQuery', async () => {
      // ok folks
      console.log('keymasterQuery')
      socket.emit('keymasterQueryResponse', {
        keyMaster: !!this.keymaster, // tell them, that I feel, that I am the keyMaster
        bidding: this.keymasterBidding
      })
      this.keymaster = false // if someone queries the keyMaster property is reset
    })

    socket.removeAllListeners('keymasterQueryResponse')
    socket.on('keymasterQueryResponse', async (data) => {
      console.log('keymasterQueryResponse', data)
      if (data.keymaster) {
        console.log('New keymaster!')
        this.keymaster = true
        delete this.keyobject.exptime // trigger key regeneration asap
      } else {
        console.log('Not keymaster!')
        this.keymaster = false
      }
    })

    socket.removeAllListeners('receiveKey')
    socket.on('receiveKey', async (data) => {
      await this.handleReceiveKey(data, socket)
    })

    // TODO
    socket.removeAllListeners('reloadBoard')
    socket.on('reloadBoard', (data) => {
      // console.log('reloadboard', data, this.noteref)
      this.setReloading(!data.last)
      this.postToBlackboard(
        { type: 'replaceData', data },
        data.data instanceof ArrayBuffer ? [data.data] : []
      )
    })
    socket.removeAllListeners('drawcommand')
    socket.on('drawcommand', (data) => {
      this.postToBlackboard({ type: 'receiveData', data }) // we might get here time codes
    })

    socket.removeAllListeners('pictureinfo')
    socket.on('pictureinfo', (data) => {
      if (this.blackboard) {
        data.forEach((el) => {
          this.postToBlackboard({
            type: 'receivePictInfo',
            data: {
              uuid: el.sha,
              url: el.url,
              urlthumb: el.urlthumb,
              mimetype: el.mimetype
            }
          })
        })
      }
    })

    socket.removeAllListeners('ipynbinfo')
    socket.on('ipynbinfo', (data) => {
      if (this.blackboard) {
        data.ipynbs?.forEach?.((el) => {
          this.postToBlackboard({
            type: 'receiveIpynbInfo',
            data: {
              name: el.name,
              filename: el.filename,
              note: el.note,
              id: el.id,
              mimetype: el.mimetype,
              sha: el.sha,
              url: el.url,
              appletMaster:
                typeof data.appletMaster !== 'undefined'
                  ? data.appletMaster === socket.id
                  : undefined,
              applets: el.applets?.map?.((applet) => ({
                appid: applet.appid,
                appname: applet.appname
              }))
            }
          })
        })
      }
    })
    socket.removeAllListeners('switchAppMaster')
    socket.on('switchAppMaster', (data) => {
      this.postToBlackboard({
        type: 'switchAppMaster',
        data: { appletMaster: data.appletMaster === socket.id }
      })
    })

    socket.on('FoG', (data) => {
      this.postToBlackboard({ type: 'receiveFoG', data })
    })

    socket.removeAllListeners('error')
    socket.on('error', (data) => {
      console.log('Socketio error', data)
      this.servererrorhandler(data.code, data.message, data.type)
      this.setReloading(true)
      if (this.socket) {
        this.socket.disconnect()
      }
    })

    socket.on('unauthorized', (error) => {
      console.log('unauthorized', error)
      if (
        error.data.type === 'UnauthorizedError' ||
        error.data.code === 'invalid_token'
      ) {
        this.servererrorhandler(null, 'unauthorized', null)
        // redirect user to login page perhaps?
        console.log('User token has expired')
      }
    })

    socket.on('connect_error', (err) => {
      console.log('connect error', err.message)
      this.servererrorhandler(null, 'connect error: ' + err.message, null)
      this.setReloading(true)
    })

    // may be also bgpdf info
  }

  private scheduleReauthor(): void {
    if (this.reauthorizeTimeout) {
      clearTimeout(this.reauthorizeTimeout)
      this.reauthorizeTimeout = null
    }
    this.reauthorizeTimeout = setTimeout(this.requestReauthor, 5 * 60 * 1000) // renew every 5 Minutes, a token last 10 minutes
  }

  private requestReauthor(): void {
    if (this.socket) this.socket.emit('reauthor', {})
  }

  private authCB(cb: (data: { token: string | undefined }) => void): void {
    const token = this.getToken()
    cb({ token })
  }

  private decodedToken(): SocketTokenPayload | undefined {
    const curtoken = this.getToken()
    if (curtoken !== this.lastdectoken && curtoken !== undefined) {
      try {
        this.decodedTokenInt = jwtDecode<SocketTokenPayload>(curtoken)
        this.lastdectoken = curtoken
      } catch (error) {
        console.log('curtoken', curtoken)
        console.log('token error', error)
      }
    }

    return this.decodedTokenInt
  }

  private sendId(): void {
    workerSelf.postMessage({ task: 'idinform', id: this.socket?.id })
    this.av?.postMessage({
      task: 'idchange'
    })
  }

  private initializeSocketHandlersNotepads(): void {
    if (!this.socket) return
    const socket = this.socket
    socket.removeAllListeners('connect')
    socket.on('connect', () => {
      setTimeout(() => {
        socket.emit('sendboards', {})
      }, 100)
      this.connectCrypto()
      this.scheduleReauthor()
      this.sendId()
    })
  }

  private initializeSocketHandlersScreens(): void {
    if (!this.socket) return
    const socket = this.socket
    socket.removeAllListeners('connect')
    socket.on('connect', () => {
      this.connectCrypto()
      this.scheduleReauthor()
      this.sendId()
    })
  }

  private initializeSocketHandlersNotes(): void {
    if (!this.socket) return
    const socket = this.socket
    socket.removeAllListeners('connect')
    socket.on('connect', () => {
      this.connectCrypto()
      this.scheduleReauthor()
      this.sendId()
    })
  }

  private async flushPendingReceiveKey(
    id: string,
    socket: FailsSocket
  ): Promise<void> {
    const pendingKey = this.pendingReceiveKeys.get(id)
    if (pendingKey) {
      this.pendingReceiveKeys.delete(id)
      await this.handleReceiveKey(pendingKey, socket)
    }
  }

  private async handleReceiveKey(
    data: Parameters<ServerToClientEvents['receiveKey']>[0],
    socket: FailsSocket
  ): Promise<void> {
    if (!data.message || this.socket !== socket) return
    let message: DeserializedKeyMessage | undefined
    try {
      const cryptKeyPair =
        this.cryptKeyPair ?? (this.cryptKeyPair = await this.cryptKeyPairProm)
      if (this.socket !== socket) return
      const rawMessage =
        data.message instanceof Uint8Array
          ? (data.message as Uint8Array<ArrayBuffer>)
          : new Uint8Array(data.message)
      const rawSignature =
        data.signature instanceof Uint8Array
          ? (data.signature as Uint8Array<ArrayBuffer>)
          : data.signature

      message = BSONdeserialize(rawMessage) as DeserializedKeyMessage
      if (message.id === socket.id) {
        console.log('Receiving own key, bad things happening')
        return
      }
      if (socket.id !== message.dest) throw new Error('destination forged')

      // Resolve verification key and verify signature before decrypting
      let verikey: CryptoKey | null = null

      if (data.id && this.idents[data.id]) {
        verikey = this.idents[data.id].signKey
      }
      if (!verikey) {
        if (message.verifyKey && this.decodedToken()?.purpose !== 'lecture') {
          verikey = await crypto.subtle.importKey(
            'jwk',
            message.verifyKey,
            {
              name: 'ECDSA',
              namedCurve: 'P-384'
            },
            true,
            ['verify']
          )
        } else if (this.decodedToken()?.purpose === 'lecture' && data.id) {
          if (
            !this.pendingReceiveKeys.has(data.id) &&
            this.pendingReceiveKeys.size >= 32
          ) {
            const oldestId = this.pendingReceiveKeys.keys().next().value
            if (oldestId !== undefined) {
              this.pendingReceiveKeys.delete(oldestId)
            }
          }
          this.pendingReceiveKeys.set(data.id, data)
          return
        } else throw new Error('no key for verifing')
      }
      const verified = await crypto.subtle.verify(
        {
          name: 'ECDSA',
          hash: { name: 'SHA-384' }
        },
        verikey,
        rawSignature,
        rawMessage
      )
      if (!verified) throw new Error('verification of keymaster failed')
      if (this.socket !== socket) return

      // Skip stale/older keys if a newer key is already installed
      if (
        this.keyobject.keyE2E &&
        this.keyobject.exptime !== undefined &&
        message.exptime !== undefined &&
        message.exptime <= this.keyobject.exptime
      ) {
        return
      }

      let decryptedKeyRec: ArrayBuffer | undefined
      if (message.keyRec) {
        // console.log('message inspect', message)
        decryptedKeyRec = await crypto.subtle.decrypt(
          {
            name: 'RSA-OAEP'
          },
          cryptKeyPair.privateKey,
          message.keyRec.buffer as Uint8Array<ArrayBuffer>
        )
      }
      let decryptedKeyE2E: ArrayBuffer | undefined
      if (message.keyE2E) {
        decryptedKeyE2E = await crypto.subtle.decrypt(
          {
            name: 'RSA-OAEP'
          },
          cryptKeyPair.privateKey,
          message.keyE2E.buffer as Uint8Array<ArrayBuffer>
        )
      }
      if (!decryptedKeyRec || !decryptedKeyE2E)
        throw new Error('missing key material')

      const [keyRec, keyE2E, digest] = await Promise.all([
        crypto.subtle.importKey('raw', decryptedKeyRec, 'AES-GCM', true, [
          'encrypt',
          'decrypt'
        ]),
        crypto.subtle.importKey('raw', decryptedKeyE2E, 'AES-GCM', true, [
          'encrypt',
          'decrypt'
        ]),
        crypto.subtle
          .exportKey('raw', verikey)
          .then((rawVeriKey) => crypto.subtle.digest('SHA-256', rawVeriKey))
      ])
      if (this.socket !== socket) return

      this.keyobject = {
        keynum: message.keynum,
        exptime: message.exptime,
        keyRec,
        keyE2E,
        digest
      }
      this.informUpdatedKeys()
    } catch (error) {
      console.log('receiveKey error', error, data.id)
    }
  }

  private disconnect(): void {
    console.log('socket disconnect')
    if (this.socket) {
      this.socket.removeAllListeners()
      this.socket.disconnect()
      this.socket = null
    }
    this.idents = {}
    this.pendingReceiveKeys.clear()
    this.keyobject = { exptime: Date.now() / 1000 + 10 } // we have 10 seconds for a new key
    this.keymaster = false
    this.keymasterQueryTime = undefined
    this.av?.postMessage({ task: 'keyreset' })
    workerSelf.postMessage({ task: 'keyreset' })
  }

  private servererrorhandler(
    code: number | string | null,
    message: string,
    type: string | null
  ): void {
    workerSelf.postMessage({ task: 'servererror', code, message, type })
  }

  private setReloading(reloading: boolean): void {
    workerSelf.postMessage({ task: 'setReloading', reloading })
  }

  private setExpiredToken(expiredToken: boolean): void {
    workerSelf.postMessage({ task: 'setExpiredToken', expiredToken })
  }

  private getToken(): string | undefined {
    if (this.myauthtoken) return this.myauthtoken
    return undefined
  }

  private getSocketOrReport(context: string): FailsSocket | null {
    if (!this.socket) {
      console.error(`SocketWorker: socket not initialized (${context})`)
      this.servererrorhandler(
        -1,
        `Socket not initialized (${context})`,
        'Socket internal error'
      )
      return null
    }
    return this.socket
  }

  private handleBlackboard(
    event: MessageEvent<BlackboardToSocketMessage>
  ): void {
    const socket = this.getSocketOrReport('handleBlackboard')
    if (!socket) return
    const msg = event.data
    switch (msg.command) {
      case 'drawcommand':
        socket.emit('drawcommand', msg.data)
        break
      case 'FoG':
        socket.emit('FoG', msg.data)
        break
      default:
        console.error(
          'SocketWorker: unknown blackboard command',
          (msg as { command: string }).command
        )
    }
  }

  private handleAV(event: MessageEvent<AVToSocketMessage>): void {
    const socket = this.getSocketOrReport('handleAV')
    if (!socket) return
    const av = this.av
    if (!av) {
      console.error('SocketWorker: av channel not initialized (handleAV)')
      this.servererrorhandler(
        -1,
        'AV channel not initialized',
        'AVS internal error'
      )
      return
    }
    const msg = event.data
    switch (msg.command) {
      case 'gettransportinfo':
        socket
          .timeout(5000)
          .emit('gettransportinfo', msg.data, (terror, data) => {
            const error =
              data?.error || (terror && terror.toString()) || undefined
            if (error) {
              av.postMessage({
                task: 'transportinfo',
                error
              })
              this.servererrorhandler(
                -1,
                'AVS: ' + error,
                'AVS Transport error'
              )
            } else {
              av.postMessage({
                task: 'transportinfo',
                data: {
                  url: data.url,
                  wsurl: data.wsurl,
                  spki: data.spki,
                  token: data.token
                }
              })
            }
          })
        break
      case 'getrouting':
        socket.timeout(5000).emit('getrouting', msg.data, (terror, data) => {
          console.log('getrouting', data)
          const error =
            data?.error || (terror && terror.toString()) || undefined
          if (error) {
            av.postMessage({
              task: 'tickets',
              error,
              webworkid: msg.webworkid,
              queryid: msg.queryid
            })
            this.servererrorhandler(-1, 'AVS: ' + error, 'AVS ticket error')
          } else if (data.notfound) {
            console.log('client not found in network', data.notfound)
            av.postMessage({
              task: 'tickets',
              error: 'Client not found in network',
              webworkid: msg.webworkid,
              queryid: msg.queryid
            })
          } else {
            av.postMessage({
              task: 'tickets',
              data: {
                tickets: data.tickets
              },
              webworkid: msg.webworkid,
              queryid: msg.queryid
            })
          }
        })
        break
      case 'avoffer':
        socket.emit('avoffer', msg.data)
        break
      default:
      // do nothing
    }
  }

  public onMessage(event: MessageEvent<SocketWorkerIncomingMessage>): void {
    const msg = event.data
    switch (msg.task) {
      case 'on': {
        const socket = this.getSocketOrReport('on')
        if (!socket) break
        const prot = ['connect', 'disconnect']
        const rawSocket = socket as unknown as Socket
        if (!prot.includes(msg.command))
          rawSocket.removeAllListeners(msg.command)
        rawSocket.on(msg.command, (data: unknown) => {
          workerSelf.postMessage({
            task: 'on',
            command: msg.command,
            data
          })
        })
        break
      }
      case 'sendToken':
        this.myauthtoken = msg.token ?? undefined
        break
      case 'boardchannel':
        if (msg.pipe) {
          this.blackboard = msg.pipe
          this.blackboard.onmessage = this.handleBlackboard
        } else throw new Error('boardchannel without pipe')
        break
      case 'avchannel':
        if (msg.pipe) {
          this.av = msg.pipe
          this.av.onmessage = this.handleAV
        } else throw new Error('avchannel without pipe')
        break
      case 'connectNotepad':
        this.connectNotepad()
        console.log('connect notepad ready', this, this.socket)
        break
      case 'connectScreen':
        this.connectScreen()
        break
      case 'connectNotes':
        this.connectNotes()
        break
      case 'disconnect':
        this.disconnect()
        break
      case 'createScreen': {
        const socket = this.getSocketOrReport('createScreen')
        if (!socket) break
        socket.emit('createscreen', (ret) => {
          workerSelf.postMessage({ task: 'createScreen', data: ret })
        })
        break
      }
      case 'createNotepad': {
        const socket = this.getSocketOrReport('createNotepad')
        if (!socket) break
        socket.emit('createnotepad', (ret) => {
          workerSelf.postMessage({ task: 'createNotepad', data: ret })
        })
        break
      }
      case 'getAvailablePicts': {
        const socket = this.getSocketOrReport('getAvailablePicts')
        if (!socket) break
        socket.emit('getAvailablePicts', (ret) => {
          workerSelf.postMessage({ task: 'getAvailablePicts', data: ret })
        })
        break
      }
      case 'getAvailableIpynbs': {
        const socket = this.getSocketOrReport('getAvailableIpynbs')
        if (!socket) break
        socket.emit('getAvailableIpynbs', (ret) => {
          workerSelf.postMessage({ task: 'getAvailableIpynbs', data: ret })
        })
        break
      }
      case 'uploadPicture': {
        const socket = this.getSocketOrReport('uploadPicture')
        if (!socket) break
        const { picture, thumbnail, type, name } = msg
        socket.emit('uploadPicture', name, type, picture, thumbnail, (ret) => {
          workerSelf.postMessage({ task: 'uploadPicture', data: ret })
        })
        break
      }
      case 'getPolls': {
        const socket = this.getSocketOrReport('getPolls')
        if (!socket) break
        socket.emit('getPolls', (ret) => {
          workerSelf.postMessage({ task: 'getPolls', data: ret })
        })
        break
      }
      case 'castVote': {
        const socket = this.getSocketOrReport('castVote')
        if (!socket) break
        socket.emit('castvote', msg.data, (ret) => {
          workerSelf.postMessage({ task: 'castVote', data: ret })
        })
        break
      }
      case 'simpleEmit': {
        const socket = this.getSocketOrReport('simpleEmit')
        if (!socket) break
        console.log('simpleEmit', this, msg, msg.command, msg.data)
        const rawSocket = socket as unknown as Socket
        rawSocket.emit(msg.command, msg.data)
        break
      }
      default:
        console.log(
          'Unhandled message task (SocketWorker):',
          (msg as { task: string }).task
        )
    }
  }
}

const socketworker = new SocketWorker()
console.log('SocketWorker addEventListener')

workerSelf.addEventListener('message', socketworker.onMessage)
console.log('SocketWorker started')
