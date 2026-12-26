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
export type AVTransformOutputKey = string | number

export type AVChunkResult<OutputChunk> = OutputChunk | OutputChunk[]

export type AVTransformResult<
  OutputChunk,
  Multi extends boolean = false,
  OutputKey extends AVTransformOutputKey = AVTransformOutputKey
> =
  | (Multi extends true
      ? Partial<Record<OutputKey, AVChunkResult<OutputChunk>>>
      : AVChunkResult<OutputChunk>)
  | void

export interface AVTransformStreamOptions<
  OutputKey extends AVTransformOutputKey = AVTransformOutputKey
> {
  outputs?: OutputKey[]
  outputmain?: OutputKey
  highWaterMarkReadable?: number
  highWaterMarkWritable?: number
}

export abstract class AVTransformStream<
  InputChunk = unknown,
  OutputChunk = unknown,
  Multi extends boolean = false,
  OutputKey extends AVTransformOutputKey = AVTransformOutputKey
> {
  protected outputs: OutputKey[]
  private outputmain: OutputKey | undefined
  private multipleout: boolean
  private highWaterMarkReadable: number
  private highWaterMarkWritable: number
  private _writable: WritableStream<InputChunk>
  private _readable!:
    ReadableStream<OutputChunk> | Record<OutputKey, ReadableStream<OutputChunk>>
  private readableController?: ReadableStreamDefaultController<OutputChunk>
  private readableControllers?: Partial<
    Record<OutputKey, ReadableStreamDefaultController<OutputChunk>>
  >
  private informSkipframe?: (out: OutputKey) => void
  private pendingwrit?: PromiseWithResolvers<boolean>

  // note actually a transform stream would be more suitable, but it is not available in firefox
  constructor(args?: AVTransformStreamOptions<OutputKey>) {
    this.write = this.write.bind(this)

    if (args && args.outputs) {
      this.outputs = args.outputs
      this.outputmain = args.outputmain
      this.multipleout = true
    } else {
      this.outputs = [1 as OutputKey]
      this.outputmain = 1 as OutputKey
      this.multipleout = false
    }

    this.startReadable = this.startReadable.bind(this)
    this.pullReadable = this.pullReadable.bind(this)

    this.highWaterMarkReadable = args?.highWaterMarkReadable || 2
    this.highWaterMarkWritable = args?.highWaterMarkWritable || 2

    this.resetOutput()

    this._writable = new WritableStream<InputChunk>(
      {
        start(/*controller*/) {},
        write: this.write,
        close(/*controller*/) {},
        abort(/*reason*/) {}
      },
      { highWaterMark: this.highWaterMarkWritable }
    )
  }

  get writable(): WritableStream<InputChunk> {
    return this._writable
  }

  get readable(): Multi extends true
    ? Record<OutputKey, ReadableStream<OutputChunk>>
    : ReadableStream<OutputChunk> {
    return this._readable as Multi extends true
      ? Record<OutputKey, ReadableStream<OutputChunk>>
      : ReadableStream<OutputChunk>
  }

  abstract transform(
    chunk: InputChunk
  ):
    | Promise<AVTransformResult<OutputChunk, Multi, OutputKey>>
    | AVTransformResult<OutputChunk, Multi, OutputKey>

  setSkipframeCallback(callback: (out: OutputKey) => void): void {
    this.informSkipframe = callback
  }

  resetInput(): void {
    if (this.pendingwrit) {
      const res = this.pendingwrit.resolve
      delete this.pendingwrit
      res(true) // means skip = true
    }
  }

  resetOutput(): void {
    if (this.multipleout) {
      const oldreadableController = this.readableControllers
      const readableMap = {} as Record<OutputKey, ReadableStream<OutputChunk>>
      this.readableControllers = {}
      for (const out of this.outputs) {
        readableMap[out] = new ReadableStream<OutputChunk>(
          {
            start: (controller) => this.startReadable(controller, out),
            pull: (controller) => this.pullReadable(controller, out)
          },
          { highWaterMark: this.highWaterMarkReadable }
        )
      }
      this._readable = readableMap
      for (const out of this.outputs) {
        if (oldreadableController && oldreadableController[out]) {
          try {
            oldreadableController[out].close()
          } catch (error) {
            console.log('problem close resetOutput:', error)
          }
        }
      }
    } else {
      const oldreadableController = this.readableController
      this._readable = new ReadableStream<OutputChunk>(
        {
          start: this.startReadable,
          pull: this.pullReadable
        },
        { highWaterMark: this.highWaterMarkReadable }
      )
      if (oldreadableController)
        try {
          oldreadableController.close()
        } catch (error) {
          console.log('problem close resetOutput:', error)
        }
    }
  }

  async write(chunk: InputChunk): Promise<void> {
    // console.log('AVTransform write chunk', this.constructor.name, chunk)
    const finalchunk = await this.transform(chunk)

    if (!finalchunk) return

    const controller = this.multipleout
      ? this.outputmain !== undefined
        ? this.readableControllers?.[this.outputmain]
        : undefined
      : this.readableController

    if (!controller || (controller.desiredSize ?? 0) <= 0) {
      // console.log('block output ')
      if (this.pendingwrit) throw new Error('No more then one pending writ')
      this.pendingwrit = Promise.withResolvers<boolean>()
      const skip = await this.pendingwrit.promise
      if (skip) return // we should skip, due to resetInput
    }
    if (!this.multipleout) {
      const rc = this.readableController
      if (!rc) throw new Error('Readable controller not initialized')
      const singleChunk = finalchunk as AVChunkResult<OutputChunk>
      if (Array.isArray(singleChunk)) {
        singleChunk.forEach((el) => {
          rc.enqueue(el)
        })
      } else {
        rc.enqueue(singleChunk)
      }
    } else {
      const multiChunk = finalchunk as Partial<
        Record<OutputKey, AVChunkResult<OutputChunk>>
      >
      for (const out of this.outputs) {
        const curchunk: AVChunkResult<OutputChunk> | undefined = multiChunk[out]
        const outController = this.readableControllers?.[out]
        if (!outController)
          throw new Error(
            'Readable controller not initialized for output ' + String(out)
          )
        if ((outController.desiredSize ?? 0) <= 0 && out !== this.outputmain) {
          // console.log('skip output ', out)
          if (this.informSkipframe) this.informSkipframe(out)
          continue
        }
        if (curchunk) {
          if (Array.isArray(curchunk)) {
            curchunk.forEach((el) => {
              outController.enqueue(el)
            })
          } else {
            outController.enqueue(curchunk)
          }
        }
      }
    }
  }

  protected enqueueChunk(chunk: OutputChunk): void {
    if (this.multipleout || !this.readableController) {
      throw new Error(
        'enqueueChunk is only supported for single-output streams'
      )
    }
    this.readableController.enqueue(chunk)
  }

  private startReadable(
    controller: ReadableStreamDefaultController<OutputChunk>,
    out?: OutputKey
  ): void {
    if (typeof out === 'undefined') this.readableController = controller
    else if (this.readableControllers)
      this.readableControllers[out] = controller
  }

  private pullReadable(
    controller: ReadableStreamDefaultController<OutputChunk>,
    out?: OutputKey
  ): void {
    if ((controller.desiredSize ?? 0) <= 0) return

    if (
      this.pendingwrit &&
      (typeof out === 'undefined' || out === this.outputmain)
    ) {
      const res = this.pendingwrit.resolve
      delete this.pendingwrit
      res(false)
    }
  }
}
