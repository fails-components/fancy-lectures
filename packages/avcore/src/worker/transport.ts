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
import {
  WebTransportPolyfill,
  WebTransportPonyfill,
  type WebTransportHash,
  type WebTransportReliabilityMode
} from '@fails-components/webtransport'
import { serialize as BSONserialize } from 'bson'

export interface AVTransportHostInfo {
  url: string
  wsurl?: string
  spki: string
  token: string
}

export type AVTransportHostInfoCallback =
  () => Promise<AVTransportHostInfo | null>

export type AVTransportReliabilityType = Exclude<
  WebTransportReliabilityMode,
  'pending'
>

export interface AVTransportStatus {
  status: 'connecting' | 'authenticating' | 'connected' | 'closed' | 'failed'
  type?: AVTransportReliabilityType
}

export type AVTransportStatusCallback = (state: AVTransportStatus) => void

export interface AVTransportOptions {
  cb: AVTransportHostInfoCallback
  status?: AVTransportStatusCallback
}

type WebTransportInstance =
  WebTransport | WebTransportPolyfill | WebTransportPonyfill

export class AVTransport {
  private static interf: AVTransport | null = null

  private hostinfocb: AVTransportHostInfoCallback
  private statuscb: AVTransportStatusCallback | undefined
  private transport: WebTransportInstance | undefined
  private connected: PromiseWithResolvers<void>

  constructor(args: AVTransportOptions) {
    if (AVTransport.interf !== null)
      throw new Error('AVTransport already created')
    AVTransport.interf = this

    this.hostinfocb = args.cb
    this.statuscb = args.status

    this.connected = Promise.withResolvers<void>()
  }

  static getInterface(): AVTransport | null {
    return AVTransport.interf
  }

  forceReconnect(): void {
    try {
      if (this.transport)
        this.transport.close({
          closeCode: 0,
          reason: 'WS control disconnected'
        })
    } catch (error) {
      console.log('forceReconnect error', error)
    }
  }

  async startConnection(): Promise<void> {
    try {
      console.log('startconnection')
      const forcewebsocket: boolean = false // for debugging set to true
      const preventwebsocket: boolean = false // for debugging set to true
      // WebTransportWS
      while (true) {
        if (this.statuscb) this.statuscb({ status: 'connecting' })
        const hinfotimeoutprom = new Promise<void>((resolve) =>
          setTimeout(resolve, 2000)
        )
        const hinfo = await this.hostinfocb()
        if (!hinfo) {
          await hinfotimeoutprom
          // hostinfocb has its own 5 seconds timeout on the socket.io connection, not true
          continue
        }
        const url = hinfo.url // 'https://' + this.hostname + ':' + this.port + '/avfails'
        // const wsurl = hinfo.wsurl
        // 'ws://' + /* this.hostname */ 'localhost' + ':' + this.port + '/avfails'
        const spki = hinfo.spki
        // '42:93:91:B2:8C:A6:8E:F1:E9:89:41:04:D6:9C:57:CE:B9:0A:0B:5E:11:4C:04:24:9A:5E:15:3E:D8:59:1B:8D'
        const spkiab = new Uint8Array(
          spki.split(':').map((el) => parseInt(el, 16))
        )
        const serverCertificateHashes: WebTransportHash[] = [
          {
            algorithm: 'sha-256',
            value: spkiab
          }
        ]

        let webtransport = false
        try {
          if (this.statuscb) this.statuscb({ status: 'connecting' })
          if (forcewebsocket) {
            this.transport = new WebTransportPonyfill(url, {
              serverCertificateHashes
            })
          } else if (
            preventwebsocket &&
            typeof globalThis.WebTransport !== 'undefined'
          ) {
            this.transport = new WebTransport(url, {
              serverCertificateHashes
            })
          } else {
            this.transport = new WebTransportPolyfill(url, {
              serverCertificateHashes
            })
          }
          this.transport.closed
            .then(() => {
              console.log('The connection to ', url, 'closed gracefully.')
            })
            .catch((error) => {
              console.error(
                'The connection to',
                url,
                'closed due to ',
                error,
                '.'
              )
            })
          await this.transport.ready
          webtransport = true
          console.log('webtransport is ready to', url /*, this.transport */)
        } catch (error) {
          console.log(
            'webtransport connection or closed failed to',
            url,
            'with error:',
            error
          )
          this.connected.reject(error)
        }

        if (webtransport && this.transport) {
          if (this.statuscb)
            this.statuscb({
              status: 'authenticating',
              type:
                'reliability' in this.transport &&
                this.transport.reliability === 'reliable-only'
                  ? 'reliable-only'
                  : 'supports-unreliable'
            })
          // do authentification
          console.log('webtransport start auth')
          let authfailed = false
          try {
            const rs: ReadableStream<WebTransportBidirectionalStream> =
              this.transport.incomingBidirectionalStreams
            const rsreader = rs.getReader()
            try {
              const { value } = await rsreader.read()
              if (value) {
                const awrt = value.writable.getWriter()
                const payload = BSONserialize({ token: hinfo.token })
                await awrt.write(payload)
                awrt.close().catch((err) => {
                  console.log('webtransport auth writer close problem:', err)
                })
                value.readable.cancel(0).catch((err) => {
                  console.log('webtransport auth reader cancel problem:', err)
                })
              }
              rsreader.releaseLock()
              this.connected.resolve()
            } catch (error) {
              authfailed = true
              this.connected.reject(error)
              console.log('error passing auth token reader', error)
            }
          } catch (error) {
            authfailed = true
            this.connected.reject(error)
            console.log('error passing auth token', error)
          }
          if (!authfailed) {
            console.log('webtransport auth send')
            try {
              if (this.statuscb)
                this.statuscb({
                  status: 'connected',
                  type:
                    'reliability' in this.transport &&
                    this.transport.reliability === 'reliable-only'
                      ? 'reliable-only'
                      : 'supports-unreliable'
                })
              await this.transport.closed
              console.log('webtransport closed go to restart')
              if (this.statuscb) this.statuscb({ status: 'closed' })
            } catch (error) {
              console.log('Webtransport was closed with', error)
            }
          } else {
            if (this.statuscb) this.statuscb({ status: 'failed' })
            console.log('webtransport auth failed')
          }
        } else if (this.statuscb) this.statuscb({ status: 'failed' })
        // if we failed wait sometime, before we renew, we should wait in any case
        await new Promise<void>((resolve) => setTimeout(resolve, 2000))
        console.log('webtransport renew connection')
        // get a new connection, and inform that streams need to be renewed

        this.connected = Promise.withResolvers<void>()
      }
    } catch (error) {
      console.log('other webtransport error', error)
    }
  }

  // new offering
  async getOutgoingStream(): Promise<WebTransportBidirectionalStream> {
    try {
      await this.connected.promise
      if (!this.transport) throw new Error('AVTransport not connected')
      return await this.transport.createBidirectionalStream()
    } catch (error) {
      console.log('problem in getOutgoingStream', error)
      this.forceReconnect()
      throw new Error('getOutgoingStream failed', { cause: error })
    }
  }

  async getIncomingStream(): Promise<WebTransportBidirectionalStream> {
    try {
      await this.connected.promise
      if (!this.transport) throw new Error('AVTransport not connected')
      return await this.transport.createBidirectionalStream()
    } catch (error) {
      console.log('problem in getIncomingStream', error)
      this.forceReconnect()
      throw new Error('getIncomingStream failed', { cause: error })
    }
  }
}
