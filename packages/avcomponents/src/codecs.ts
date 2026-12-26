/*
    Fails Components (Fancy Automated Internet Lecture System - Components)
    Copyright (C)  2022- (FAILS Components)  Marten Richter <marten.richter@freenet.de>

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

/* global EncodedAudioChunkInit, AudioDataInit, CodecState, VideoEncoderConfig, VideoDecoderConfig, AudioDecoderConfig */

import type {
  AVChunkMetadata,
  AVDecoderConfig,
  AVDecryptedChunk
} from './crypt.ts'

let AudioDecoder: typeof globalThis.AudioDecoder | undefined
let AudioEncoder: typeof globalThis.AudioEncoder | undefined
let EncodedAudioChunk: typeof globalThis.EncodedAudioChunk | undefined
let AudioData: typeof globalThis.AudioData | undefined

let LibAVlib: unknown

const loadPolyfills = async (): Promise<void> => {
  let decoderPoly = false
  let encoderPoly = false

  if (!('AudioDecoder' in globalThis)) {
    decoderPoly = true
  } else {
    decoderPoly = false
    AudioDecoder = globalThis.AudioDecoder
    EncodedAudioChunk = globalThis.EncodedAudioChunk
  }

  if (!('AudioEncoder' in globalThis)) {
    encoderPoly = true
  } else {
    encoderPoly = false
    AudioEncoder = globalThis.AudioEncoder
    AudioData = globalThis.AudioData
  }
  if (decoderPoly || encoderPoly) {
    if (!globalThis.LibAV)
      globalThis.LibAV = { /* getFiles, */ nolibavworker: true } // the imported lib needs this
    LibAVlib = await import('libav.js/dist/libav-4.8.6.0.1-opus.js')
    console.log('LibAV loaded', LibAVlib, globalThis.LibAV)
    const target = globalThis.LibAV.target?.()
    let wasmUrl: string, jsUrl: string
    switch (target) {
      case 'simd':
        ;({ wasmUrl, jsUrl } = await import('./libavimports/libavwasmsimd.ts'))
        break
      case 'thrsimd':
        ;({ wasmUrl, jsUrl } =
          await import('./libavimports/libavwasmthrsimd.ts'))
        break
      case 'thr':
        ;({ wasmUrl, jsUrl } = await import('./libavimports/libavwasmthr.ts'))
        break
      case 'wasm':
        ;({ wasmUrl, jsUrl } = await import('./libavimports/libavwasmwasm.ts'))
        break
      default:
        throw new Error('Libav target not defined:' + target)
    }

    globalThis.LibAV.wasmurl = wasmUrl

    globalThis.LibAV.toImport = jsUrl

    globalThis.LibAV.importedjs = await import(
      /* @vite-ignore */ globalThis.LibAV.toImport
    )

    const LibAVWebCodecs = await import('libavjs-webcodecs-polyfill')
    console.log('Ponyfill loaded' /* , LibAVWebCodecs */)
    await LibAVWebCodecs.load({ polyfill: false })
    if (decoderPoly) {
      AudioDecoder =
        LibAVWebCodecs.AudioDecoder as unknown as typeof globalThis.AudioDecoder
      EncodedAudioChunk =
        LibAVWebCodecs.EncodedAudioChunk as unknown as typeof globalThis.EncodedAudioChunk
    }
    if (encoderPoly) {
      AudioEncoder =
        LibAVWebCodecs.AudioEncoder as unknown as typeof globalThis.AudioEncoder
      AudioData =
        globalThis.AudioData ??
        (LibAVWebCodecs.AudioData as unknown as typeof globalThis.AudioData)
    }
  }
}

let scalabilityModeSupported = false
const scalabilityModes: ('L1T3' | 'L1T2')[] = []
if ('VideoEncoder' in globalThis) {
  VideoEncoder.isConfigSupported({
    codec: 'avc1.420034', // aka h264, maybe add profile
    avc: {
      format: 'annexb'
    },
    framerate: 25,
    displayWidth: 1280,
    displayHeight: 720,
    width: 1280,
    height: 720,
    // hardwareAcceleration: 'prefer-hardware',
    bitrate: 2000000,
    scalabilityMode: 'L1T3',
    latencyMode: 'realtime'
  })
    .then(({ supported /*, config */ }) => {
      console.log('L1T3 mode supported', supported)
      if (supported) {
        scalabilityModeSupported = true
        scalabilityModes.push('L1T3')
      }
    })
    .catch((error) => {
      console.log('Testing encoder properties failed', error)
    })
  VideoEncoder.isConfigSupported({
    codec: 'avc1.420034', // aka h264, maybe add profile
    avc: {
      format: 'annexb'
    },
    framerate: 25,
    displayWidth: 1280,
    displayHeight: 720,
    width: 1280,
    height: 720,
    // hardwareAcceleration: 'prefer-hardware',
    bitrate: 2000000,
    scalabilityMode: 'L1T2',
    latencyMode: 'realtime'
  })
    .then(({ supported /*, config*/ }) => {
      console.log('L1T2 mode supported', supported)
      if (supported) {
        scalabilityModeSupported = true
        scalabilityModes.push('L1T2')
      }
    })
    .catch((error) => {
      console.log('Testing encoder properties failed', error)
    })
}
const AVComponentsLoaded: Promise<void> = loadPolyfills().catch((error) => {
  console.log('Problem loading AV polyfills', error)
})

export const createEncodedAudioChunk = (
  input: EncodedAudioChunkInit
): EncodedAudioChunk => {
  if (!EncodedAudioChunk) {
    throw new Error('EncodedAudioChunk is not loaded')
  }
  const init: EncodedAudioChunkInit & { transfer: ArrayBuffer[] } = {
    ...input,
    transfer: []
  }
  const data = init.data
  if (data) {
    if (data instanceof ArrayBuffer) {
      init.transfer.push(data)
    } else if (ArrayBuffer.isView(data) && data.buffer instanceof ArrayBuffer) {
      init.transfer.push(data.buffer)
    }
  }
  return new EncodedAudioChunk(init)
}

export const createAudioData = (input: AudioDataInit): AudioData => {
  if (!AudioData) {
    throw new Error('AudioData is not loaded')
  }
  return new AudioData(input)
}

export interface AVCodecOptions {
  highWaterMarkReadable?: number
  highWaterMarkWritable?: number
}

interface AVCodecHandle {
  readonly state: CodecState
  flush(): Promise<void>
  close(): void
}

interface AVEncoderHandle extends AVCodecHandle {
  readonly encodeQueueSize: number
}

interface AVDecoderHandle<EncodedFrame> extends AVCodecHandle {
  readonly decodeQueueSize: number
  decode(chunk: EncodedFrame): void
}

export interface AVEncodedChunk<
  OutputFrame = EncodedVideoChunk | EncodedAudioChunk
> {
  frame: OutputFrame
  metadata?: AVChunkMetadata
}

export interface AVVideoEncoderOptions extends AVCodecOptions {
  bitrate: number
  framerate: number
}

export interface AVAudioEncoderOptions extends AVCodecOptions {
  bitrate: number
}

interface AVVideoEncoderState {
  displayHeight?: number
  displayWidth?: number
  height?: number
  width?: number
}

interface AVAudioEncoderState {
  sampleRate?: number
  numberOfChannels?: number
}

abstract class AVCodec<
  InputChunk,
  OutputChunk,
  CodecInstance extends AVCodecHandle
> {
  protected codec?: CodecInstance
  private highWaterMarkReadable: number
  private highWaterMarkWritable: number
  private _writable: WritableStream<InputChunk>
  private _readable: ReadableStream<OutputChunk>
  protected readableController?: ReadableStreamDefaultController<OutputChunk>
  private pendingwrit?: PromiseWithResolvers<void>

  constructor(args?: AVCodecOptions) {
    this.write = this.write.bind(this)
    this.startReadable = this.startReadable.bind(this)
    this.pullReadable = this.pullReadable.bind(this)
    this.closeWritable = this.closeWritable.bind(this)

    this.highWaterMarkReadable = args?.highWaterMarkReadable || 2
    this.highWaterMarkWritable = args?.highWaterMarkWritable || 2

    this._writable = new WritableStream<InputChunk>(
      {
        start(/*controller*/) {},
        write: this.write,
        close: this.closeWritable,
        abort(/*reason*/) {}
      },
      { highWaterMark: this.highWaterMarkWritable }
    )
    this._readable = new ReadableStream<OutputChunk>(
      {
        start: this.startReadable,
        pull: this.pullReadable
      },
      { highWaterMark: this.highWaterMarkReadable }
    )
  }

  abstract get type(): 'video' | 'audio'

  get writable(): WritableStream<InputChunk> {
    return this._writable
  }

  get readable(): ReadableStream<OutputChunk> {
    return this._readable
  }

  close(): void {
    if (this.codec) {
      this.codec.close()
      delete this.codec
    }
  }

  private startReadable(
    controller: ReadableStreamDefaultController<OutputChunk>
  ): void {
    this.readableController = controller
  }

  private async closeWritable(/*controller*/): Promise<void> {
    if (this.codec) {
      await this.codec.flush()
      this.codec.close()
    }
  }

  private pullReadable(/*controller*/): void {
    this.checkResPendingWrit()
  }

  protected checkResPendingWrit(): void {
    if (
      (this.readableController &&
        (this.readableController.desiredSize ?? 0) <= 0) ||
      this.codecFull() ||
      !this.readableController
    ) {
      return
    }

    if (this.pendingwrit) {
      const res = this.pendingwrit.resolve
      delete this.pendingwrit
      res()
    }
  }

  private async write(chunk: InputChunk): Promise<void> {
    if (!chunk) return
    if (!this.codec) return
    if (this.codec.state === 'closed') {
      await this.recreateCodec()
    }
    this.codecOnWrite(chunk)

    const codecprom = this.codecProcess(chunk)

    if (
      (this.readableController &&
        (this.readableController.desiredSize ?? 0) <= 0) ||
      this.codecFull() ||
      !this.readableController
    ) {
      if (this.pendingwrit) throw new Error('No more then one pending writ')
      this.pendingwrit = Promise.withResolvers<void>()
      await this.pendingwrit.promise
    }
    await codecprom
  }

  protected abstract recreateCodec(): Promise<void>

  protected abstract codecFull(): boolean

  protected abstract codecProcess(chunk: InputChunk): Promise<void>

  protected codecOnWrite(_chunk: InputChunk): void {}
}

abstract class AVEncoder<
  InputFrame,
  OutputFrame,
  CodecInstance extends AVEncoderHandle,
  EncoderState extends object,
  DecoderConfig extends AVDecoderConfig = AVDecoderConfig
> extends AVCodec<InputFrame, AVEncodedChunk<OutputFrame>, CodecInstance> {
  protected curcodec: string | null
  protected lastDecConf: DecoderConfig | null
  protected cur: EncoderState

  constructor(args?: AVCodecOptions) {
    super(args)
    this.curcodec = null
    this.lastDecConf = null
    this.cur = {} as EncoderState
  }

  protected async recreateCodec(): Promise<void> {
    this.cur = {} as EncoderState
  }

  protected codecFull(): boolean {
    return (this.codec?.encodeQueueSize ?? 0) > 2
  }

  protected async output(
    frame: OutputFrame,
    mdata?: AVChunkMetadata<DecoderConfig>
  ): Promise<void> {
    const metadata = mdata
    if (metadata && metadata.decoderConfig) {
      const newDecoderConfig = metadata.decoderConfig
      // check if we should remove the decoderConfig
      if (!this.lastDecConf) {
        this.lastDecConf = newDecoderConfig
      } else {
        const oldDecoderConfig = this.lastDecConf
        const kold = Object.keys(oldDecoderConfig) as (keyof DecoderConfig)[]
        const knew = Object.keys(newDecoderConfig) as (keyof DecoderConfig)[]
        let unequal = false

        if (kold.length !== knew.length) {
          unequal = true
        }

        for (const key of kold) {
          if (key !== 'description') {
            if (oldDecoderConfig[key] !== newDecoderConfig[key]) {
              unequal = true
              break
            }
          } else {
            const descOld = oldDecoderConfig.description
            const descNew = newDecoderConfig.description
            const bufferOld = descOld
              ? ArrayBuffer.isView(descOld)
                ? descOld.buffer
                : descOld
              : undefined
            const bufferNew = descNew
              ? ArrayBuffer.isView(descNew)
                ? descNew.buffer
                : descNew
              : undefined
            if (!bufferOld !== !bufferNew) {
              unequal = true
              break
            }
            if (bufferOld && bufferNew) {
              if (bufferOld.byteLength !== bufferNew.byteLength) {
                unequal = true
                break
              } else {
                const uOld = new Uint8Array(bufferOld)
                const uNew = new Uint8Array(bufferNew)
                for (let i = 0; i < bufferOld.byteLength; i++) {
                  if (uOld[i] !== uNew[i]) {
                    unequal = true
                    break
                  }
                }
              }
            }
          }
        }
        if (!unequal) {
          delete metadata.decoderConfig
        }
      }
    }
    this.checkResPendingWrit()
    if (this.readableController)
      this.readableController.enqueue({ frame, metadata })
  }
}

export class AVVideoEncoder extends AVEncoder<
  VideoFrame,
  EncodedVideoChunk,
  VideoEncoder,
  AVVideoEncoderState,
  VideoDecoderConfig
> {
  private _type: 'video' = 'video'
  private bitrate: number
  private framerate: number
  private lastkeyframetime: number = 0

  constructor(args: AVVideoEncoderOptions) {
    super(args)

    this.bitrate = args.bitrate
    this.framerate = args.framerate
    this.output = this.output.bind(this)
    this.recreateCodec().catch((error) => {
      console.log('Problem loading VideoEncoder', error)
    })
  }

  get type(): 'video' {
    return this._type
  }

  protected async recreateCodec(): Promise<void> {
    await super.recreateCodec()
    await AVComponentsLoaded
    this.lastkeyframetime = 0
    this.codec = new VideoEncoder({
      output: this.output,
      error(error) {
        console.log('video encoder error', error.name, error.message)
      }
    })
  }

  protected async codecProcess(chunk: VideoFrame): Promise<void> {
    if (!this.codec) throw new Error('VideoEncoder not initialized')
    let keyFrame = false
    /* console.log(
      'codec process',
      chunk.timestamp,
      this.lastkeyframetime + 3000_000
    ) */
    if (
      chunk.timestamp > this.lastkeyframetime + 3000_000 ||
      Math.abs(chunk.timestamp - this.lastkeyframetime) > 4000_0000
    ) {
      keyFrame = true
      this.lastkeyframetime = chunk.timestamp
    }
    this.codec.encode(chunk, { keyFrame })
    chunk.close()
  }

  protected codecOnWrite(chunk: VideoFrame): void {
    if (!this.codec) throw new Error('VideoEncoder not initialized')
    if (
      chunk.displayHeight !== this.cur.displayHeight ||
      chunk.displayWidth !== this.cur.displayWidth ||
      chunk.codedHeight !== this.cur.height ||
      chunk.codedWidth !== this.cur.width
    ) {
      this.curcodec = 'avc1.42402A'
      const config: VideoEncoderConfig = {
        codec: this.curcodec /* 'avc1.420034' */, // aka h264, maybe add profile
        avc: { format: 'annexb' },
        framerate: this.framerate,
        displayWidth: chunk.displayWidth,
        displayHeight: chunk.displayHeight,
        width: chunk.displayWidth,
        height: chunk.displayHeight,
        // hardwareAcceleration: 'prefer-hardware',
        bitrate: this.bitrate,
        latencyMode: 'realtime'
      }
      if (scalabilityModeSupported) {
        if (scalabilityModes.includes('L1T3')) config.scalabilityMode = 'L1T3'
        else if (scalabilityModes.includes('L1T2'))
          config.scalabilityMode = 'L1T2'
      }
      this.codec.configure(config)
      this.lastDecConf = null
      console.log('codec state', this.codec.state)
      this.cur.displayHeight = chunk.displayHeight
      this.cur.displayWidth = chunk.displayWidth
      this.cur.height = chunk.codedHeight
      this.cur.width = chunk.codedWidth
    }
  }
}

export class AVAudioEncoder extends AVEncoder<
  AudioData,
  EncodedAudioChunk,
  AudioEncoder,
  AVAudioEncoderState,
  AudioDecoderConfig
> {
  private _type: 'audio' = 'audio'
  private bitrate: number

  constructor(args: AVAudioEncoderOptions) {
    super(args)

    this.bitrate = args.bitrate

    this.output = this.output.bind(this)
    this.recreateCodec().catch((error) => {
      console.log('Problem creating codec', error)
    })
  }

  get type(): 'audio' {
    return this._type
  }

  protected async recreateCodec(): Promise<void> {
    console.log('recreateCodec Encoder')
    await super.recreateCodec()
    await AVComponentsLoaded
    if (!AudioEncoder) throw new Error('AudioEncoder is not loaded')
    this.codec = new AudioEncoder({
      output: this.output,
      error(error) {
        console.log('audio encoder error', error.name, error.message)
      }
    })
  }

  protected async codecProcess(chunk: AudioData): Promise<void> {
    if (!this.codec) throw new Error('AudioEncoder not initialized')
    this.codec.encode(chunk)
    chunk.close()
  }

  protected codecOnWrite(chunk: AudioData): void {
    if (!this.codec) throw new Error('AudioEncoder not initialized')
    if (
      chunk.sampleRate !== this.cur.sampleRate ||
      chunk.numberOfChannels !== this.cur.numberOfChannels
    ) {
      this.curcodec = 'opus'
      console.log('configure Encoder')
      this.codec.configure({
        codec: this.curcodec /* 'opus' */, // aka opus
        opus: { format: 'opus' },
        sampleRate: chunk.sampleRate,
        numberOfChannels: chunk.numberOfChannels,
        bitrate: this.bitrate
      })
      console.log('audio codec state', this.codec.state)
      this.cur.sampleRate = chunk.sampleRate
      this.cur.numberOfChannels = chunk.numberOfChannels
      this.lastDecConf = null
    }
  }
}

export abstract class AVDecoder<
  EncodedFrame,
  DecodedFrame,
  CodecInstance extends AVDecoderHandle<EncodedFrame> =
    AVDecoderHandle<EncodedFrame>
> extends AVCodec<AVDecryptedChunk<EncodedFrame>, DecodedFrame, CodecInstance> {
  protected configured: boolean = false

  constructor(args?: AVCodecOptions) {
    super(args)

    this.output = this.output.bind(this)
    this.codecOnWrite = this.codecOnWrite.bind(this)
  }

  protected async recreateCodec(): Promise<void> {
    this.configured = false
  }

  protected codecFull(): boolean {
    return (this.codec?.decodeQueueSize ?? 0) > 2
  }

  protected output(frame: DecodedFrame): void {
    this.checkResPendingWrit()
    if (this.readableController) this.readableController.enqueue(frame)
  }

  protected codecOnWrite(chunk: AVDecryptedChunk<EncodedFrame>): void {
    if (!chunk) console.log('no chunk to codecOnWrite Decoder')
    if (!chunk.metadata) console.log('debug metadata', chunk)
    if (
      !this.configured &&
      chunk.metadata &&
      chunk.metadata.decoderConfig &&
      chunk.metadata.decoderConfig.codec
    ) {
      console.log('codecOnWrite', chunk)
      this.codecConfigure(chunk)
      this.configured = true
    }
  }

  protected abstract codecConfigure(chunk: AVDecryptedChunk<EncodedFrame>): void

  protected async codecProcess(
    chunk: AVDecryptedChunk<EncodedFrame>
  ): Promise<void> {
    if (!this.codec) throw new Error('Decoder not initialized')
    try {
      if (this.configured) this.codec.decode(chunk.frame)
      else console.log('codecProcess without configure')
    } catch (error) {
      console.log('codec Process error:', error)
    }
  }
}

export class AVVideoDecoder extends AVDecoder<
  EncodedVideoChunk,
  VideoFrame,
  VideoDecoder
> {
  private _type: 'video' = 'video'

  constructor(args?: AVCodecOptions) {
    super(args)
    this.recreateCodec().catch((error) => {
      console.log('Problem loading VideoDecoder', error)
    })
  }

  get type(): 'video' {
    return this._type
  }

  protected async recreateCodec(): Promise<void> {
    await super.recreateCodec()
    await AVComponentsLoaded
    this.codec = new VideoDecoder({
      output: this.output,
      error(error) {
        console.log('video decoder error', error)
      }
    })
  }

  protected codecConfigure(chunk: AVDecryptedChunk<EncodedVideoChunk>): void {
    if (!this.codec) throw new Error('VideoDecoder not initialized')
    const config = chunk.metadata.decoderConfig
    if (!config) throw new Error('Missing decoderConfig')
    this.codec.configure({
      codec: config.codec,
      optimizeForLatency: true
    })
  }
}

export class AVAudioDecoder extends AVDecoder<
  EncodedAudioChunk,
  AudioData,
  AudioDecoder
> {
  private _type: 'audio' = 'audio'

  constructor(args?: AVCodecOptions) {
    super(args)
    this.recreateCodec().catch((error) => {
      console.log('Problem loading VideoDecoder', error)
    })
  }

  get type(): 'audio' {
    return this._type
  }

  protected async recreateCodec(): Promise<void> {
    await super.recreateCodec()
    await AVComponentsLoaded
    if (!AudioDecoder) throw new Error('AudioDecoder is not loaded')
    this.codec = new AudioDecoder({
      output: this.output,
      error(error) {
        console.log('audio decoder error', error)
      }
    })
  }

  protected codecConfigure(chunk: AVDecryptedChunk<EncodedAudioChunk>): void {
    if (!this.codec) throw new Error('AudioDecoder not initialized')
    const config = chunk.metadata.decoderConfig
    if (
      !config ||
      !('sampleRate' in config) ||
      !('numberOfChannels' in config)
    ) {
      throw new Error('Invalid AudioDecoderConfig')
    }
    this.codec.configure({
      codec: config.codec,
      sampleRate: config.sampleRate, // may be move to metadata, but later
      numberOfChannels: config.numberOfChannels
      // do not add description as this signals ogg.
    })
  }
}
