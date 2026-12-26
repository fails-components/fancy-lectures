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
import {
  AVMediaPipe,
  type BackgroundRemoverCallback,
  type BackgroundRemoverConfigCallback,
  type BackgroundRemoverConfigOptions
} from './mediapipe/index.ts'
import {
  AVTransformStream,
  type AVTransformOutputKey,
  type AVTransformStreamOptions
} from './transformstream.ts'

export interface AVOneToManyOptions<
  OutputKey extends AVTransformOutputKey = AVTransformOutputKey
> extends Omit<AVTransformStreamOptions<OutputKey>, 'outputs' | 'outputmain'> {
  outputlevel: OutputKey[]
  outputlevelmain: OutputKey
}

export interface AVOneFrameToManyScalerOptions<
  OutputKey extends AVTransformOutputKey = AVTransformOutputKey
> extends AVOneToManyOptions<OutputKey> {
  outputwidth: Partial<Record<OutputKey, number>>
}

export interface ChangeBackgroundRemoverOptions extends BackgroundRemoverConfigOptions {
  off: boolean
}

export abstract class AVOneToMany<
  InputChunk = unknown,
  OutputChunk = InputChunk,
  OutputKey extends AVTransformOutputKey = AVTransformOutputKey
> extends AVTransformStream<InputChunk, OutputChunk, true, OutputKey> {
  protected outputlevelmax: OutputKey | undefined

  constructor(args: AVOneToManyOptions<OutputKey>) {
    super({
      ...args,
      outputs: args.outputlevel,
      outputmain: args.outputlevelmain
    })
    this.outputlevelmax = args.outputlevel[args.outputlevel.length - 1]
  }

  setMaxOutputLevel(outputlevelmax: number): void {
    if (outputlevelmax >= 0 && outputlevelmax <= this.outputs.length - 1) {
      this.outputlevelmax = this.outputs[outputlevelmax]
    }
  }
}
export class AVOneFrameToManyScaler<
  OutputKey extends AVTransformOutputKey = AVTransformOutputKey
> extends AVOneToMany<VideoFrame, VideoFrame, OutputKey> {
  private outputwidth: Partial<Record<OutputKey, number>>
  private off: boolean
  private backgroundOff: boolean
  private backgroundRemover?: BackgroundRemoverCallback
  private backgroundRemoverConfig?: BackgroundRemoverConfigCallback

  constructor(args: AVOneFrameToManyScalerOptions<OutputKey>) {
    super(args)
    this.outputwidth = args.outputwidth
    this.off = true
    this.backgroundOff = true
  }

  changeOff(off: boolean): void {
    this.off = off
  }

  changeBackgroundRemover({
    off,
    color,
    type
  }: ChangeBackgroundRemoverOptions): void {
    // TODO color
    this.backgroundOff = off
    if (!off) {
      if (!this.backgroundRemover || !this.backgroundRemoverConfig) {
        const { backgroundRemover, backgroundRemoverConfig } =
          AVMediaPipe.getNewBackgroundRemover()
        this.backgroundRemover = backgroundRemover
        this.backgroundRemoverConfig = backgroundRemoverConfig
      }
      this.backgroundRemoverConfig({ color, type })
    }
  }

  async transform(
    frame: VideoFrame
  ): Promise<Partial<Record<OutputKey, VideoFrame>>> {
    // ok, we calculate aspect ratio first
    const origininvaspect = frame.displayHeight / frame.displayWidth
    const targetinvaspect = 9 / 16
    let visibleRect:
      { x: number; width: number; y: number; height: number } | undefined
    if (origininvaspect !== targetinvaspect) {
      // ok we need to crop
      visibleRect = {
        x: 0,
        width: Math.max(frame.displayWidth, 1),
        y: 0.5 * (frame.displayHeight - frame.displayWidth * targetinvaspect),
        height: Math.max(((frame.displayWidth * targetinvaspect) >> 1) << 1, 1)
      }
    }
    const resframe: Partial<Record<OutputKey, VideoFrame>> = {}
    if (this.off) {
      frame.close()
      return resframe
    }
    if (visibleRect?.width === 1 && visibleRect?.height === 1) {
      frame.close()
      return resframe
    }
    if (!this.backgroundOff) {
      if (!this.backgroundRemover) {
        throw new Error('Background remover not initialized')
      }
      const oldframe = frame
      const { frame: newframe } = await this.backgroundRemover(oldframe)
      frame = newframe
      // oldframe.close() // the object is transfered and closed
    }
    for (const out of this.outputs) {
      if (
        typeof out === 'number' &&
        typeof this.outputlevelmax === 'number' &&
        out > this.outputlevelmax
      )
        continue // outlevel seems to be suspended

      // ok now we do the math and scale the frame
      const outwidth = this.outputwidth[out]
      if (outwidth === undefined) {
        throw new Error('Missing outputwidth for output ' + String(out))
      }
      const targetwidth = Math.min(outwidth, frame.displayWidth)

      resframe[out] = new VideoFrame(frame, {
        visibleRect,
        displayWidth: targetwidth,
        displayHeight: Math.max(((targetwidth * targetinvaspect) >> 1) << 1, 1)
      })
    }
    frame.close()
    return resframe
  }
}

export class AVOneToManyCopy<
  Frame extends { clone(): Frame; close(): void } = AudioData,
  OutputKey extends AVTransformOutputKey = AVTransformOutputKey
> extends AVOneToMany<Frame, Frame, OutputKey> {
  private muted: boolean

  constructor(args: AVOneToManyOptions<OutputKey>) {
    super(args)
    this.muted = true
  }

  changeMute(muted: boolean): void {
    this.muted = muted
  }

  async transform(frame: Frame): Promise<Partial<Record<OutputKey, Frame>>> {
    const resframe: Partial<Record<OutputKey, Frame>> = {}
    if (this.muted) {
      frame.close()
      return resframe
    }

    for (const out of this.outputs) {
      if (
        typeof out === 'number' &&
        typeof this.outputlevelmax === 'number' &&
        out > this.outputlevelmax
      )
        continue // outlevel seems to be suspended

      // ok now we do the math and scale the frame
      resframe[out] = frame.clone()
    }
    frame.close()
    return resframe
  }
}
