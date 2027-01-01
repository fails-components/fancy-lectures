/* global EncodedVideoChunkInit */

import { KeyStore } from '@fails-components/avkeystore'
import {
  AVDecoder,
  AVAudioDecoder,
  AVAudioEncoder,
  AVVideoDecoder,
  AVVideoEncoder,
  createEncodedAudioChunk,
  AVFramer,
  AVDeFramer,
  BsonFramer,
  BsonDeFramer,
  AVDecrypt,
  AVEncrypt,
  AVOneToMany,
  AVOneToManyCopy,
  AVOneFrameToManyScaler,
  AVFrameSceneChange,
  type AVDeframedChunk,
  type AVTransformOutputKey,
  type ChangeBackgroundRemoverOptions
} from '@fails-components/avcomponents'
import type { Long as BSONLong } from 'bson'
import type { AVAudioOutputMessage } from '../avaudiooutput-worklet.ts'
import { AVTransport } from './transport.ts'
import { AVWorker } from './avworker.ts'
import type { AVVideoRenderInt } from './videorenderint.ts'

declare global {
  interface NavigatorUABrandVersion {
    readonly brand: string
    readonly version: string
  }

  interface NavigatorUAData {
    readonly brands: readonly NavigatorUABrandVersion[]
  }

  interface Navigator {
    readonly userAgentData?: NavigatorUAData
  }

  class MediaStreamTrackProcessor<
    FrameType extends VideoFrame | AudioData = VideoFrame | AudioData
  > {
    constructor(init: { track: MediaStreamTrack; maxBufferSize?: number })
    readonly readable: ReadableStream<FrameType>
  }

  interface EncodedVideoChunkInit {
    transfer?: ArrayBuffer[]
  }
}

export interface AVVideoQuality {
  width: number
  bitrate: number
  framerate: number
}

export interface AVAudioQuality {
  bitrate: number
}

export type AVDataType = 'video' | 'screen' | 'audio'

export type AVRoutingDirection = 'in' | 'out'

export interface AVTicket {
  aeskey?: Uint8Array<ArrayBuffer>
  payload?: Uint8Array<ArrayBuffer>
  iv?: Uint8Array<ArrayBuffer>
}

export interface AVRawTicket {
  aeskey?: ArrayBuffer | Uint8Array<ArrayBuffer>
  payload?: ArrayBuffer | Uint8Array<ArrayBuffer>
  iv?: ArrayBuffer | Uint8Array<ArrayBuffer>
}

export interface AVReceiveTicketsData {
  task?: 'tickets'
  webworkid?: number
  queryid?: number
  error?: unknown
  data?: {
    tickets: AVRawTicket[]
  }
}

export interface AVGetTicketsOptions {
  id: string
  dir: AVRoutingDirection
}

export type AVOutputControlMessage =
  | {
      task: 'start'
      time: number
      timestamp: bigint | number | BSONLong
    }
  | {
      task: 'end'
      size: number
      timestamp?: bigint | number | BSONLong
    }

export type AVInputControlMessage =
  | { task: 'decQual' }
  | { task: 'incQual' }
  | { task: 'chgId'; tickets: AVTicket[] | undefined }
  | {
      command: 'configure'
      dir: 'outgoing'
      tickets: AVTicket[]
      type: AVDataType
    }
  | { command: 'nop' }

export interface AVQualityInfo {
  quality?: number
  bytesPerSecond: number
  framesPerSecond: number
  frameJitter: number
  timePerFrame: number
  skipedFrames?: number
}

interface AVQualityStatsInternal {
  lasttime: number
  senddata: number
  frames: number
  lastframetimeSender: bigint
  lastframetimeReceiver: number
  jitter: number
  framedelta: number
}

export interface AVOfferStatus {
  miScChg?: boolean
  db?: number
}

export interface AVProcessorOptions {
  webworkid: number
}

export type AVClosePipesCallback = () => void

export interface BidiStreamToLoopOptions {
  bidiStream: () => Promise<WebTransportBidirectionalStream | undefined>
  reset: () => Promise<void>
  inputStream: () => { readonly readable: ReadableStream<Uint8Array> }
  outputStream: () => {
    readonly writable: WritableStream<Uint8Array<ArrayBuffer>>
  }
  tag: string
  running: () => boolean
  setClosePipes: (closeCallback: AVClosePipesCallback) => void
}

export const videoQualities: AVVideoQuality[] = [
  {
    width: 160,
    bitrate: 150000,
    framerate: 25
  },
  {
    width: 320,
    bitrate: 250000,
    framerate: 25
  },
  {
    width: 640,
    bitrate: 500000,
    framerate: 25
  },
  {
    width: 848,
    bitrate: 1000000,
    framerate: 25
  },
  {
    width: 848,
    bitrate: 1750000,
    framerate: 25
  },
  {
    width: 1280,
    bitrate: 2000000,
    framerate: 25
  },
  {
    width: 1280,
    bitrate: 3600000,
    framerate: 25
  },
  {
    width: 1920,
    bitrate: 4800000,
    framerate: 25
  }
]
export const screenQualities: AVVideoQuality[] = [
  {
    width: 1280,
    bitrate: 2000000,
    framerate: 15
  }
]
export const audioQualities: AVAudioQuality[] = [
  { bitrate: 15000 },
  { bitrate: 64000 },
  { bitrate: 128000 }
]

export class AVProcessor {
  protected _webworkid: number
  private queryid: number
  private ticketQueries: Map<number, PromiseWithResolvers<AVTicket[] | null>>

  constructor(args: AVProcessorOptions) {
    this._webworkid = args.webworkid
    this.queryid = 0 // query id for tickets
    this.ticketQueries = new Map()
    if (navigator.userAgentData) {
      // use old code for buggy Chromium versions
      if (
        navigator.userAgentData.brands.find(
          ({ brand, version }) => brand === 'Chromium' && Number(version) < 117
        )
      ) {
        console.log('CHROMIUM BUG install old bidiStremToLoop')
        this.bidiStreamToLoop = this.bidiStreamToLoopOld
      }
    }
  }

  get webworkid(): number {
    return this._webworkid
  }

  // The next code should work, but it does not!
  protected async bidiStreamToLoop({
    bidiStream /* function for getting the input Stream */,
    reset,
    inputStream,
    outputStream,
    tag,
    running,
    setClosePipes
  }: BidiStreamToLoopOptions): Promise<void> {
    const ls = {
      lastupdate: new Date(),
      position: -1,
      set pos(pos: number) {
        this.lastupdate = new Date()
        this.position = pos
      },
      get pos(): number {
        return this.position
      },
      run: 0
    }
    const statusPoll = setInterval(() => {
      console.log(tag, 'bSTL loop status', JSON.stringify(ls))
    }, 5000)
    let closeBidiStreams: boolean | undefined
    let inAbort: AbortController | undefined
    let outAbort: AbortController | undefined

    setClosePipes(() => {
      if (inAbort && outAbort) {
        closeBidiStreams = true
        inAbort.abort()
        outAbort.abort()
      }
    })
    while (running()) {
      let iowritable: WritableStream<Uint8Array<ArrayBuffer>>
      let ioreadable: ReadableStream<Uint8Array>
      ls.pos = 1
      ls.run++

      try {
        const bStream = await bidiStream()
        if (!bStream) break
        ls.pos = 2
        let resetrun = true
        while (resetrun) {
          try {
            ls.pos = 2.1
            await reset()
            ls.pos = 2.2
            resetrun = false
          } catch (error) {
            console.log(tag, 'bidiStreamToLoopProblem reset output', error)
            ls.pos = 2.3
            await new Promise<void>((resolve) => setTimeout(resolve, 5000))
          }
        }
        ls.pos = 3
        iowritable = outputStream().writable
        ioreadable = inputStream().readable
        ls.pos = 4
        // next two lines part of Chroimumbug work around
        inAbort = new AbortController()
        outAbort = new AbortController()
        closeBidiStreams = false

        const inProm = bStream.readable.pipeTo(iowritable, {
          preventClose: true,
          preventAbort: true,
          signal: inAbort.signal
        })
        const outProm = ioreadable.pipeTo(bStream.writable, {
          preventCancel: true,
          signal: outAbort.signal
        })

        let outaborted: boolean | undefined
        outProm
          .finally(() => {
            console.log('bwriter PipeTo finished')
            outaborted = true
          })
          .catch(() => {})
        let inaborted: boolean | undefined
        inProm
          .finally(() => {
            console.log('breader PipeTo finished')
            inaborted = true
          })
          .catch(() => {})
        ls.pos = 5
        // workaround for chromium bug
        try {
          await Promise.race([inProm, outProm])
        } catch (error) {
          console.log('bidi loop race:', error)
        }
        ls.pos = 6
        if (inaborted && !outaborted) {
          console.log('outAbort')
          outAbort.abort()
        } else if (!inaborted && outaborted) {
          console.log('inAbort')
          inAbort.abort()
        } else {
          console.log('NO ABORT!')
        }
        ls.pos = 7
        try {
          await Promise.all([inProm, outProm])
        } catch (error) {
          console.log('bidi loop all:', error)
        }
        ls.pos = 8
        if (closeBidiStreams) {
          console.log('CloseBidiStreams')
          // this means complete shutdown!
          await Promise.all([
            // bStream.writable.close(), // not necessary the AbortControllers takes care!
            bStream.readable.cancel(),
            ioreadable.cancel(),
            iowritable.close()
          ])
        }
        ls.pos = 9
      } catch (error) {
        console.log(tag, 'error bidi loop', error)
      }
      inAbort = outAbort = undefined
    }
    clearInterval(statusPoll)
  }

  // old code to be removed
  private async bidiStreamToLoopOld({
    bidiStream /* function for getting the input Stream */,
    reset,
    inputStream,
    outputStream,
    tag,
    running,
    setClosePipes
  }: BidiStreamToLoopOptions): Promise<void> {
    const ls = {
      lastupdate: new Date(),
      position: -1,
      set pos(pos: number) {
        this.lastupdate = new Date()
        this.position = pos
      },
      get pos(): number {
        return this.position
      },
      wpos: -1,
      rpos: -1,
      read1: 0,
      write1: 0,
      read2: 0,
      write2: 0,
      run: 0,
      lrun: 0
    }
    const statusPoll = setInterval(() => {
      console.log(tag, 'bSTL loop status', JSON.stringify(ls))
    }, 5000)
    setClosePipes(() => {}) // dummy
    while (running()) {
      let iowriter:
        WritableStreamDefaultWriter<Uint8Array<ArrayBuffer>> | undefined
      let ioreader: ReadableStreamDefaultReader<Uint8Array> | undefined
      ls.pos = 1
      ls.lrun++

      try {
        const bStream = await bidiStream()
        if (!bStream) break
        ls.pos = 2
        let resetrun = true
        while (resetrun) {
          try {
            ls.pos = 2.1
            await reset()
            ls.pos = 2.2
            resetrun = false
          } catch (error) {
            console.log(tag, 'bidiStreamToLoopProblem reset output', error)
            ls.pos = 2.3
            await new Promise<void>((resolve) => setTimeout(resolve, 5000))
          }
        }
        ls.pos = 3
        iowriter = outputStream().writable.getWriter()
        ioreader = inputStream().readable.getReader()
        const bwriter = bStream.writable.getWriter()
        const breader = bStream.readable.getReader()
        let pumping = true
        let readWork: Promise<'br' | 'brE'> | undefined
        let writeWork: Promise<'bw' | 'bwE'> | undefined

        const failRejects = new Set<(reason?: unknown) => void>()

        const bread = async (): Promise<'br' | 'brE'> => {
          const { promise: myprom, reject: myreject } =
            Promise.withResolvers<never>()
          failRejects.add(myreject)
          try {
            ls.rpos = 1
            const res = await Promise.race([breader.read(), myprom])
            ls.rpos = 2
            if (res.value) {
              ls.read1 += res.value.byteLength
              ls.rpos = 3
              await Promise.race([iowriter!.write(res.value), myprom])
              ls.rpos = 4
              ls.write1 += res.value.byteLength
            }
            if (res.done) {
              ls.rpos = 5
              throw new Error('B pumping read failed')
            }
          } catch (error) {
            console.log(tag, ' bread err', error)
            ls.rpos = 6
            failRejects.delete(myreject)
            return 'brE'
          }
          // ls.rpos = 7
          failRejects.delete(myreject)
          return 'br'
        }
        const bwrit = async (): Promise<'bw' | 'bwE'> => {
          const { promise: myprom, reject: myreject } =
            Promise.withResolvers<never>()
          failRejects.add(myreject)
          try {
            ls.wpos = 1
            const res = await Promise.race([ioreader!.read(), myprom])
            ls.wpos = 2
            if (res.value) {
              ls.read2 += res.value.byteLength
              ls.wpos = 3
              await Promise.race([bwriter.write(res.value), myprom])
              ls.wpos = 4
              ls.write2 += res.value.byteLength
            }
            if (res.done) {
              ls.wpos = 5
              throw new Error('Io pumping read failed')
            }
          } catch (error) {
            console.log(tag, 'bread err', error)
            ls.wpos = 6
            failRejects.delete(myreject)
            return 'bwE'
          }
          // ls.wpos = 7
          failRejects.delete(myreject)
          return 'bw'
        }
        ls.pos = 4
        while (pumping && running()) {
          ls.run++
          if (!readWork) readWork = bread()
          if (!writeWork) writeWork = bwrit()
          ls.pos = 5
          const ready = await Promise.race([readWork, writeWork])
          ls.pos = 6
          switch (ready) {
            case 'br':
              readWork = undefined
              break
            case 'bw':
              writeWork = undefined
              break
            case 'brE':
              // We errored on one stream
              pumping = false
              failRejects.forEach((rej) => rej())
              failRejects.clear()
              break
            case 'bwE':
              // We errored on one stream
              pumping = false
              failRejects.forEach((rej) => rej())
              failRejects.clear()
              break
            default:
              throw new Error('Unexpected case')
          }
          ls.pos = 7
        }
      } catch (error) {
        console.log(tag, 'error bidi loop', error)
      }
      console.log(tag, 'bSTL loop reset 5')
      try {
        ls.pos = 8
        console.log(tag, 'bSTL loop out', JSON.stringify(ls))
        ioreader?.releaseLock()
        iowriter?.releaseLock()
        ls.pos = 9
      } catch (error) {
        console.log(tag, 'error release lock', error)
      }
    }
    clearInterval(statusPoll)
  }

  protected async getTickets({
    id,
    dir
  }: AVGetTicketsOptions): Promise<AVTicket[] | null> {
    if (!id) throw new Error('id is not defined')
    if (!AVWorker.isNetworkOn()) {
      await AVWorker.waitForNetwork()
    }
    const queryid = this.queryid
    this.queryid++
    const deferred = Promise.withResolvers<AVTicket[] | null>()
    this.ticketQueries.set(queryid, deferred)
    const ncPipe = AVWorker.ncPipe
    if (!ncPipe) throw new Error('AVWorker.ncPipe not initialized')
    ncPipe.postMessage({
      command: 'getrouting',
      data: {
        id,
        dir
      },
      webworkid: this._webworkid,
      queryid
    })
    return deferred.promise
  }

  receiveTickets(data: AVReceiveTicketsData): void {
    const queryid = data.queryid
    if (queryid === undefined) return
    const deferred = this.ticketQueries.get(queryid)
    if (!deferred) return
    this.ticketQueries.delete(queryid)
    if (data.error || !data.data) {
      deferred.resolve(null)
    } else {
      console.log('ticketres', queryid, data.data.tickets)
      deferred.resolve(
        data.data.tickets.map((el) => ({
          aeskey: el.aeskey ? new Uint8Array(el.aeskey) : undefined,
          payload: el.payload ? new Uint8Array(el.payload) : undefined,
          iv: el.iv ? new Uint8Array(el.iv) : undefined
        }))
      )
    }
  }
}
export interface AVTrackOptions {
  track: MediaStreamTrack
  off?: boolean
}

export interface AVInputProcessorOptions<
  FrameType extends VideoFrame | AudioData = VideoFrame | AudioData
> extends AVProcessorOptions {
  inputstream?: ReadableStream<FrameType>
  track?: MediaStreamTrack
  off?: boolean
}

export abstract class AVInputProcessor<
  FrameType extends VideoFrame | AudioData = VideoFrame | AudioData,
  OutputKey extends AVTransformOutputKey = number,
  MultscalerType extends AVOneToMany<FrameType, FrameType, OutputKey> =
    AVOneToMany<FrameType, FrameType, OutputKey>,
  EncoderType extends AVVideoEncoder | AVAudioEncoder =
    AVVideoEncoder | AVAudioEncoder
> extends AVProcessor {
  protected inputstream: ReadableStream<FrameType> | undefined
  protected track?: MediaStreamTrack
  private trackprocessor?: MediaStreamTrackProcessor<FrameType>
  protected off?: boolean

  protected qualities: number[] = []
  protected qualmax: number = 0
  protected datatype!: AVDataType
  protected lowerframerate: number = 14
  protected minimalframerate: number = 10
  protected maxSkippedFrames: number = 0

  protected multscaler!: MultscalerType
  protected encoder: Record<number, EncoderType>
  private encrypt: Record<number, AVEncrypt>
  private framer: Record<number, AVFramer>
  private outputctrldeframer: Record<
    number,
    BsonDeFramer<AVOutputControlMessage>
  >

  private streamDest: Map<
    number,
    PromiseWithResolvers<WebTransportBidirectionalStream>
  >
  private initialconnect: Record<number, boolean>

  private adOutgoing: ReturnType<typeof setInterval> | null

  private skipedFrames: Record<number, number>

  protected lastoffersend: number

  private qcs: Record<number, AVQualityInfo>
  private running: boolean
  private qclrunning: boolean = false
  private closePipes: AVClosePipesCallback[]
  private destid?: string
  private lastqualityProblem?: number
  private lastqualityUpgrade?: number

  // input means input from camera
  constructor(args: AVInputProcessorOptions<FrameType>) {
    super(args)
    this.skipframe = this.skipframe.bind(this)
    if (!args.track) {
      this.inputstream = args.inputstream
    } else {
      this.newTrack({ track: args.track, off: args.off })
    }

    this.encoder = {}
    this.encrypt = {}
    this.framer = {}
    this.outputctrldeframer = {}

    this.streamDest = new Map()
    this.initialconnect = {}

    this.adOutgoing = null

    this.skipedFrames = {}

    this.lastoffersend = 0

    this.qcs = {}
    this.running = true
    this.closePipes = []
  }

  protected initPipeline(): void {
    for (const qual of this.qualities) {
      this.encrypt[qual] = new AVEncrypt({ keyStore: KeyStore.getKeyStore() })
      this.framer[qual] = new AVFramer()
      this.outputctrldeframer[qual] = new BsonDeFramer<AVOutputControlMessage>()
    }
  }

  close(): void {
    if (this.adOutgoing) clearInterval(this.adOutgoing)
    this.running = false
    for (const closePipe of this.closePipes) {
      closePipe()
    }
    this.closePipes = []
    for (const qual of this.qualities) {
      const codec = this.encoder[qual]
      if (codec) {
        codec.close()
        delete this.encoder[qual]
      }
    }
  }

  finalize(): void {
    this.close()
  }

  protected newTrack(args: AVTrackOptions): void {
    if (this.track) {
      this.track.stop()
      delete this.track
    }
    this.track = args.track
    this.trackprocessor = new MediaStreamTrackProcessor<FrameType>({
      track: args.track,
      maxBufferSize: 10
    })
    this.inputstream = this.trackprocessor.readable
    this.off = args.off
    if (args.off) {
      this.track.enabled = false
    }
  }

  private decreaseQuality(): void {
    // check if it is possible
    const oldqualmax = this.qualmax
    if (this.qualmax > 0) {
      this.qualmax--
      this.multscaler.setMaxOutputLevel(this.qualmax)
      this.framer[this.qualities[oldqualmax]].sendBson({
        task: 'suspendQuality'
      })
    }
  }

  private increaseQuality(): void {
    // check if it is possible
    if (this.qualmax < this.qualities.length - 1) {
      this.qualmax++
      this.multscaler.setMaxOutputLevel(this.qualmax)
    }
  }

  protected skipframe(quality: OutputKey): void {
    if (typeof quality !== 'number') return
    if (!this.skipedFrames) this.skipedFrames = {}
    if (!this.skipedFrames[quality]) this.skipedFrames[quality] = 0
    this.skipedFrames[quality]++
  }

  // should go to seperate object for audio and video
  private handleQualityControl(qualinfo: AVQualityInfo): void {
    console.log(
      'wwid',
      this._webworkid,
      'type',
      this.datatype,
      'out quality ',
      qualinfo.quality,
      ' info bytes per sec:',
      qualinfo.bytesPerSecond,
      ' frames: ',
      qualinfo.framesPerSecond,
      ' skiped Frames: ',
      qualinfo.skipedFrames,
      ' jitter:',
      qualinfo.frameJitter,
      ' framedelta:',
      qualinfo.timePerFrame
    )
    if (qualinfo.quality !== undefined) {
      this.qcs[qualinfo.quality] = qualinfo
    }

    // check for problems
    const now = Date.now()
    let problem = false
    let upgrade = true
    const notscreen = this.datatype !== 'screen'
    for (const quality in this.qcs) {
      const curqual = this.qcs[quality]
      if (curqual.framesPerSecond < this.minimalframerate && notscreen)
        problem = true
      if (curqual.frameJitter / qualinfo.timePerFrame > 0.8 && notscreen)
        problem = true
      if ((curqual.skipedFrames ?? 0) > this.maxSkippedFrames) problem = true

      if (curqual.framesPerSecond < this.lowerframerate && notscreen)
        upgrade = false
      if (curqual.frameJitter / qualinfo.timePerFrame > 0.04 && notscreen)
        upgrade = false
      if ((curqual.skipedFrames ?? 0) > 0) upgrade = false
    }
    if (problem) {
      delete this.lastqualityUpgrade
      if (!this.lastqualityProblem) this.lastqualityProblem = now
      else if (now - this.lastqualityProblem > 3000) {
        // we act after 3 seconds
        delete this.lastqualityProblem
        this.decreaseQuality()
      }
    } else {
      delete this.lastqualityProblem
      if (upgrade) {
        if (!this.lastqualityUpgrade) this.lastqualityUpgrade = now
        else if (now - this.lastqualityUpgrade > 8000) {
          // we act after 20 seconds
          delete this.lastqualityUpgrade
          this.increaseQuality()
        }
      } else {
        delete this.lastqualityUpgrade
      }
    }
  }

  private async qualityControlLoop(quality: number): Promise<void> {
    this.qclrunning = true
    const reader = this.outputctrldeframer[quality].readable.getReader()
    try {
      let lasttime = 0
      let senddata = 0
      let frames = 0
      let lastframetimeSender = 0n
      let lastframetimeReceiver = 0
      let jitter = 0
      let framedelta = 0
      while (this.qclrunning) {
        const { done, value } = await reader.read()
        if (done) {
          this.qclrunning = false
          break
        }
        if (value) {
          const items = Array.isArray(value) ? value : [value]
          for (const qcl of items) {
            if (qcl.task === 'start') {
              const ts = BigInt(qcl.timestamp.toString())
              const deltatime = qcl.time - lasttime
              if (!lasttime || deltatime > 1000) {
                const qualinfo: AVQualityInfo = {
                  quality,
                  bytesPerSecond: (senddata / deltatime) * 1000,
                  framesPerSecond: (frames / deltatime) * 1000,
                  frameJitter: Math.sqrt(jitter) / frames,
                  timePerFrame: framedelta / frames,
                  skipedFrames:
                    ((this.skipedFrames[quality] ?? 0) / deltatime) * 1000
                }
                this.handleQualityControl(qualinfo)
                lasttime = qcl.time
                senddata = 0
                frames = 0
                jitter = 0
                framedelta = 0
                this.skipedFrames[quality] = 0
              }
              frames++
              const senderdelta = Number((ts - lastframetimeSender) / 1000n)

              const receiverdelta = qcl.time - lastframetimeReceiver
              jitter +=
                (senderdelta - receiverdelta) * (senderdelta - receiverdelta)
              framedelta += senderdelta
              lastframetimeSender = ts
              lastframetimeReceiver = qcl.time
            } else if (qcl.task === 'end') {
              senddata += qcl.size
            }
            // console.log('qcl message', qcl)
          }
        }
      }
    } catch (error) {
      console.log(
        'type',
        this.datatype,
        ' Problem in quality control loop',
        error
      )
    }
    reader.releaseLock()
  }

  protected async offerStatus(): Promise<AVOfferStatus | undefined> {
    return undefined
  }

  buildOutgoingPipeline(): void {
    if (!this.inputstream) throw new Error('inputstream not set')
    try {
      const curstream = this.inputstream
      curstream
        .pipeTo(this.multscaler.writable, {
          preventClose: true,
          preventAbort: true
        })
        .catch((error) => {
          console.log('Problem in inputstream pipeTo multscaler', error)
        })
      this.initialconnect = {}
      for (const qualid in this.qualities) {
        const qual = this.qualities[qualid]
        this.streamDest.set(
          qual,
          Promise.withResolvers<WebTransportBidirectionalStream>()
        )
        this.initialconnect[qual] = true

        const multstream = this.multscaler.readable[qual as OutputKey]
        // encoder
        const pipeTos: Promise<void>[] = []
        pipeTos.push(
          multstream.pipeTo(
            this.encoder[qual].writable as WritableStream<FrameType>
          )
        )
        const encstream = this.encoder[qual].readable
        pipeTos.push(encstream.pipeTo(this.encrypt[qual].writable))
        const encryptstream = this.encrypt[qual].readable
        pipeTos.push(encryptstream.pipeTo(this.framer[qual].writable))
        Promise.all(pipeTos).catch((error) => {
          console.log('Problem in pipetos buildOutgoingPipeline', error)
        })
        const pipesMaker = (quality: number, qualid: string): void => {
          this.bidiStreamToLoop({
            bidiStream: async () => {
              const avtransport = AVTransport.getInterface()
              if (!avtransport) throw new Error('AVTransport not initialized')
              let newstream: WebTransportBidirectionalStream | undefined
              while (!newstream) {
                try {
                  newstream = await avtransport.getIncomingStream()
                  // it pipeline already build reconnected
                } catch (error) {
                  console.log(
                    'type',
                    this.datatype,
                    'qual:',
                    quality,
                    ' getIncomingStream failed rDS, retry',
                    error
                  )
                }
                if (!newstream)
                  await new Promise<void>((resolve) =>
                    setTimeout(() => {
                      console.log(
                        'type',
                        this.datatype,
                        'qual:',
                        quality,
                        'getIncomingStream waiter'
                      )
                      resolve()
                    }, 2000)
                  )
              }
              return newstream
            } /* function for getting the input Stream */,
            reset: async () => {
              const tag = quality + ' outgoing ' + this.datatype
              console.log('before RESET outputctrldeframer', tag)
              this.outputctrldeframer[quality].reset()
              console.log('RESET outputctrldeframer', tag)
              try {
                console.log('RECONNECT OUTPUT BEFORE', tag)
                if (!this.destid) {
                  throw new Error('destid not set')
                }
                const tickets = await this.getTickets({
                  id: this.destid,
                  dir: 'out'
                })
                console.log('RECONNECT OUTPUT', tickets, tag)
                if (!tickets) {
                  throw new Error(`no tickets out retry: ${this.destid}`)
                }
                console.log('RECONNECT OUTPUT 1', tag)
                this.framer[quality].resetOutput() // gets a new empty stream

                // then queue the bson
                console.log('RECONNECT OUTPUT 2', tag)
                this.framer[quality].sendBson({
                  command: 'configure',
                  dir: 'incoming', // routers perspective
                  tickets,
                  quality: qualid,
                  type: this.datatype
                })
                console.log('RECONNECT OUTPUT 3', tag)
                this.framer[quality].resendConfigs()
                console.log('RECONNECT OUTPUT 4', tag)
              } catch (error) {
                console.log('resetOutput failed', error, tag)
                throw new Error('resetOutput failed')
              }
            },
            inputStream: () => this.framer[quality],
            outputStream: () => this.outputctrldeframer[quality],
            tag: quality + ' outgoing ' + this.datatype,
            running: () => this.running,
            setClosePipes: (closefunc) => {
              this.closePipes.push(closefunc)
            }
          }).catch((error) => {
            console.log('AVIP ', qual, 'Bidi prob:', error)
          })
        }
        pipesMaker(qual, qualid)
        // quality control
        this.qualityControlLoop(qual)
      }

      const avoffersend = async (): Promise<void> => {
        if (!AVWorker.isNetworkOn()) {
          await AVWorker.waitForNetwork()
        }
        const ostatus = await this.offerStatus() // a callback, that may add more infos about incoming data

        // in this way we can remove an offer
        if (ostatus) {
          const ncPipe = AVWorker.ncPipe as MessagePort | null
          if (!ncPipe) throw new Error('AVWorker.ncPipe not initialized')
          ncPipe.postMessage({
            command: 'avoffer',
            data: { type: this.datatype, ...ostatus }
          })
          this.lastoffersend = Date.now()
        }
      }
      avoffersend()

      if (this.adOutgoing) clearInterval(this.adOutgoing)
      let offerinterval = 1000 * 2
      if (this.datatype === 'audio') offerinterval = 100
      this.adOutgoing = setInterval(avoffersend, offerinterval) // ms, especially important for audio
    } catch (error) {
      console.log(
        'type',
        this.datatype,
        ' build outgoing pipeline error',
        error
      )
    }
  }

  private async reconnect(quality: number): Promise<void> {
    const avtransport = AVTransport.getInterface()
    if (!avtransport) throw new Error('AVTransport not initialized')
    console.log('reconnect input processor for qual:', quality)
    let pending = this.streamDest.get(quality)
    if (!pending) {
      // we are first to reconnect
      pending = Promise.withResolvers<WebTransportBidirectionalStream>()
      this.streamDest.set(quality, pending)
    } else {
      if (this.initialconnect[quality]) {
        delete this.initialconnect[quality]
      } else {
        // someone else is reconnecting
        try {
          await pending.promise
        } catch (error) {
          console.log('problem waiting for other reconnect:', error)
        }
        return
      }
    }

    let newstream: WebTransportBidirectionalStream | undefined
    while (!newstream) {
      try {
        newstream = await avtransport.getIncomingStream()
        // it pipeline already build reconnected
      } catch (error) {
        console.log(
          'type',
          this.datatype,
          'qual:',
          quality,
          ' getIncomingStream failed rDS, retry',
          error
        )
      }
      if (!newstream)
        await new Promise<void>((resolve) =>
          setTimeout(() => {
            console.log(
              'type',
              this.datatype,
              'qual:',
              quality,
              'getIncomingStream waiter'
            )
            resolve()
          }, 2000)
        )
    }
    console.log(
      'type',
      this.datatype,
      'qual:',
      quality,
      'reconnect new stream',
      newstream
    )
    pending.resolve(newstream)
    this.streamDest.delete(quality)
  }

  async setDestId(id: string): Promise<void> {
    // dest is our id
    this.destid = id
    try {
      const reconprom: Promise<void>[] = []
      for (const qual of this.qualities) {
        console.log('setDestId reconnect', qual, id)
        reconprom.push(this.reconnect(qual))
      }
      await Promise.all(reconprom)
    } catch (error) {
      console.log('reconnect with DestId failed', id, ':', error)
    }
  }
}

export type AVVideoOutputKey = number | 'scene'

export interface AVVideoInputProcessorOptions extends AVInputProcessorOptions<VideoFrame> {
  screenshare?: boolean
}

export type SwitchVideoInputOptions = Omit<
  AVInputProcessorOptions<VideoFrame>,
  'webworkid'
>

export class AVVideoInputProcessor extends AVInputProcessor<
  VideoFrame,
  AVVideoOutputKey,
  AVOneFrameToManyScaler<AVVideoOutputKey>,
  AVVideoEncoder
> {
  private sceneDetect?: boolean
  private sceneDetector?: AVFrameSceneChange

  constructor(args: AVVideoInputProcessorOptions) {
    super(args)

    this.qualmax = 0
    if (!args.screenshare) {
      this.qualities = [1, 2]
      this.datatype = 'video'
      this.lowerframerate = 14
      this.minimalframerate = 10
      this.maxSkippedFrames = 5 // video should tolerate this
    } else {
      this.qualities = [0] // here are skipped frames the right way
      this.datatype = 'screen'
      this.lowerframerate = 14
      this.minimalframerate = 5
      this.maxSkippedFrames = 10 // screen should tolerate this
      this.sceneDetect = true
    }

    this.initPipeline()
  }

  changeOff(off: boolean): void {
    if (this.track) {
      // we have the track
      this.track.enabled = !off
    }
    this.multscaler.changeOff(off)
  }

  changeBackgroundRemover({
    off,
    color,
    type
  }: ChangeBackgroundRemoverOptions): void {
    this.multscaler.changeBackgroundRemover({ off, color, type })
  }

  switchVideoInput(args: SwitchVideoInputOptions): void {
    // may be move to base class and rename to switchInput?
    this.inputstream
      ?.cancel()
      .catch((error) => console.log('Error cancel videoinpustream:', error))
    if (args.track) {
      const { track, off } = args
      // we have the track
      this.newTrack({ track, off })
    } else {
      this.inputstream = args.inputstream
    }
    if (!this.inputstream) throw new Error('inputstream not set')
    this.inputstream
      .pipeTo(this.multscaler.writable, {
        preventClose: true,
        preventAbort: true
      })
      .catch((error) => console.log('Error pipeTo videoinpustream:', error))
  }

  protected override initPipeline(): void {
    super.initPipeline()
    const outputwidth: Partial<Record<AVVideoOutputKey, number>> = {}
    const qualities =
      this.datatype === 'screen' ? screenQualities : videoQualities
    this.qualities.forEach((el) => (outputwidth[el] = qualities[el].width))
    const outputlevel: AVVideoOutputKey[] = [...this.qualities]
    const outputlevelmain = this.qualities[0]
    if (this.sceneDetect) {
      outputlevel.unshift('scene') // scene detector

      outputwidth.scene = 160
    }
    this.multscaler = new AVOneFrameToManyScaler<AVVideoOutputKey>({
      outputlevel,
      outputlevelmain, // the blocking one
      outputwidth
    })

    this.multscaler.setMaxOutputLevel(this.qualmax /* best quality is 1 */)
    this.multscaler.setSkipframeCallback(this.skipframe)

    for (const qual of this.qualities) {
      this.encoder[qual] = new AVVideoEncoder({
        bitrate: qualities[qual].bitrate,
        framerate: qualities[qual].framerate
      })
    }
    if (this.sceneDetect) {
      this.sceneDetector = new AVFrameSceneChange()
    }
  }

  protected override async offerStatus(): Promise<AVOfferStatus | undefined> {
    if (this.sceneDetector) {
      const now = Date.now()
      if (
        now - this.sceneDetector.minorReportTime < 4000 &&
        now - this.lastoffersend > 5000
      ) {
        return { miScChg: true }
      } else {
        return undefined
      }
    }
    return {}
  }

  override buildOutgoingPipeline(): void {
    super.buildOutgoingPipeline()
    if (this.sceneDetect && this.sceneDetector) {
      const curstream = this.multscaler.readable.scene
      // encoder
      const pipeTos: Promise<void>[] = []
      pipeTos.push(curstream.pipeTo(this.sceneDetector.writable))
      Promise.all(pipeTos).catch((error) => {
        console.log('Problem in pipetos buildOutgoingPipeline AVIP', error)
      })
    }
  }
}

export type AVAudioInputProcessorOptions = AVInputProcessorOptions<AudioData>

export type SwitchAudioMicrophoneOptions = Omit<
  AVInputProcessorOptions<AudioData>,
  'webworkid'
>

export class AVAudioInputProcessor extends AVInputProcessor<
  AudioData,
  number,
  AVOneToManyCopy<AudioData, number>,
  AVAudioEncoder
> {
  private dbQueries: PromiseWithResolvers<number>[]

  constructor(args: AVAudioInputProcessorOptions) {
    super(args)

    this.qualities = [0, 1]
    this.qualmax = 0
    this.datatype = 'audio'
    // tweak these, opus default is 20 ms, means 50 fps
    this.lowerframerate = 14
    this.minimalframerate = 10
    this.maxSkippedFrames = 0 // one frame is already too much for audio

    this.dbQueries = []

    this.initPipeline()
  }

  switchAudioMicrophone(args: SwitchAudioMicrophoneOptions): void {
    this.inputstream
      ?.cancel()
      .catch((error) => console.log('Error cancel audio inputstream:', error))
    if (args.track) {
      const { track, off } = args
      // we have the track
      this.newTrack({ track, off })
    } else {
      this.inputstream = args.inputstream
    }
    if (!this.inputstream) throw new Error('inputstream not set')
    this.inputstream
      .pipeTo(this.multscaler.writable, {
        preventClose: true,
        preventAbort: true
      })
      .catch((error) => console.log('Error pipeTo audio inputstream:', error))
  }

  changeMute(muted: boolean): void {
    if (this.track) {
      // we have the track
      this.track.enabled = !muted
    }
    this.multscaler.changeMute(muted)
  }

  protected override initPipeline(): void {
    super.initPipeline()
    this.multscaler = new AVOneToManyCopy<AudioData, number>({
      outputlevel: this.qualities,
      outputlevelmain: this.qualities[0] // the blocking one
    })
    this.multscaler.setSkipframeCallback(this.skipframe)

    this.multscaler.setMaxOutputLevel(this.qualmax /* best quality is 1 */)

    for (const qual of this.qualities) {
      this.encoder[qual] = new AVAudioEncoder({
        bitrate: audioQualities[qual].bitrate
      })
    }
  }

  protected override async offerStatus(): Promise<AVOfferStatus | undefined> {
    const deferred = Promise.withResolvers<number>()
    this.dbQueries.push(deferred)
    const worker = AVWorker.getWorker()
    worker?.sendMessage({
      task: 'getDbMax',
      webworkid: this._webworkid
    })

    const db = await deferred.promise

    if (Date.now() - this.lastoffersend > 5000 || db > -70) return { db }
    else return undefined
  }

  reportDb(db: number): void {
    const deferred = this.dbQueries.shift()
    // console.log('reportDB')
    if (deferred) deferred.resolve(db)
  }
}
export type AVOutputProcessorOptions = AVProcessorOptions

export abstract class AVOutputProcessor<
  FrameType extends VideoFrame | AudioData = VideoFrame | AudioData,
  EncodedChunkType extends EncodedVideoChunk | EncodedAudioChunk =
    EncodedVideoChunk | EncodedAudioChunk,
  DecoderType extends AVDecoder<EncodedChunkType, FrameType> = AVDecoder<
    EncodedChunkType,
    FrameType
  >
> extends AVProcessor {
  protected datatype!: AVDataType
  protected outputwritable?: WritableStream<FrameType>
  protected decrypt!: AVDecrypt<EncodedChunkType>
  protected decoder: DecoderType | null = null

  private deframer: AVDeFramer
  private inputctrlframer: BsonFramer<AVInputControlMessage>
  private inputctrlframerwriter?: WritableStreamDefaultWriter<AVInputControlMessage>
  private initialconnect?: PromiseWithResolvers<void>

  private qualityStatsInt: AVQualityStatsInternal
  private qcs?: AVQualityInfo

  private scmqueue: AVInputControlMessage[]
  private running: boolean
  private closePipes?: AVClosePipesCallback
  private nopint?: ReturnType<typeof setInterval>
  private srcid?: string
  private lastqualityProblem?: number
  private lastqualityUpgrade?: number

  constructor(args: AVOutputProcessorOptions) {
    super(args)

    this.qualityInspect = this.qualityInspect.bind(this)
    this.inputGone = this.inputGone.bind(this)

    this.deframer = new AVDeFramer(/* { type: 'video' } */)
    this.deframer.setFrameInspector(this.qualityInspect)
    this.deframer.setGoneCallback(this.inputGone)
    this.inputctrlframer = new BsonFramer<AVInputControlMessage>()

    this.qualityStatsInt = {
      lasttime: 0,
      senddata: 0,
      frames: 0,
      lastframetimeSender: 0n,
      lastframetimeReceiver: 0,
      jitter: 0,
      framedelta: 0
    }

    this.scmqueue = []
    this.running = true
  }

  close(): void {
    this.running = false
    if (this.closePipes) this.closePipes()
    const codec = this.decoder
    if (codec) {
      codec.close()
      this.decoder = null
    }
  }

  finalize(): void {
    clearInterval(this.nopint)
    this.close()
  }

  private decreaseQuality(): void {
    this.sendControlMessage({
      task: 'decQual'
    })
  }

  private increaseQuality(): void {
    this.sendControlMessage({
      task: 'incQual'
    })
  }

  private async processMessages(): Promise<void> {
    if (!this.inputctrlframerwriter) {
      throw new Error('inputctrlframerwriter not initialized')
    }
    while (this.scmqueue.length > 0) {
      const current = this.scmqueue[0]
      console.log('processMessage b4', JSON.stringify(current))
      try {
        await this.inputctrlframerwriter.write(current)
        console.log('processMessage bat', JSON.stringify(current))
        this.scmqueue.shift()
      } catch (error) {
        console.log('processMessage error', error)
      }
    }
  }

  private sendControlMessage(mess: AVInputControlMessage): void {
    this.scmqueue.push(mess)
    if (this.scmqueue.length === 1) {
      this.processMessages().catch((error) => {
        console.log('error processMessages', error)
      })
    }
  }

  private qualityInspect(frame: AVDeframedChunk): void {
    const qci = this.qualityStatsInt
    const sendertime = frame.framedata.timestamp
    const receivetime = Date.now()

    const deltatime = receivetime - qci.lasttime
    if (!qci.lasttime || deltatime > 1000) {
      const qualinfo: AVQualityInfo = {
        /* quality, */
        bytesPerSecond: (qci.senddata / deltatime) * 1000,
        framesPerSecond: (qci.frames / deltatime) * 1000,
        frameJitter: Math.sqrt(qci.jitter) / qci.frames,
        timePerFrame: qci.framedelta / qci.frames
      }
      this.handleQualityControl(qualinfo)
      qci.lasttime = receivetime
      qci.senddata = 0
      qci.frames = 0
      qci.jitter = 0
      qci.framedelta = 0
    }
    qci.frames++
    const senderdelta = Number((sendertime - qci.lastframetimeSender) / 1000n)

    const receiverdelta = receivetime - qci.lastframetimeReceiver
    qci.jitter += (senderdelta - receiverdelta) * (senderdelta - receiverdelta)
    qci.framedelta += senderdelta
    qci.lastframetimeSender = sendertime
    qci.lastframetimeReceiver = receivetime
    qci.senddata += frame.data.byteLength
  }

  private handleQualityControl(qualinfo: AVQualityInfo): void {
    console.log(
      'wwid',
      this._webworkid,
      'type',
      this.datatype,
      'in quality ',
      qualinfo.quality,
      ' info bytes per sec:',
      qualinfo.bytesPerSecond,
      ' frames: ',
      qualinfo.framesPerSecond,
      ' jitter:',
      qualinfo.frameJitter,
      ' framedelta:',
      qualinfo.timePerFrame
    )

    this.qcs = qualinfo

    // check for problems
    const now = Date.now()
    let problem = false
    let upgrade = true
    const notscreen = this.datatype !== 'screen'
    const curqual = this.qcs
    if (curqual.framesPerSecond < 10 && notscreen) problem = true
    if (curqual.frameJitter / qualinfo.timePerFrame > 0.8 && notscreen)
      problem = true

    if (curqual.framesPerSecond < 14 && notscreen) upgrade = false
    if (curqual.frameJitter / qualinfo.timePerFrame > 0.04 && notscreen)
      upgrade = false

    if (problem) {
      delete this.lastqualityUpgrade
      if (!this.lastqualityProblem) this.lastqualityProblem = now
      else if (now - this.lastqualityProblem > 3000) {
        // we act after 3 seconds
        delete this.lastqualityProblem
        this.decreaseQuality()
      }
    } else {
      delete this.lastqualityProblem
      if (upgrade) {
        if (!this.lastqualityUpgrade) this.lastqualityUpgrade = now
        else if (now - this.lastqualityUpgrade > 8000) {
          // we act after 20 seconds
          delete this.lastqualityUpgrade
          this.increaseQuality()
        }
      } else {
        delete this.lastqualityUpgrade
      }
    }
  }

  buildIncomingPipeline(): void {
    try {
      if (!this.decoder) throw new Error('decoder not initialized')
      const initialconnect = Promise.withResolvers<void>()
      if (!this.srcid) this.initialconnect = initialconnect
      else initialconnect.resolve()

      const pipeTos: Promise<void>[] = []

      const deframerstream = this.deframer.readable
      pipeTos.push(
        deframerstream.pipeTo(
          this.decrypt.writable as WritableStream<AVDeframedChunk>
        )
      )
      const decryptstream = this.decrypt.readable
      pipeTos.push(decryptstream.pipeTo(this.decoder.writable))
      const decoderstream = this.decoder.readable

      if (this.outputwritable) {
        pipeTos.push(decoderstream.pipeTo(this.outputwritable))
      }
      Promise.all(pipeTos).catch((error) => {
        console.log('Problem in pipetos buildIncomingPipeline', error)
      })
      this.inputctrlframerwriter = this.inputctrlframer.writable.getWriter()

      const pipesMaker = (): void => {
        this.bidiStreamToLoop({
          bidiStream: async () => {
            /* function for getting the input Stream */
            if (!this.running) return undefined
            const avtransport = AVTransport.getInterface()
            if (!avtransport) throw new Error('AVTransport not initialized')
            let newstream: WebTransportBidirectionalStream | undefined
            while (!newstream) {
              try {
                newstream = await avtransport.getIncomingStream()
                // it pipeline already build reconnected
              } catch (error) {
                console.log(
                  'type',
                  this.datatype,
                  ' getIncomingStream failed rDS, retry in 5 seconds',
                  error
                )
              }
              if (!newstream)
                await new Promise<void>((resolve) => setTimeout(resolve, 5000))
            }
            return newstream
          },
          reset: async () => {
            try {
              this.deframer.reset()
              await initialconnect.promise
              if (!this.srcid) {
                throw new Error('srcid not set')
              }
              const tickets = await this.getTickets({
                id: this.srcid,
                dir: 'in'
              })
              if (!tickets) {
                await new Promise<void>((resolve) => {
                  // take a break
                  setTimeout(resolve, 5000)
                })
                throw new Error(
                  `no tickets in retry after 5 seconds type ${this.datatype} srcid ${this.srcid}`
                )
              }
              this.scmqueue.length = 0
              this.inputctrlframer.reset()
              this.sendControlMessage({
                command: 'configure',
                dir: 'outgoing', // routers perspective
                tickets,
                type: this.datatype
              })
            } catch (error) {
              console.log('problem reset output', error)
              throw new Error('Resetoutput failed')
            }
          },
          inputStream: () => this.inputctrlframer,
          outputStream: () => this.deframer,
          tag: 'incoming ' + this.datatype,
          running: () => this.running,
          setClosePipes: (closefunc) => {
            this.closePipes = closefunc
          }
        })
      }
      pipesMaker()
      if (this.nopint) clearInterval(this.nopint)
      this.nopint = setInterval(() => {
        console.log('send nop')
        this.sendControlMessage({
          command: 'nop'
        })
      }, 4000)
    } catch (error) {
      console.log('build incoming pipeline error', error)
    }
  }

  private inputGone(): void {
    console.log(
      'Input gone, simulate a setSrcId to trigger new ticketing',
      this.srcid
    )
    this.setSrcId(this.srcid, true).catch((error) => {
      console.log('inputGone setSrcId problem', error)
    })
  }

  async setSrcId(id: string | undefined, forceChange?: boolean): Promise<void> {
    // dest is our id
    const changed = this.srcid !== id || !!forceChange
    this.srcid = id
    console.log('srcId', id, this.datatype, changed)
    if (changed) {
      if (this.initialconnect) {
        const res = this.initialconnect.resolve
        delete this.initialconnect
        res()
      } else {
        try {
          let tickets: AVTicket[] | null | undefined
          while (!tickets && this.srcid === id && this.srcid) {
            try {
              tickets = await this.getTickets({ id: this.srcid, dir: 'in' })
            } catch (error) {
              console.log('srcID ticket problem:', error)
            }
            if (!tickets) {
              console.log('setSrcID ticket not found retry')
              await new Promise<void>((resolve /*, reject*/) =>
                setTimeout(resolve, 5000)
              )
            }
          }
          console.log('srcId', {
            task: 'chgId',
            tickets
          })
          this.sendControlMessage({
            task: 'chgId',
            tickets: tickets ?? undefined
          })
        } catch (error) {
          console.log('problem in setSrcId', this.srcid, this.datatype, error)
        }
      }
    }
  }
}

export interface AVAudioOutputProcessorOptions extends AVOutputProcessorOptions {
  writable?: WritableStream<AudioData>
  port?: MessagePort
}

export class AVAudioOutputProcessor extends AVOutputProcessor<
  AudioData,
  EncodedAudioChunk,
  AVAudioDecoder
> {
  private audioport?: MessagePort

  // Output means output to screen
  constructor(args: AVAudioOutputProcessorOptions) {
    super(args)
    this.datatype = 'audio'

    this.writeframe = this.writeframe.bind(this)

    if (args.writable) {
      this.outputwritable = args.writable
    } else if (args.port) {
      this.audioport = args.port
      this.audioport.postMessage({
        message: 'Test message constrcutor'
      } satisfies AVAudioOutputMessage)
      this.outputwritable = new WritableStream<AudioData>({
        write: this.writeframe
      })
    } else {
      throw new Error('Neither port or writable specified')
    }

    this.decrypt = new AVDecrypt<EncodedAudioChunk>({
      chunkMaker: (arg) => createEncodedAudioChunk(arg),
      keyStore: KeyStore.getKeyStore()
    })

    this.decoder = new AVAudioDecoder()
  }

  private writeframe(frame: AudioData /*, controller*/): void {
    if (this.audioport) {
      // an AudioData Object seems to be not transferable to an AudioWorklet
      const {
        duration,
        // format,
        numberOfChannels,
        numberOfFrames,
        sampleRate,
        timestamp
      } = frame
      const data = Array.from(
        { length: numberOfChannels },
        () => new Float32Array(numberOfFrames)
      )
      data.forEach((value, index) =>
        frame.copyTo(value, { planeIndex: index, format: 'f32-planar' })
      )
      const message: AVAudioOutputMessage = {
        frame: {
          data,
          duration,
          format: 'f32-planar',
          numberOfChannels,
          numberOfFrames,
          sampleRate,
          timestamp
        }
      }
      this.audioport.postMessage(
        message,
        data.map((x) => x.buffer)
      )
    }
    frame.close()
  }
}

export interface AVVideoOutputProcessorOptions extends AVOutputProcessorOptions {
  screenshare?: boolean
}

export class AVVideoOutputProcessor extends AVOutputProcessor<
  VideoFrame,
  EncodedVideoChunk,
  AVVideoDecoder
> {
  private outputrender?: AVVideoRenderInt

  // Output means output to screen
  constructor(args: AVVideoOutputProcessorOptions) {
    super(args)
    if (!args.screenshare) {
      this.datatype = 'video'
    } else {
      this.datatype = 'screen'
    }

    this.writeframe = this.writeframe.bind(this)

    this.outputwritable = new WritableStream<VideoFrame>({
      write: this.writeframe
    })

    this.decrypt = new AVDecrypt<EncodedVideoChunk>({
      chunkMaker: (arg) => {
        const init: EncodedVideoChunkInit = { ...arg, transfer: [] }
        const data = init.data
        if (data) {
          if (data instanceof ArrayBuffer) {
            init.transfer?.push(data)
          } else if (ArrayBuffer.isView(data)) {
            init.transfer?.push(data.buffer as ArrayBuffer)
          }
        }
        return new EncodedVideoChunk(init)
      },
      keyStore: KeyStore.getKeyStore()
    })

    this.decoder = new AVVideoDecoder()
  }

  private writeframe(frame: VideoFrame /*, controller*/): void {
    if (
      this.outputrender &&
      this.outputrender.ctx &&
      this.outputrender.offscreen
    ) {
      const offscreen = this.outputrender.offscreen
      const ctx = this.outputrender.ctx
      if (frame.displayWidth > 0 && frame.displayHeight > 0) {
        const targetHeight = Math.max(
          1,
          Math.round(
            (offscreen.width * frame.displayHeight) / frame.displayWidth
          )
        )
        if (offscreen.height !== targetHeight) {
          offscreen.height = targetHeight
        }
      }
      /* console.log(
        'frame',
        offscreen.width,
        offscreen.height,
        frame.codedWidth,
        frame.codedHeight,
        frame.displayWidth,
        frame.displayHeight,
        frame
      ) */
      // offscreen.height = config.codedHeight;
      // offscreen.width = config.codedWidth;
      ctx.drawImage(frame, 0, 0, offscreen.width, offscreen.height)
    }
    frame.close()
  }

  setOutputRender(render: AVVideoRenderInt): void {
    this.outputrender = render
  }
}
