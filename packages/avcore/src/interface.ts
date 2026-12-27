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

/* global PromiseWithResolvers, Transferable, ConstrainDouble, MediaDeviceKind */

import { MediaStreamTrackProcessor as MediaStreamTrackProcessorPolyfill } from './ponyfills/webcodecs-ponyfills.ts'
import { transferReadableStream } from './ponyfills/transferable-stream-of-transferables.ts'
import Color, { type ColorLike } from 'color'
import type {
  BackgroundRemoverType,
  RGBColor,
  ChangeBackgroundRemoverOptions
} from '@fails-components/avcomponents'
import type {
  AVWorkerIncomingMessage,
  AVWorkerOutgoingMessage,
  AVNetworkControlMessage
} from './worker/avworker.ts'
import type {
  AVTransportStatus,
  AVTransportStatusCallback,
  AVTransportHostInfo,
  AVTransportReliabilityType
} from './worker/transport.ts'

export type {
  AVTransportStatus,
  AVTransportStatusCallback,
  AVTransportHostInfo,
  AVTransportReliabilityType,
  AVWorkerIncomingMessage,
  AVWorkerOutgoingMessage,
  AVNetworkControlMessage,
  BackgroundRemoverType,
  RGBColor,
  ChangeBackgroundRemoverOptions
}

declare global {
  interface DisplayMediaStreamOptions {
    monitorTypeSurfaces?: 'include' | 'exclude'
    preferCurrentTab?: boolean
    selfBrowserSurface?: 'include' | 'exclude'
    surfaceSwitching?: 'include' | 'exclude'
    systemAudio?: 'include' | 'exclude'
  }

  interface MediaTrackConstraintSet {
    cursor?: 'always' | 'motion' | 'never'
    latency?: ConstrainDouble
  }

  interface AudioContext {
    setSinkId?(sinkId: string | { type: 'none' }): Promise<void>
  }
}

interface MediaStreamTrackProcessorInstance {
  readonly readable: ReadableStream<VideoFrame | AudioData>
  readonly isPolyfill?: boolean
}

type MediaStreamTrackProcessorConstructor = new (init: {
  track: MediaStreamTrack
  maxBufferSize?: number
}) => MediaStreamTrackProcessorInstance

// install polyfills, if required
let MediaStreamTrackProcessor: MediaStreamTrackProcessorConstructor
if (!('MediaStreamTrackProcessor' in globalThis)) {
  MediaStreamTrackProcessor = MediaStreamTrackProcessorPolyfill
} else {
  MediaStreamTrackProcessor = (
    globalThis as unknown as {
      MediaStreamTrackProcessor: MediaStreamTrackProcessorConstructor
    }
  ).MediaStreamTrackProcessor
}

// storage options

export function getSetting(key: string): string | null {
  if (AVInterface.userhash) {
    // get user value
    const ret = localStorage.getItem(key + ':' + AVInterface.userhash)
    if (ret !== null) return ret
  } // if it does not exist fall through to default
  return localStorage.getItem(key)
}

export function setSetting(key: string, value: string): void {
  if (AVInterface.userhash) {
    localStorage.setItem(key + ':' + AVInterface.userhash, value)
  }
  return localStorage.setItem(key, value)
}

export interface AVStreamOptions {
  webworkid: number
}

export class AVStream {
  protected readonly webworkid: number
  private readonly avinterf: AVInterface | null

  constructor(args: AVStreamOptions) {
    this.webworkid = args.webworkid
    this.avinterf = AVInterface.interf // hold interface
  }
}

export interface AVDeviceInputStreamOptions extends AVStreamOptions {
  track?: MediaStreamTrack
  deviceId?: string
}

export class AVDeviceInputStream extends AVStream {
  protected track?: MediaStreamTrack
  protected trackEnabled: boolean = false
  protected deviceId?: string

  constructor(args: AVDeviceInputStreamOptions) {
    super(args)
    this.track = args.track
    this.trackEnabled = false
    this.deviceId = args.deviceId
  }

  getDeviceId(): string | undefined {
    return this.deviceId
  }

  close(): void {
    AVInterface.worker.postMessage({
      task: 'close',
      webworkid: this.webworkid
    } satisfies AVWorkerIncomingMessage)
  }

  setDestId(id: string): void {
    // TODO move AVTransport into worker
    AVInterface.worker.postMessage({
      task: 'setDestId',
      webworkid: this.webworkid,
      id
    } satisfies AVWorkerIncomingMessage)
  }

  buildOutgoingPipeline(): void {
    AVInterface.worker.postMessage(
      {
        task: 'buildOutgoingPipeline',
        webworkid: this.webworkid
      } satisfies AVWorkerIncomingMessage,
      []
    )
  }
}

export interface AVVideoInputStreamOptions extends AVDeviceInputStreamOptions {
  screenshare?: boolean
}

export interface VideoBackgroundRemoverOptions {
  off: boolean
  color?: ColorLike
  type?: BackgroundRemoverType
}

export interface SwitchScreencastOptions {
  desktopElement?: boolean
  videoDevice?: MediaDeviceInfo | string
}

interface SwitchTrackOptions {
  track: MediaStreamTrack
  screenshare: boolean
}

export class AVVideoInputStream extends AVDeviceInputStream {
  private _off: boolean = true

  constructor(args: AVVideoInputStreamOptions) {
    super(args)
    this._off = true
  }

  changeBackgroundRemover({
    off,
    color,
    type
  }: VideoBackgroundRemoverOptions): void {
    let rgbColor: RGBColor | undefined
    if (color !== undefined) {
      const c = Color(color).rgb()
      rgbColor = { r: c.red(), g: c.green(), b: c.blue() }
    }
    AVInterface.worker.postMessage({
      task: 'changeBackgroundRemover',
      webworkid: this.webworkid,
      off,
      color: rgbColor,
      type
    } satisfies AVWorkerIncomingMessage)
  }

  videoOff(): void {
    if ((this.track || this.trackEnabled) && !this._off) {
      if (this.track) this.track.enabled = false
      this._off = true
      AVInterface.worker.postMessage({
        task: 'offChange',
        webworkid: this.webworkid,
        off: this._off
      } satisfies AVWorkerIncomingMessage)
    }
  }

  videoOn(): void {
    if ((this.track || this.trackEnabled) && this._off) {
      if (this.track) this.track.enabled = true
      this._off = false
      AVInterface.worker.postMessage({
        task: 'offChange',
        webworkid: this.webworkid,
        off: this._off
      } satisfies AVWorkerIncomingMessage)
    }
  }

  get off(): boolean {
    return this._off
  }

  async switchCamera(id?: string, nosave?: boolean): Promise<void> {
    if (this.track) this.track.stop()
    const deviceId = id !== '' && typeof id !== 'undefined' ? { exact: id } : id
    const mstream = await navigator.mediaDevices.getUserMedia({
      video: {
        deviceId,
        width: 1280,
        height: 720,
        aspectRatio: { ideal: 16 / 9 }
      }
    })

    const track = mstream.getTracks()[0]
    console.log('mtrackobject', track)
    const tsettings = track.getSettings()
    console.log('track settings', tsettings)

    this.deviceId = tsettings.deviceId || id
    if (!nosave && this.deviceId && this.deviceId !== 'default')
      setSetting('failsvideodeviceid', this.deviceId)
    console.log('mstream object', mstream)
    await track.applyConstraints({
      frameRate: 30.0
    })
    console.log('track settings after', track.getSettings())

    this.switchTrack({ track, screenshare: false })
  }

  async switchScreencast({
    desktopElement,
    videoDevice
  }: SwitchScreencastOptions): Promise<void> {
    if (this.track) this.track.stop()

    let mstream: MediaStream
    if (videoDevice) {
      const videoDeviceId =
        typeof videoDevice === 'string' ? videoDevice : videoDevice.deviceId
      mstream = await navigator.mediaDevices.getUserMedia({
        video: {
          deviceId: { exact: videoDeviceId },
          width: 1280,
          height: 720,
          aspectRatio: { ideal: 16 / 9 }
        }
      })
      this.deviceId = videoDeviceId
    } else if (desktopElement) {
      mstream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        monitorTypeSurfaces: 'include',
        preferCurrentTab: false,
        selfBrowserSurface: 'exclude',
        surfaceSwitching: 'exclude',
        systemAudio: 'exclude'
      })
    } else {
      throw new Error('Screencast is neither video nor desktop element')
    }
    console.log('mstream object', mstream)

    const track = mstream.getTracks()[0]
    console.log('mtrackobject', track)
    console.log('track settings', track.getSettings())
    await track.applyConstraints({
      frameRate: 15.0,
      cursor: 'motion'
    })
    console.log('track settings after', track.getSettings())
    this.switchTrack({ track, screenshare: true })
  }

  private switchTrack({ track, screenshare }: SwitchTrackOptions): void {
    if (!AVInterface.mstinworker) {
      const trackprocessor = new MediaStreamTrackProcessor({
        track,
        maxBufferSize: 10
      })
      const readable = transferReadableStream<VideoFrame>(
        trackprocessor.readable as ReadableStream<VideoFrame>,
        trackprocessor.isPolyfill
      )
      if (!this.track) {
        // now we will drop the track to the worker
        AVInterface.worker.postMessage(
          {
            task: 'openVideoInput',
            webworkid: this.webworkid,
            screenshare,
            readable
          } satisfies AVWorkerIncomingMessage,
          [readable]
        )
      } else {
        AVInterface.worker.postMessage(
          {
            task: 'switchVideoInput',
            screenshare,
            webworkid: this.webworkid,
            readable
          } satisfies AVWorkerIncomingMessage,
          [readable]
        )
      }

      this.track = track
      if (this._off) this.track.enabled = false
    } else {
      if (!this.trackEnabled) {
        // now we will drop the track to the worker
        AVInterface.worker.postMessage(
          {
            task: 'openVideoInput',
            webworkid: this.webworkid,
            screenshare,
            track,
            off: this._off
          } satisfies AVWorkerIncomingMessage,
          [track as unknown as Transferable]
        )
      } else {
        AVInterface.worker.postMessage(
          {
            task: 'switchVideoInput',
            screenshare,
            webworkid: this.webworkid,
            track,
            off: this._off
          } satisfies AVWorkerIncomingMessage,
          [track as unknown as Transferable]
        )
      }
      this.trackEnabled = true
    }
  }
}

export type DBUpdateCallback = (db: number) => void

export class AVMicrophoneStream extends AVDeviceInputStream {
  private dbupdate: ReturnType<typeof setInterval>
  private dbCbs: Set<DBUpdateCallback>
  private mute: boolean = true
  private dbHistory: number[]
  private lastdbtime?: number
  private analyser?: AnalyserNode
  private dbdata?: Float32Array<ArrayBuffer>
  private tracksource?: MediaStreamAudioSourceNode

  constructor(args: AVDeviceInputStreamOptions) {
    super(args)
    this.dbUpdate = this.dbUpdate.bind(this)
    this.dbupdate = setInterval(this.dbUpdate, 100)
    this.dbCbs = new Set()
    this.mute = true
    this.dbHistory = Array<number>(50).fill(-10000)
  }

  close(): void {
    clearInterval(this.dbupdate)
    if (this.analyser) this.analyser.disconnect()
    super.close()
  }

  registerDB(cb: DBUpdateCallback): void {
    this.dbCbs.add(cb)
  }

  unregisterDB(cb: DBUpdateCallback): void {
    this.dbCbs.delete(cb)
  }

  private dbUpdate(): void {
    const db = this.getDB()
    const now = Date.now()
    this.lastdbtime = now
    this.dbHistory.push(db)
    this.dbHistory.shift()
    this.dbCbs.forEach((el) => el(db))
  }

  getDB(): number {
    if (this.analyser && this.dbdata) {
      this.analyser.getFloatFrequencyData(this.dbdata)
      let dbout = -1000000
      for (let i = 0; i < this.dbdata.length; i++) {
        if (this.dbdata[i] > dbout) {
          dbout = this.dbdata[i]
        }
      }
      return dbout
    } else return -10000
  }

  getDBMax(): number {
    return Math.max(...this.dbHistory)
  }

  muteOn(): void {
    if ((this.track || this.trackEnabled) && !this.mute) {
      if (this.track) this.track.enabled = false
      this.mute = true
      AVInterface.worker.postMessage({
        task: 'muteChangeMic',
        webworkid: this.webworkid,
        muted: this.mute
      } satisfies AVWorkerIncomingMessage)
    }
  }

  muteOff(): void {
    if ((this.track || this.trackEnabled) && this.mute) {
      if (this.track) this.track.enabled = true
      this.mute = false
      AVInterface.worker.postMessage({
        task: 'muteChangeMic',
        webworkid: this.webworkid,
        muted: this.mute
      } satisfies AVWorkerIncomingMessage)
    }
  }

  muted(): boolean {
    return this.mute
  }

  async switchMicrophone(id?: string, nosave?: boolean): Promise<void> {
    if (this.track) this.track.stop()
    const deviceId = id !== '' && typeof id !== 'undefined' ? { exact: id } : id
    const mstream = await navigator.mediaDevices.getUserMedia({
      audio: {
        deviceId,
        sampleRate: 48000,
        echoCancellation: true,
        autoGainControl: true,
        noiseSuppression: true,
        latency: 0.0, // as fast as possible
        channelCount: 1 // mono is enough
      }
    })
    console.log('audio mstream object', mstream)

    const track = mstream.getTracks()[0]
    console.log('audio mtrackobject', track)
    const tsettings = track.getSettings()
    console.log('audio track settings', tsettings)
    this.deviceId = tsettings.deviceId || id
    if (!nosave && this.deviceId && this.deviceId !== 'default')
      setSetting('failsaudiodeviceid', this.deviceId)

    await track.applyConstraints({
      sampleRate: 48000
    })
    console.log('audio track settings after', track.getSettings())

    if (!AVInterface.mstinworker) {
      const trackprocessor = new MediaStreamTrackProcessor({
        track,
        maxBufferSize: 10
      })
      const readable = transferReadableStream<AudioData>(
        trackprocessor.readable as ReadableStream<AudioData>,
        trackprocessor.isPolyfill
      )
      if (!this.track && !this.trackEnabled) {
        // now we will drop the track to the worker
        AVInterface.worker.postMessage(
          {
            task: 'openAudioMicrophone',
            webworkid: this.webworkid,
            readable
          } satisfies AVWorkerIncomingMessage,
          [readable]
        )
      } else {
        AVInterface.worker.postMessage(
          {
            task: 'switchAudioMicrophone',
            webworkid: this.webworkid,
            readable
          } satisfies AVWorkerIncomingMessage,
          [readable]
        )
      }
    } else {
      if (!this.track && !this.trackEnabled) {
        // now we will drop the track to the worker
        AVInterface.worker.postMessage(
          {
            task: 'openAudioMicrophone',
            webworkid: this.webworkid,
            track,
            mute: this.mute
          } satisfies AVWorkerIncomingMessage,
          [track as unknown as Transferable]
        )
      } else {
        AVInterface.worker.postMessage(
          {
            task: 'switchAudioMicrophone',
            webworkid: this.webworkid,
            track,
            mute: this.mute
          } satisfies AVWorkerIncomingMessage,
          [track as unknown as Transferable]
        )
      }
    }
    const avinterf = AVInterface.getInterface()
    if (!avinterf) throw new Error('AV Interface not created')
    const ac = avinterf.getAudioContext()
    const tracksource = ac.createMediaStreamSource(mstream)
    if (this.tracksource) {
      this.tracksource.disconnect()
      delete this.tracksource
    }
    if (!this.analyser) {
      this.analyser = ac.createAnalyser()
      this.analyser.fftSize = 32
      this.analyser.smoothingTimeConstant = 0.7
      const bufferLength = this.analyser.frequencyBinCount
      this.dbdata = new Float32Array(bufferLength)
    }

    tracksource.connect(this.analyser)

    this.tracksource = tracksource

    if (AVInterface.mstinworker) {
      this.trackEnabled = true
    } else {
      this.track = track
      if (this.mute) this.track.enabled = false
    }
  }
}

export class AVInputStream extends AVStream {
  private wasclosed: boolean = false

  constructor(args: AVStreamOptions) {
    super(args)
    this.wasclosed = false
  }

  close(): void {
    if (!this.wasclosed) {
      AVInterface.worker.postMessage({
        task: 'close',
        webworkid: this.webworkid
      } satisfies AVWorkerIncomingMessage)
      this.wasclosed = true
    }
  }

  setSrcId(id: string | undefined): void {
    // TODO move AVTransport into worker
    AVInterface.worker.postMessage({
      task: 'setSrcId',
      webworkid: this.webworkid,
      id
    } satisfies AVWorkerIncomingMessage)
  }

  buildIncomingPipeline(): void {
    AVInterface.worker.postMessage(
      {
        task: 'buildIncomingPipeline',
        webworkid: this.webworkid
      } satisfies AVWorkerIncomingMessage,
      []
    )
  }
}

export class AVSpeakerStream extends AVInputStream {
  private audiosrc?: AudioWorkletNode

  close(): void {
    console.log('Audio AVSpeakerstream close called')
    if (this.audiosrc) this.audiosrc.disconnect()
    super.close()
  }

  async initializeAudio(): Promise<void> {
    const avinterf = AVInterface.getInterface()
    if (!avinterf) throw new Error('AV Interface not created')
    const ac = avinterf.getAudioContext()
    try {
      await avinterf.audioOutputLoaded
      this.audiosrc = new AudioWorkletNode(ac, 'AVAudioOutput', {
        numberOfInputs: 0,
        numberOfOutputs: 1,
        processorOptions: {/* pass this to the worklet */}
      })

      this.audiosrc.connect(ac.destination)

      AVInterface.worker.postMessage(
        {
          task: 'openAudioSpeaker',
          webworkid: this.webworkid,
          port: this.audiosrc.port
        } satisfies AVWorkerIncomingMessage,
        [this.audiosrc.port]
      )
    } catch (error) {
      console.log('Initialize audio', error)
    }
  }
}

export interface AVRenderStreamOptions extends AVStreamOptions {
  screenshare?: boolean
}

export interface AVOutputRenderTarget {
  webworkid: number
  srcwebworkid: number | null
}

export class AVRenderStream extends AVInputStream {
  constructor(args: AVRenderStreamOptions) {
    super(args)

    AVInterface.worker.postMessage({
      task: 'openVideoDisplay',
      webworkid: this.webworkid,
      screenshare: args.screenshare
    } satisfies AVWorkerIncomingMessage)
  }

  setOutputRender(render: AVOutputRenderTarget): void {
    render.srcwebworkid = this.webworkid
    AVInterface.worker.postMessage({
      task: 'setOutputRender',
      webworkid: this.webworkid,
      webworkidrender: render.webworkid
    } satisfies AVWorkerIncomingMessage)
  }
}

export interface AVInterfaceOptions {
  userhash?: string
}

export interface SupportedMedia {
  videoin: boolean
  videoout: boolean
  audioin: boolean
  audioout: boolean
  screencastout: boolean
  screencastin: boolean
}

export interface OpenScreenCastOptions {
  desktopElement?: boolean
  videoDevice?: string
}

export interface OpenVideoOutputOptions {
  screenshare?: boolean
}

export class AVInterface {
  private static readonly _worker: Worker = new Worker(
    new URL('./worker/main.js', import.meta.url),
    {
      type: 'module'
    }
  )

  private static _interf: AVInterface | null = null
  private static mediadevicesupported: boolean = false
  private static _userhash?: string // unique hash, should be set, so that we can distinguish users, but should be a hash, so that we can not identify!
  private static _mstinworker: boolean = false

  private idCount: number = 1 // id assigned to objects, to identify them here and in the worker
  private objects: Map<number, WeakRef<object>> = new Map() // objects identifable by id, but can be garbage collected
  private avstatuscbs: Set<AVTransportStatusCallback> = new Set()
  private finalization: FinalizationRegistry<number>
  private audioOutputLoadedDeferred: PromiseWithResolvers<void> =
    Promise.withResolvers<void>()
  private audiocontext?: AudioContext
  private devices?: MediaDeviceInfo[]
  private speakerDeviceId?: string

  static get worker(): Worker {
    return AVInterface._worker
  }

  static get interf(): AVInterface | null {
    return AVInterface._interf
  }

  static get userhash(): string | undefined {
    return AVInterface._userhash
  }

  static get mstinworker(): boolean {
    return AVInterface._mstinworker
  }

  private constructor(/* args */) {
    // do not call directly
    this.onMessage = this.onMessage.bind(this)
    this.onError = this.onError.bind(this)
    this.onMessageError = this.onMessageError.bind(this)

    this.finalizeCallback = this.finalizeCallback.bind(this)
    this.finalization = new FinalizationRegistry<number>(this.finalizeCallback)
  }

  get audioOutputLoaded(): Promise<void> {
    return this.audioOutputLoadedDeferred.promise
  }

  static createAVInterface(args: AVInterfaceOptions = {}): AVInterface {
    if (AVInterface._interf !== null)
      throw new Error('AV Interface already created')
    if (args.userhash) AVInterface._userhash = args.userhash
    const interf = (AVInterface._interf = new AVInterface())
    AVInterface.worker.addEventListener('message', interf.onMessage)
    AVInterface.worker.addEventListener('error', interf.onError)
    AVInterface.worker.addEventListener('messageerror', interf.onMessageError)
    AVInterface.worker.postMessage({
      task: 'probeMSTP'
    } satisfies AVWorkerIncomingMessage)
    return AVInterface._interf
  }

  static getInterface(): AVInterface | null {
    return AVInterface._interf
  }

  static setNetworkControl(pipe: MessagePort): void {
    if (AVInterface._interf === null)
      throw new Error('AV Interface not created')
    AVInterface.worker.postMessage(
      {
        task: 'networkControl',
        pipe
      } satisfies AVWorkerIncomingMessage,
      [pipe]
    )
  }

  getAudioContext(): AudioContext {
    if (!this.audiocontext) {
      this.audiocontext = new AudioContext({
        sampleRate: 48000,
        latencyHint: 'interactive'
      })
      this.audiocontext.audioWorklet
        .addModule(new URL('./avaudiooutput-worklet.js', import.meta.url))
        .then(() => {
          console.log('AVAudioOutputWorklet loaded')
          this.audioOutputLoadedDeferred.resolve()
        })
        .catch((error: unknown) => {
          this.audioOutputLoadedDeferred.reject(error)
          console.log('Problem loading audio output', error)
        })
    }
    return this.audiocontext
  }

  static queryMediaSupported(): SupportedMedia {
    const supported: SupportedMedia = {
      videoin: true,
      videoout: true,
      audioin: true,
      audioout: true,
      screencastout: true,
      screencastin: true
    }
    AVInterface.mediadevicesupported = true
    // here we check if media capabilites are here
    if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) {
      console.log('enumerateDevices() not supported.')
      supported.audioin = false
      supported.videoin = false
      AVInterface.mediadevicesupported = false
    }
    if (!navigator.mediaDevices.getUserMedia) {
      console.log('getUserMedia() not supported.')
      supported.audioin = false
      supported.videoin = false
      AVInterface.mediadevicesupported = false
    }
    if (!navigator.mediaDevices.getDisplayMedia) {
      supported.screencastin = false
    }
    if (!('AudioDecoder' in globalThis)) {
      console.log('AudioDecoder unsupported! We will failback to polyfill!')
    }
    if (!('VideoDecoder' in globalThis)) {
      console.log('VideoDecoder unsupported!')
      supported.videoout = false
      supported.screencastout = false
    }
    if (!('AudioEncoder' in globalThis)) {
      console.log('AudioEncoder unsupported! We will failback to polyfill!')
    }
    if (!('VideoEncoder' in globalThis)) {
      console.log('VideoEncoder unsupported!')
      supported.videoin = false
      supported.screencastin = false
    }
    if (
      navigator.userAgent.includes('Firefox') &&
      !window.location.pathname.includes('experimental') // support it on the experimental branch
    ) {
      let browserVersion = 0.0
      const match = navigator.userAgent.match(/Firefox\/(\d+\.\d+)/)
      if (match) browserVersion = Number(`${match[1]}`)
      if (browserVersion < 134) {
        console.log(
          'VideoEncoder is broken on Firefox before 134 at least on windows! Deactivate!'
        )
        supported.videoin = false
        supported.screencastin = false
      }
    }
    return supported
  }

  addTransportStateListener(cb: AVTransportStatusCallback): void {
    this.avstatuscbs.add(cb)
  }

  removeTransportStateListener(cb: AVTransportStatusCallback): void {
    this.avstatuscbs.delete(cb)
  }

  private tryActivateMstWorker(): void {
    // we have a media stream track source inside a worker
    // let's check if the Mediatrack is transferable
    try {
      const canvas = document.createElement('canvas')
      canvas.width = 40
      canvas.height = 40
      const stream = canvas.captureStream(1)
      const testtrack = stream.getVideoTracks()[0]
      testtrack.stop()
      AVInterface.worker.postMessage(
        {
          task: 'testtransferabletrack',
          testtrack
        } satisfies AVWorkerIncomingMessage,
        [testtrack as unknown as Transferable]
      )
      AVInterface._mstinworker = true
      console.log('Create MediaStreamTrackProcessor in worker!')
    } catch (error) {
      console.log('DataClone Test error result', error)
      // deactivvate in any error case
      AVInterface._mstinworker = false
    }
    AVInterface._mstinworker = false // deactivate until testing is possible
  }

  private onMessage(event: MessageEvent<AVWorkerOutgoingMessage>): void {
    const data = event.data
    switch (data.task) {
      case 'avtransportstate':
        this.avstatuscbs.forEach((cb) => cb(data.state))
        break
      case 'getDb':
        {
          const id = data.webworkid
          if (!id) {
            console.log('getDb', data)
            throw new Error('getDb, no id passed')
          }
          let ret = -100
          const obj = this.objects.get(id)?.deref()
          if (obj instanceof AVMicrophoneStream) {
            ret = obj.getDB()
          }
          AVInterface.worker.postMessage({
            task: 'getDb',
            webworkid: id,
            db: ret
          } satisfies AVWorkerIncomingMessage)
        }
        break
      // getDBMax()
      case 'getDbMax':
        {
          const id = data.webworkid
          if (!id) {
            console.log('getDbMax', data)
            throw new Error('getDb, no id passed')
          }
          let ret = -100
          const obj = this.objects.get(id)?.deref()
          if (obj instanceof AVMicrophoneStream) {
            ret = obj.getDBMax()
          }
          AVInterface.worker.postMessage({
            task: 'getDbMax',
            webworkid: id,
            db: ret
          } satisfies AVWorkerIncomingMessage)
        }
        break
      case 'activatemstinworker':
        this.tryActivateMstWorker()
        break
      default:
        console.log('unhandled onMessage', event)
        break
    }
  }

  private onMessageError(event: MessageEvent): void {
    console.log('AVWorker message error:', event)
  }

  private onError(event: ErrorEvent): void {
    console.log('AVWorker error', event)
  }

  getNewId(): number {
    const newid = this.idCount
    this.idCount++
    return newid
  }

  private finalizeCallback(webworkid: number): void {
    console.log('AVInterface finalize')
    console.trace()
    AVInterface.worker.postMessage({
      task: 'cleanUpObject',
      webworkid
    } satisfies AVWorkerIncomingMessage)
    this.objects.delete(webworkid)
    if (this.audiocontext) {
      this.audiocontext
        .close()
        .catch((error: unknown) =>
          console.log('error close audiocontext', error)
        )
      delete this.audiocontext
    }
  }

  registerForFinal(obj: object, webworkid: number): void {
    this.objects.set(webworkid, new WeakRef(obj))
    this.finalization.register(obj, webworkid)
  }

  async getAVDevices(): Promise<MediaDeviceInfo[] | null> {
    if (!AVInterface.mediadevicesupported) return null
    if (!this.devices) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: true
        })
        stream.getTracks().forEach((track) => track.stop())
      } catch (error) {
        console.log('getAVDevices, getUserMedia...', error)
      }
    }
    const enumDevices = await navigator.mediaDevices.enumerateDevices()
    const unfiltered: Partial<Record<MediaDeviceKind, number>> = {}
    enumDevices.forEach((el) => {
      if (el.deviceId !== 'default' && el.deviceId !== 'communications') {
        // this will not be filtered
        unfiltered[el.kind] = (unfiltered[el.kind] || 0) + 1
      }
    })
    this.devices = enumDevices.filter(
      (el) =>
        (el.deviceId !== 'default' && el.deviceId !== 'communications') ||
        !unfiltered[el.kind]
    )
    return this.devices
  }

  async openVideoCamera(/*args*/): Promise<AVVideoInputStream | undefined> {
    if (!AVInterface.mediadevicesupported) return
    try {
      if (!this.devices) await this.getAVDevices()
      const oldid = getSetting('failsvideodeviceid')
      let devices = (this.devices || []).filter(
        (el) => el.kind === 'videoinput'
      )
      if (devices.length < 1) throw new Error('no Video devices available')
      const olddevice = devices.filter((el) => el.deviceId === oldid)
      if (olddevice.length > 0) devices = olddevice
      const device = devices[0]
      // ok now we have one we can finally open the video stuff
      console.log('video device', device)
      const webworkid = this.getNewId()

      const avobj = new AVVideoInputStream({
        webworkid
      })
      this.registerForFinal(avobj, webworkid)

      await avobj.switchCamera(device.deviceId)

      return avobj
    } catch (error) {
      console.log('error opening video device', error)
    }
  }

  async openScreenCast({
    desktopElement,
    videoDevice
  }: OpenScreenCastOptions): Promise<AVVideoInputStream | undefined> {
    // TODO rewrite
    if (!AVInterface.mediadevicesupported) return
    try {
      let device: MediaDeviceInfo | undefined
      if (videoDevice) {
        if (!this.devices) await this.getAVDevices()
        const devices = (this.devices || []).filter(
          (el) => el.kind === 'videoinput'
        )
        if (devices.length < 1) throw new Error('no Video devices available')
        const seldevices = devices.filter((el) => el.deviceId === videoDevice)

        device = seldevices.length > 0 ? seldevices[0] : devices[0]
        // ok now we have one we can finally open the video stuff
        console.log('screen share video device', device)
      }
      const webworkid = this.getNewId()

      // TODO change obj?
      const avobj = new AVVideoInputStream({
        webworkid,
        screenshare: true
      })
      this.registerForFinal(avobj, webworkid)

      await avobj.switchScreencast({ desktopElement, videoDevice: device })

      return avobj
    } catch (error) {
      console.log('error opening video device', error)
    }
  }

  async openAudioMicrophone(/*args*/): Promise<AVMicrophoneStream | undefined> {
    if (!AVInterface.mediadevicesupported) return
    try {
      if (!this.devices) await this.getAVDevices()
      const oldid = getSetting('failsaudiodeviceid')
      console.log('audiodebug oldid', oldid)
      let devices = (this.devices || []).filter(
        (el) => el.kind === 'audioinput'
      )
      console.log('audiodebug old devices', devices)
      if (devices.length < 1) throw new Error('no Audio devices available')
      const olddevice = devices.filter((el) => el.deviceId === oldid)
      console.log('audiodebug old device', olddevice)
      if (olddevice.length > 0) devices = olddevice
      const device = devices[0]
      // ok now we have one we can finally open the video stuff
      console.log('audio input device', device)
      const webworkid = this.getNewId()

      const avobj = new AVMicrophoneStream({
        webworkid
      })
      this.registerForFinal(avobj, webworkid)

      await avobj.switchMicrophone(device.deviceId)

      return avobj
    } catch (error) {
      console.log('error opening audio device', error)
    }
  }

  async openVideoOutput(
    args: OpenVideoOutputOptions = {}
  ): Promise<AVRenderStream | undefined> {
    // if (!this.mediadevicesupported) return
    try {
      const webworkid = this.getNewId()

      const avobj = new AVRenderStream({
        webworkid,
        screenshare: args.screenshare
      })
      this.registerForFinal(avobj, webworkid)

      return avobj
    } catch (error) {
      console.log('error opening video device', error)
    }
  }

  static canSwitchSpeaker(): boolean {
    return 'setSinkId' in AudioContext.prototype
  }

  switchSpeaker(deviceId: string, nosave?: boolean): void {
    this.speakerDeviceId = deviceId
    if (AVInterface.canSwitchSpeaker()) {
      if (!nosave) setSetting('failsaudiooutdeviceid', deviceId)
      const ac = this.getAudioContext()
      if (ac.setSinkId) {
        ac.setSinkId(deviceId).catch((error: unknown) =>
          console.log('error switching speaker', error)
        )
      }
    }
  }

  getSpeakerDeviceId(): string | undefined {
    return this.speakerDeviceId
  }

  async getSpeakerDevice(): Promise<void> {
    if (!this.devices) await this.getAVDevices()
    const oldid = getSetting('failsaudiooutdeviceid')
    let devices = (this.devices || []).filter((el) => el.kind === 'audiooutput')
    // does not work on firefox
    /* if (devices.length < 1)
      throw new Error('no Audio output devices available') */
    const olddevice = devices.filter((el) => el.deviceId === oldid)
    if (olddevice.length > 0) devices = olddevice
    const device = devices.length > 0 ? devices[0] : undefined
    // ok now we have one we can finally open the video stuff
    console.log('audio output device', device)
    if (device) this.switchSpeaker(device.deviceId)
  }

  async openAudioOutput(/*args*/): Promise<AVSpeakerStream | undefined> {
    // if (!this.mediadevicesupported) return
    try {
      await this.getSpeakerDevice()

      const webworkid = this.getNewId()

      const avobj = new AVSpeakerStream({
        webworkid
      })
      await avobj.initializeAudio()
      this.registerForFinal(avobj, webworkid)

      return avobj
    } catch (error) {
      console.log('error opening audio device', error)
    }
  }
}

console.log('After staring worker', AVInterface.worker)
