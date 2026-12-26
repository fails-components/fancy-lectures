/* global AudioDataInit, VideoFrameBufferInit, Transferable, PromiseWithResolvers */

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

type SerializedPolyfillAudioData = Omit<AudioDataInit, 'data'> & {
  _data: ArrayBufferView<ArrayBuffer>
}

type SerializedPolyfillVideoFrame = VideoFrameBufferInit & {
  _data: ArrayBufferView<ArrayBuffer>
}

type WireChunk<ChunkType extends Transferable> =
  ChunkType | SerializedPolyfillAudioData | SerializedPolyfillVideoFrame

type ToExternalMessage<ChunkType extends Transferable> =
  | { task: 'ReadableToExternalWrite'; chunk: WireChunk<ChunkType> }
  | { task: 'ReadableToExternalClose' }
  | { task: 'ReadableToExternalAbort'; reason: unknown }

type FromExternalMessage =
  | { task: 'readableBlock'; block: boolean }
  | { task: 'readableCancel'; reason: unknown }

interface ReadableFromExternalOptions {
  port: MessagePort
  webworkid?: number
}

interface ReadableToExternalOptions {
  port: MessagePort
}

interface ExternalCancelOptions {
  reason: unknown
}

function isPolyfillChunk(
  chunk: unknown
): chunk is { _data: ArrayBufferView<ArrayBuffer> } {
  return (
    typeof chunk === 'object' &&
    chunk !== null &&
    '_data' in chunk &&
    ArrayBuffer.isView((chunk as { _data: unknown })._data)
  )
}

function isSerializedPolyfillAudioData(
  chunk: unknown
): chunk is SerializedPolyfillAudioData {
  return (
    isPolyfillChunk(chunk) &&
    'numberOfChannels' in chunk &&
    Boolean((chunk as { numberOfChannels: unknown }).numberOfChannels)
  )
}

function isSerializedPolyfillVideoFrame(
  chunk: unknown
): chunk is SerializedPolyfillVideoFrame {
  return (
    isPolyfillChunk(chunk) &&
    !(
      'numberOfChannels' in chunk &&
      (chunk as { numberOfChannels: unknown }).numberOfChannels
    )
  )
}

const readableToExternalFinalization = new FinalizationRegistry<MessagePort>(
  (port) => {
    port.postMessage({
      task: 'ReadableToExternalClose'
    } satisfies ToExternalMessage<never>)
  }
)

const transferMessageChannels = new WeakMap<
  ReadableStream<unknown> | WritableStream<unknown>,
  MessageChannel
>()

class ReadableFromExternal<
  ChunkType extends Transferable = AudioData | VideoFrame
> {
  private port: MessagePort
  private _readable: ReadableStream<ChunkType>
  private _controller?: ReadableStreamDefaultController<ChunkType>
  private queue: ChunkType[] = []
  private _blocked = false
  private _dataWait?: PromiseWithResolvers<void>
  private _webworkid?: number

  constructor(options: ReadableFromExternalOptions) {
    this.port = options.port
    this._onMessage = this._onMessage.bind(this)
    this.port.onmessage = this._onMessage
    this._readable = new ReadableStream<ChunkType>(
      {
        start: async (controller) => {
          this._controller = controller
          this.queue = []
        },
        pull: async (controller) => {
          if (this._blocked) {
            this._blocked = false
            this.port.postMessage({
              task: 'readableBlock',
              block: false
            } satisfies FromExternalMessage)
          }
          if (this.queue.length === 0) {
            this._dataWait = Promise.withResolvers<void>()
            await this._dataWait.promise
          }
          const outpacket = this.queue.shift()
          if (outpacket === undefined) {
            throw new Error('ReadableFromExternal queue unexpectedly empty')
          }
          controller.enqueue(outpacket)
        },
        cancel: async (reason) => {
          if (this._dataWait) {
            const { reject } = this._dataWait
            delete this._dataWait
            reject(reason)
          }

          this.port.postMessage({
            task: 'readableCancel',
            reason
          } satisfies FromExternalMessage)
          // TODO send cancel upstream
        }
      },
      { highWaterMark: 2 }
    )
    this._webworkid = options.webworkid
  }

  get readable(): ReadableStream<ChunkType> {
    return this._readable
  }

  get webworkid(): number | undefined {
    return this._webworkid
  }

  private streamWrite(chunk: WireChunk<ChunkType>): void {
    if (!this._controller) {
      throw new Error('ReadableFromExternal controller not initialized')
    }
    if (this._dataWait) {
      const { resolve } = this._dataWait
      delete this._dataWait
      resolve()
    }
    let outChunk: ChunkType
    if (isSerializedPolyfillAudioData(chunk)) {
      if (!AudioData) {
        throw new Error('AudioData is not loaded')
      }
      const {
        _data: data,
        format,
        sampleRate,
        numberOfFrames,
        numberOfChannels,
        timestamp
      } = chunk
      outChunk = new AudioData({
        data,
        format,
        sampleRate,
        numberOfFrames,
        numberOfChannels,
        timestamp
      }) as unknown as ChunkType
    } else if (isSerializedPolyfillVideoFrame(chunk)) {
      const {
        _data: data,
        format,
        codedWidth,
        codedHeight,
        timestamp,
        duration,
        layout,
        visibleRect,
        displayWidth,
        displayHeight,
        colorSpace
      } = chunk
      outChunk = new VideoFrame(data, {
        format,
        codedWidth,
        codedHeight,
        timestamp,
        duration,
        layout,
        visibleRect,
        displayWidth,
        displayHeight,
        colorSpace
      }) as unknown as ChunkType
    } else {
      outChunk = chunk
    }
    this.queue.push(outChunk)
    if (
      this._controller.desiredSize !== null &&
      this._controller.desiredSize <= 0
    ) {
      this.port.postMessage({
        task: 'readableBlock',
        block: true
      } satisfies FromExternalMessage)
      this._blocked = true
    }
    // TODO signal if stream is full?, or will the limited resources help
  }

  private streamClose(): void {
    if (!this._controller) {
      throw new Error('ReadableFromExternal controller not initialized')
    }
    this._controller.close()
  }

  private streamAbort(reason: unknown): void {
    if (!this._controller) {
      throw new Error('ReadableFromExternal controller not initialized')
    }
    this._controller.error(
      reason instanceof Error ? reason : new Error(String(reason))
    )
  }

  private _onMessage(event: MessageEvent<ToExternalMessage<ChunkType>>): void {
    // console.log('ReadableFromExternal event', event)
    const data = event.data
    switch (data.task) {
      case 'ReadableToExternalWrite':
        this.streamWrite(data.chunk)
        break
      case 'ReadableToExternalClose':
        this.streamClose()
        break
      case 'ReadableToExternalAbort':
        this.streamAbort(data.reason)
        break
      default: {
        const exhaustiveCheck: never = data
        throw new Error(
          'Unsupported task: ' +
            String((exhaustiveCheck as { task?: unknown }).task)
        )
      }
    }
  }
}

// for non-chromium platforms and non safari platforms
class ReadableToExternal<
  ChunkType extends Transferable = AudioData | VideoFrame
> {
  private port: MessagePort
  private _writable: WritableStream<ChunkType>
  private _controller?: WritableStreamDefaultController
  private _blocked = false
  private _blockedWait?: PromiseWithResolvers<void>

  constructor(options: ReadableToExternalOptions) {
    this.port = options.port
    this._onMessage = this._onMessage.bind(this)
    this.port.onmessage = this._onMessage
    this._writable = new WritableStream<ChunkType>({
      start: async (controller) => {
        this._controller = controller
        readableToExternalFinalization.register(this, this.port)
      },
      write: async (chunk /*, controller*/) => {
        // TODO block writing
        let transfer: Transferable[]
        if (isPolyfillChunk(chunk))
          transfer = [chunk._data.buffer] // detect the Polyfill
        else transfer = [chunk]
        this.port.postMessage(
          {
            task: 'ReadableToExternalWrite',
            chunk
          } satisfies ToExternalMessage<ChunkType>,
          transfer
        )
        if (this._blocked) {
          this._blockedWait = Promise.withResolvers<void>()
          await this._blockedWait.promise
        }
      },
      close: async (/*controller*/) => {
        this.port.postMessage({
          task: 'ReadableToExternalClose'
        } satisfies ToExternalMessage<ChunkType>)
      },
      abort: async (reason) => {
        this.port.postMessage({
          task: 'ReadableToExternalAbort',
          reason
        } satisfies ToExternalMessage<ChunkType>)
      }
    })
  }

  get writable(): WritableStream<ChunkType> {
    return this._writable
  }

  close(): void {
    this.port.postMessage({
      task: 'ReadableToExternalClose'
    } satisfies ToExternalMessage<ChunkType>)
    if (this._blockedWait) {
      const { resolve } = this._blockedWait
      delete this._blockedWait
      resolve()
    }
  }

  private extCancel({ reason }: ExternalCancelOptions): void {
    if (!this._controller) {
      throw new Error('ReadableToExternal controller not initialized')
    }
    this._controller.error(reason)
    if (this._blockedWait) {
      const { resolve } = this._blockedWait
      delete this._blockedWait
      resolve()
    }
  }

  private extBlocked(blocked: boolean): void {
    if (blocked) {
      this._blocked = true
    } else {
      this._blocked = false
      if (this._blockedWait) {
        const { resolve } = this._blockedWait
        delete this._blockedWait
        resolve()
      }
    }
  }

  private _onMessage(event: MessageEvent<FromExternalMessage>): void {
    // console.log('ReadableToExternal event', event)
    const data = event.data
    switch (data.task) {
      case 'readableCancel':
        this.extCancel({ reason: data.reason })
        break
      case 'readableBlock':
        this.extBlocked(data.block)
        break
      default: {
        const exhaustiveCheck: never = data
        throw new Error(
          'Unsupported task: ' +
            String((exhaustiveCheck as { task?: unknown }).task)
        )
      }
    }
  }
}

export function transferReadableStream<
  ChunkType extends Transferable = AudioData | VideoFrame
>(
  stream: ReadableStream<ChunkType>,
  apply?: boolean
): ReadableStream<ChunkType> | MessagePort {
  if (!apply) return stream
  let channel = transferMessageChannels.get(stream)
  if (!channel) {
    channel = new MessageChannel()
    transferMessageChannels.set(stream, channel)
    const port = channel.port1
    if ('getReader' in stream && typeof stream.getReader === 'function') {
      // readable stream
      const readableToE = new ReadableToExternal<ChunkType>({ port })
      stream.pipeTo(readableToE.writable).catch((error) => {
        throw error
      })
    } else {
      console.log('Stream error:', stream)
      throw new Error('Not a readable stream')
    }
  }
  return channel.port2
}

export function transferWriteableStream<
  ChunkType extends Transferable = AudioData | VideoFrame
>(
  stream: WritableStream<ChunkType>,
  apply?: boolean
): WritableStream<ChunkType> | MessagePort {
  if (!apply) return stream
  let channel = transferMessageChannels.get(stream)
  if (!channel) {
    channel = new MessageChannel()
    transferMessageChannels.set(stream, channel)
    const port = channel.port1
    if ('getWriter' in stream && typeof stream.getWriter === 'function') {
      // writable stream
      const readableFromE = new ReadableFromExternal<ChunkType>({ port })
      readableFromE.readable.pipeTo(stream).catch((error) => {
        throw error
      })
    } else {
      console.log('Stream error:', stream)
      throw new Error('Not a writable stream')
    }
  }
  return channel.port2
}

export function receiveReadableStream<
  ChunkType extends Transferable = AudioData | VideoFrame
>(port: MessagePort | ReadableStream<ChunkType>): ReadableStream<ChunkType> {
  if ('getReader' in port) return port
  return new ReadableFromExternal<ChunkType>({ port }).readable
}

export function receiveWritableStream<
  ChunkType extends Transferable = AudioData | VideoFrame
>(port: MessagePort | WritableStream<ChunkType>): WritableStream<ChunkType> {
  if ('getWriter' in port) return port
  return new ReadableToExternal<ChunkType>({ port }).writable
}
