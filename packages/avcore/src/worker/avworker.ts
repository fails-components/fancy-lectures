import { KeyStore, type IncomingKeyObject } from '@fails-components/avkeystore'
import type { ChangeBackgroundRemoverOptions } from '@fails-components/avcomponents'
import { receiveReadableStream } from '../ponyfills/transferable-stream-of-transferables.ts'
import {
  AVProcessor,
  AVInputProcessor,
  AVOutputProcessor,
  AVVideoInputProcessor,
  AVAudioInputProcessor,
  AVVideoOutputProcessor,
  AVAudioOutputProcessor,
  type AVReceiveTicketsData
} from './processors.ts'
import {
  AVTransport,
  type AVTransportHostInfo,
  type AVTransportStatus
} from './transport.ts'
import { AVVideoRenderInt } from './videorenderint.ts'

export type AVWorkerObject =
  | AVVideoInputProcessor
  | AVAudioInputProcessor
  | AVVideoOutputProcessor
  | AVAudioOutputProcessor
  | AVVideoRenderInt

export type AVNetworkControlMessage =
  | {
      task: 'keychange'
      keyobject: IncomingKeyObject
    }
  | {
      task: 'keyreset'
    }
  | {
      task: 'transportinfo'
      error: unknown
      data?: undefined
    }
  | {
      task: 'transportinfo'
      error?: undefined
      data: AVTransportHostInfo
    }
  | (AVReceiveTicketsData & {
      task: 'tickets'
      webworkid: number
    })
  | {
      task: 'idchange'
    }

export type AVWorkerOutgoingMessage =
  | {
      task: 'avtransportstate'
      state: AVTransportStatus
    }
  | {
      task: 'activatemstinworker'
    }
  | {
      task: 'getDb' | 'getDbMax'
      webworkid: number
    }

export type AVWorkerIncomingMessage =
  | {
      task: 'openVideoInput'
      webworkid: number
      readable?: ReadableStream<VideoFrame> | MessagePort
      track?: MediaStreamTrack
      screenshare?: boolean
      off?: boolean
    }
  | {
      task: 'openAudioMicrophone'
      webworkid: number
      readable?: ReadableStream<AudioData> | MessagePort
      track?: MediaStreamTrack
      mute?: boolean
    }
  | {
      task: 'openVideoDisplay'
      webworkid: number
      screenshare?: boolean
    }
  | {
      task: 'openAudioSpeaker'
      webworkid: number
      writable?: WritableStream<AudioData>
      port?: MessagePort
    }
  | {
      task: 'switchVideoInput'
      webworkid: number
      readable?: ReadableStream<VideoFrame> | MessagePort
      track?: MediaStreamTrack
      screenshare?: boolean
      off?: boolean
    }
  | {
      task: 'switchAudioMicrophone'
      webworkid: number
      readable?: ReadableStream<AudioData> | MessagePort
      track?: MediaStreamTrack
      mute?: boolean
    }
  | {
      task: 'muteChangeMic'
      webworkid: number
      muted: boolean
    }
  | {
      task: 'offChange'
      webworkid: number
      off: boolean
    }
  | ({
      task: 'changeBackgroundRemover'
      webworkid: number
    } & ChangeBackgroundRemoverOptions)
  | {
      task: 'close'
      webworkid: number
    }
  | {
      task: 'cleanUpObject'
      webworkid: number
    }
  | {
      task: 'setOutputRender'
      webworkid: number
      webworkidrender: number
    }
  | {
      task: 'setSrcId'
      webworkid: number
      id: string | undefined
    }
  | {
      task: 'setDestId'
      webworkid: number
      id: string
    }
  | {
      task: 'buildOutgoingPipeline'
      webworkid: number
    }
  | {
      task: 'buildIncomingPipeline'
      webworkid: number
    }
  | {
      task: 'newAVVideoRender'
      webworkid: number
    }
  | {
      task: 'AVVideoRenderSize'
      webworkid: number
      width: number
      devicePixelRatio?: number
    }
  | {
      task: 'updateOffScreenRender'
      webworkid: number
      offscreen: OffscreenCanvas
    }
  | {
      task: 'getDb' | 'getDbMax'
      webworkid: number
      db: number
    }
  | {
      task: 'networkControl'
      pipe: MessagePort
    }
  | {
      task: 'probeMSTP'
    }
  | {
      task: 'testtransferabletrack'
      testtrack: MediaStreamTrack
    }

interface AVWorkerGlobalScope {
  postMessage(message: AVWorkerOutgoingMessage): void
}

const workerSelf = globalThis as unknown as AVWorkerGlobalScope

export class AVWorker {
  private static _ncPipe: MessagePort | null = null
  private static worker: AVWorker | null = null
  private static networkDeferred = Promise.withResolvers<void>()

  private objects: Map<number, AVWorkerObject>
  private transportInfoDeferred?: PromiseWithResolvers<AVTransportHostInfo | null>

  constructor(/*args*/) {
    this.onMessage = this.onMessage.bind(this)
    this.objects = new Map()

    this.handleNetworkControl = this.handleNetworkControl.bind(this)
    AVWorker.worker = this
  }

  static get ncPipe(): MessagePort | null {
    return AVWorker._ncPipe
  }

  static isNetworkOn(): boolean {
    return !!AVWorker._ncPipe
  }

  static async waitForNetwork(): Promise<void> {
    await AVWorker.networkDeferred.promise
  }

  static getWorker(): AVWorker | null {
    return AVWorker.worker
  }

  private handleNetworkControl(
    message: MessageEvent<AVNetworkControlMessage>
  ): void {
    // console.log('network control message', message.data)
    if (message.data.task === 'keychange') {
      const keyobj = message.data.keyobject
      KeyStore.getKeyStore().incomingKey(keyobj)
    } else if (message.data.task === 'keyreset') {
      KeyStore.getKeyStore().reset()
    } else if (message.data.task === 'transportinfo') {
      if (message.data.error || !message.data.data) {
        if (this.transportInfoDeferred) {
          const { resolve } = this.transportInfoDeferred
          delete this.transportInfoDeferred
          resolve(null)
        }
      } else if (this.transportInfoDeferred) {
        const { resolve } = this.transportInfoDeferred
        delete this.transportInfoDeferred
        resolve(message.data.data)
      }
    } else if (message.data.task === 'tickets') {
      const object = this.objects.get(message.data.webworkid)
      if (object instanceof AVProcessor) {
        object.receiveTickets(message.data)
      } else {
        console.log('unknown webworkid handleNetworkControl')
      }
    } else if (message.data.task === 'idchange') {
      // this invalidates alls tickets and connections, so we must cut the avtransport connection
      console.log('idchange reconnect')
      const avtransport = AVTransport.getInterface()
      if (avtransport) avtransport.forceReconnect()
    }
  }

  avtransportStatus(state: AVTransportStatus): void {
    this.sendMessage({
      task: 'avtransportstate',
      state
    })
  }

  private probeMSTP(): void {
    if (!('MediaStreamTrackProcessor' in globalThis)) {
      console.log('MediaStreamTrackProcessor in AVWorker detected!')
      this.sendMessage({
        task: 'activatemstinworker'
      })
    }
  }

  sendMessage(message: AVWorkerOutgoingMessage): void {
    workerSelf.postMessage(message)
  }

  async getTransportInfo(): Promise<AVTransportHostInfo | null> {
    if (!AVWorker.isNetworkOn()) {
      await AVWorker.waitForNetwork()
    }
    if (this.transportInfoDeferred) {
      try {
        await this.transportInfoDeferred.promise
      } catch {
        // ignore, not my business
      }
    }
    if (!AVWorker._ncPipe) {
      throw new Error('AVWorker.ncPipe not initialized')
    }
    const deferred = Promise.withResolvers<AVTransportHostInfo | null>()
    this.transportInfoDeferred = deferred
    AVWorker._ncPipe.postMessage({
      command: 'gettransportinfo'
    })
    return deferred.promise
  }

  onMessage(event: MessageEvent<AVWorkerIncomingMessage>): void {
    const data = event.data
    const task = data.task
    if (
      task !== 'networkControl' &&
      task !== 'probeMSTP' &&
      task !== 'testtransferabletrack' &&
      !data.webworkid
    )
      throw new Error('no webworkid specified')
    if (task !== 'getDb' && task !== 'getDbMax') {
      console.log('AVWorker onMessage', event)
      console.log('got event with task', task)
    }
    switch (data.task) {
      case 'openVideoInput':
        {
          const newobj = new AVVideoInputProcessor({
            webworkid: data.webworkid,
            inputstream:
              data.readable && receiveReadableStream<VideoFrame>(data.readable),
            track: data.track,
            screenshare: data.screenshare,
            off: data.off
          })
          this.objects.set(data.webworkid, newobj)
        }
        break
      case 'openAudioMicrophone':
        {
          const newobj = new AVAudioInputProcessor({
            webworkid: data.webworkid,
            inputstream:
              data.readable && receiveReadableStream<AudioData>(data.readable),
            track: data.track,
            off: data.mute
          })
          this.objects.set(data.webworkid, newobj)
        }
        break
      case 'openVideoDisplay':
        {
          const newobj = new AVVideoOutputProcessor({
            webworkid: data.webworkid,
            screenshare: data.screenshare
          })
          this.objects.set(data.webworkid, newobj)
        }
        break
      case 'openAudioSpeaker':
        {
          const newobj = new AVAudioOutputProcessor({
            webworkid: data.webworkid,
            writable: data.writable,
            port: data.port
          })
          this.objects.set(data.webworkid, newobj)
        }
        break
      case 'switchVideoInput':
        {
          const object = this.objects.get(data.webworkid)
          if (!(object instanceof AVVideoInputProcessor)) {
            throw new Error('switchVideoInput: invalid video input object')
          }
          object.switchVideoInput({
            inputstream:
              data.readable && receiveReadableStream<VideoFrame>(data.readable),
            track: data.track,
            off: data.off
          })
        }
        break
      case 'switchAudioMicrophone':
        {
          const object = this.objects.get(data.webworkid)
          if (!(object instanceof AVAudioInputProcessor)) {
            throw new Error('switchAudioMicrophone: invalid audio input object')
          }
          object.switchAudioMicrophone({
            inputstream:
              data.readable && receiveReadableStream<AudioData>(data.readable),
            track: data.track,
            off: data.mute
          })
        }
        break
      case 'muteChangeMic':
        {
          const object = this.objects.get(data.webworkid)
          if (!(object instanceof AVAudioInputProcessor)) {
            throw new Error('muteChangeMic: invalid audio input object')
          }
          object.changeMute(data.muted)
        }
        break
      case 'offChange':
        {
          const object = this.objects.get(data.webworkid)
          if (!(object instanceof AVVideoInputProcessor)) {
            throw new Error('offChange: invalid video input object')
          }
          object.changeOff(data.off)
        }
        break
      case 'changeBackgroundRemover':
        {
          const object = this.objects.get(data.webworkid)
          if (!(object instanceof AVVideoInputProcessor)) {
            throw new Error(
              'changeBackgroundRemover: invalid video input object'
            )
          }
          const { off, color, type } = data
          object.changeBackgroundRemover({ off, color, type })
        }
        break
      case 'close':
        {
          const object = this.objects.get(data.webworkid)
          if (object && 'close' in object) object.close()
        }
        break
      case 'cleanUpObject':
        {
          const object = this.objects.get(data.webworkid)
          if (object) {
            if ('finalize' in object) object.finalize()
            this.objects.delete(data.webworkid)
          }
        }
        break
      case 'setOutputRender':
        {
          const objrender = this.objects.get(data.webworkidrender)
          if (!(objrender instanceof AVVideoRenderInt))
            throw new Error('no webworkidrender object')

          const object = this.objects.get(data.webworkid)
          if (!(object instanceof AVVideoOutputProcessor)) {
            throw new Error('setOutputRender: invalid video output object')
          }
          object.setOutputRender(objrender)
        }
        break
      case 'setSrcId':
        {
          const id = data.id
          const object = this.objects.get(data.webworkid)
          if (!(object instanceof AVOutputProcessor)) {
            throw new Error('setSrcId: invalid output processor object')
          }
          object.setSrcId(id)
        }
        break
      case 'setDestId':
        {
          const id = data.id
          if (!id) {
            console.log('setDestId', data)
            throw new Error('destid, no id passed')
          }
          const object = this.objects.get(data.webworkid)
          if (!(object instanceof AVInputProcessor)) {
            throw new Error('setDestId: invalid input processor object')
          }
          object.setDestId(id)
        }
        break
      case 'buildOutgoingPipeline':
        {
          const object = this.objects.get(data.webworkid)
          if (!(object instanceof AVInputProcessor)) {
            throw new Error(
              'buildOutgoingPipeline: invalid input processor object'
            )
          }
          object.buildOutgoingPipeline()
        }
        break
      case 'buildIncomingPipeline':
        {
          const object = this.objects.get(data.webworkid)
          if (!(object instanceof AVOutputProcessor)) {
            throw new Error(
              'buildIncomingPipeline: invalid output processor object'
            )
          }
          object.buildIncomingPipeline()
        }
        break
      case 'newAVVideoRender':
        {
          const newobj = new AVVideoRenderInt({
            webworkid: data.webworkid
          })
          this.objects.set(data.webworkid, newobj)
        }
        break
      case 'AVVideoRenderSize':
        {
          const object = this.objects.get(data.webworkid)
          if (!(object instanceof AVVideoRenderInt)) {
            throw new Error('AVVideoRenderSize: invalid video render object')
          }
          object.updateRenderSize({
            width: data.width,
            devicePixelRatio: data.devicePixelRatio
          })
        }
        break
      case 'updateOffScreenRender':
        {
          const object = this.objects.get(data.webworkid)
          if (!(object instanceof AVVideoRenderInt)) {
            throw new Error(
              'updateOffScreenRender: invalid video render object'
            )
          }
          object.updateOffScreenRender(data.offscreen)
        }
        break
      case 'getDb':
        {
          const object = this.objects.get(data.webworkid)
          if (object) {
            if (!(object instanceof AVAudioInputProcessor)) {
              throw new Error('getDb: invalid audio input object')
            }
            object.reportDb(data.db)
          }
        }
        break
      case 'getDbMax':
        {
          const object = this.objects.get(data.webworkid)
          if (object) {
            if (!(object instanceof AVAudioInputProcessor)) {
              throw new Error('getDbMax: invalid audio input object')
            }
            object.reportDb(data.db)
          }
        }
        break
      case 'networkControl':
        if (data.pipe) {
          AVWorker._ncPipe = data.pipe
          AVWorker._ncPipe.onmessage = this.handleNetworkControl
          AVWorker.networkDeferred.resolve()
        }
        break
      case 'probeMSTP':
        this.probeMSTP()
        break
      case 'testtransferabletrack':
        break
      default:
        console.log('Unhandled message task (AVWorker):', task)
    }
  }
}
