/*
    Fails Components (Fancy Automated Internet Lecture System - Components)
    Copyright (C)  2015-2017 (original FAILS), 
                   2021, 2023- (FAILS Components)  Marten Richter <marten.richter@freenet.de>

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

/* global AudioDataInit, VideoFrameCallbackMetadata, DOMHighResTimeStamp */

declare global {
  interface AudioContextOptions {
    sinkId?: string | { type: 'none' }
  }
}

let AudioData: typeof globalThis.AudioData | undefined
let encoderPoly = false

const loadPolyfills = async (): Promise<void> => {
  if (!('AudioData' in globalThis)) {
    encoderPoly = true
  } else {
    AudioData = globalThis.AudioData
  }
  if (encoderPoly) {
    const LibAVWebCodecs = await import('libavjs-webcodecs-polyfill')
    if (encoderPoly) {
      AudioData =
        LibAVWebCodecs.AudioData as unknown as typeof globalThis.AudioData
    }
  }
}

loadPolyfills().catch((error) => {
  console.log('Problem loading AV polyfills', error)
})

export interface MediaStreamTrackProcessorOptions {
  track: MediaStreamTrack
  maxBufferSize?: number
  createVideoElement?: () => HTMLVideoElement
}

type VideoFrameMetadata = Pick<
  VideoFrameCallbackMetadata,
  'presentationTime' | 'width' | 'height'
>

type VideoFrameCallback = (
  now: DOMHighResTimeStamp,
  metadata: VideoFrameMetadata
) => void

interface EnqueueVideoOptions {
  now?: DOMHighResTimeStamp
  metadata: VideoFrameMetadata
}

export class MediaStreamTrackProcessor {
  private _track: MediaStreamTrack
  private _maxBufferSize: number
  private _createVideoElement: () => HTMLVideoElement
  private _readable: ReadableStream<VideoFrame | AudioData>
  private readonly _isPolyfill: boolean = true
  private _useTimeDelay = false
  private streamController?: ReadableStreamDefaultController<
    VideoFrame | AudioData
  >
  private ac?: AudioContext
  private tracknode?: MediaStreamAudioSourceNode
  private workletnode?: AudioWorkletNode
  private videoele?: HTMLVideoElement
  private rvfcHandle?: number

  constructor({
    track,
    maxBufferSize,
    createVideoElement
  }: MediaStreamTrackProcessorOptions) {
    // customDocument can be used in a worker, it should allow to create a video element
    this._track = track
    this._maxBufferSize = maxBufferSize || 10
    this._createVideoElement =
      createVideoElement ||
      (() => {
        return document.createElement('video')
      })
    if (track.kind === 'video') this._readable = this._setupVideo()
    else if (track.kind === 'audio') this._readable = this._setupAudio()
    else throw new Error(`Unsupported track kind: ${track.kind}`)
  }

  get readable(): ReadableStream<VideoFrame | AudioData> {
    return this._readable
  }

  get isPolyfill(): boolean {
    return this._isPolyfill
  }

  private _setupAudio(): ReadableStream<VideoFrame | AudioData> {
    return new ReadableStream<VideoFrame | AudioData>({
      start: async (controller) => {
        this.streamController = controller
        this.ac = new AudioContext({
          sampleRate: 48000,
          latencyHint: 'interactive',
          sinkId: { type: 'none' }
        })
        const stream = new MediaStream([this._track])
        this.tracknode = this.ac.createMediaStreamSource(stream)
        await this.ac.audioWorklet.addModule(
          new URL('./webcodecs-ponyfill-grabber.ts', import.meta.url)
        )
        this.workletnode = new AudioWorkletNode(this.ac, 'BufferGrabber', {
          numberOfInputs: 1,
          numberOfOutputs: 0,
          processorOptions: {/* pass this to the worklet */}
        })
        this.workletnode.port.onmessage = (
          message: MessageEvent<AudioDataInit>
        ) => {
          this._enqueueAudio(message.data)
        }
        this.tracknode.connect(this.workletnode)
      },
      pull: async (/*controller*/) => {},
      cancel: () => {
        this.ac?.close().catch((error) => {
          console.log(
            'MediaStreamTrackProcessor: Problem closing AudioContext',
            error
          )
        })
      }
    })
  }

  private _requestVideoCallback(videoCallback: VideoFrameCallback): void {
    if (!this.videoele) {
      throw new Error('Video element not initialized')
    }
    const videoele = this.videoele
    if ('requestVideoFrameCallback' in HTMLVideoElement.prototype) {
      this.rvfcHandle = videoele.requestVideoFrameCallback(videoCallback)
    } else {
      // assumes getVideoPlaybackquality
      let oldqual = videoele.getVideoPlaybackQuality()
      const rawTime = document.timeline.currentTime // 1 s delay
      const oldtime =
        typeof rawTime === 'number'
          ? rawTime
          : (rawTime?.to('ms').value ?? performance.now())
      const animHelper = (now: DOMHighResTimeStamp) => {
        const newqual = videoele.getVideoPlaybackQuality()
        // enable fall back mode for firefox
        if (
          !this._useTimeDelay &&
          newqual.totalVideoFrames === 0 /* Firefox !!! */ &&
          now - oldtime > 40 + 1000
        ) {
          this._useTimeDelay = true
        }
        if (
          newqual.totalVideoFrames - newqual.droppedVideoFrames >
            oldqual.totalVideoFrames - oldqual.droppedVideoFrames ||
          (newqual.totalVideoFrames === 0 /* Firefox !!! */ &&
            now - oldtime > 40 &&
            this._useTimeDelay)
        ) {
          // done submit
          videoCallback(now, {
            presentationTime: now,
            width: videoele.videoWidth,
            height: videoele.videoHeight
          })
          oldqual = newqual
          // oldtime = now
        } else {
          this.rvfcHandle = requestAnimationFrame(animHelper)
        }
      }
      this.rvfcHandle = requestAnimationFrame(animHelper)
    }
  }

  private _setupVideo(): ReadableStream<VideoFrame | AudioData> {
    const videoCallback: VideoFrameCallback = (now, metadata) => {
      if (!this.streamController) {
        throw new Error('Stream controller not initialized')
      }
      if (
        this.streamController.desiredSize != null &&
        this.streamController.desiredSize >= 0
      ) {
        this._enqueueVideo({ now, metadata })
        this._requestVideoCallback(videoCallback)
      } else delete this.rvfcHandle
    }
    return new ReadableStream<VideoFrame | AudioData>({
      start: async (controller) => {
        this.streamController = controller
        this.videoele = this._createVideoElement()
        this.videoele.srcObject = new MediaStream([this._track]) // actually this shold be a stream not a track
        // TODO Capturing from video element, with requestVideoFrame or similar or polyfill

        this._requestVideoCallback(videoCallback)
        await this.videoele.play()
      },
      pull: async (/*controller*/) => {
        if (!this.rvfcHandle) this._requestVideoCallback(videoCallback)
      },
      cancel: async (/*reason*/) => {
        if (this.videoele) {
          this.videoele.pause()
          if (this.rvfcHandle !== undefined) {
            if ('cancelVideoFrameCallback' in HTMLVideoElement.prototype) {
              this.videoele.cancelVideoFrameCallback(this.rvfcHandle)
            } else {
              cancelAnimationFrame(this.rvfcHandle)
            }
            delete this.rvfcHandle
          }
        }
      }
    })
  }

  private _enqueueAudio(chunk: AudioDataInit): void {
    // console.log('Audio chunk', chunk)
    if (!AudioData) {
      throw new Error('AudioData is not loaded')
    }
    if (!this.streamController) {
      throw new Error('Stream controller not initialized')
    }
    this.streamController.enqueue(new AudioData(chunk))
  }

  private _enqueueVideo({ /*now, */ metadata }: EnqueueVideoOptions): void {
    // console.log('SETUP video enqueue', now, metadata)
    if (!this.videoele || !this.streamController) {
      throw new Error('Video element or stream controller not initialized')
    }
    try {
      const frame = new VideoFrame(this.videoele, {
        timestamp: Math.floor(metadata.presentationTime * 1000),
        alpha: 'discard',
        visibleRect: {
          x: 0,
          y: 0,
          width: metadata.width,
          height: metadata.height
        }
      })
      this.streamController.enqueue(frame)
    } catch /*(error)*/ {
      console.log('enqueue video problem')
    }
  }
}
