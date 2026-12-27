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
export interface RGBColor {
  r: number
  g: number
  b: number
}

export type BackgroundRemoverType = 'blur' | 'color'

export interface BackgroundRemoverConfigOptions {
  color?: RGBColor
  type?: BackgroundRemoverType
}

export interface BackgroundRemoverResult {
  frame: VideoFrame
}

export type BackgroundRemoverCallback = (
  frame: VideoFrame
) => Promise<BackgroundRemoverResult>

export type BackgroundRemoverConfigCallback = (
  options: BackgroundRemoverConfigOptions
) => void

export interface BackgroundRemoverHandle {
  backgroundRemover: BackgroundRemoverCallback
  backgroundRemoverConfig: BackgroundRemoverConfigCallback
}

export type AVMediaPipeWorkerRequest =
  | {
      task: 'openAVBackgroundRemover'
      mpworkid: number
    }
  | {
      task: 'processFrame'
      frame: VideoFrame
      mpworkid: number
      requestid: string
    }
  | {
      task: 'changeConfig'
      color?: RGBColor
      mpworkid: number
      type?: BackgroundRemoverType
    }
  | {
      task: 'cleanUpObject'
      mpworkid: number
    }

export interface AVMediaPipeWorkerResponse {
  requestid: string
  frame: VideoFrame
}

export class AVMediaPipe {
  private static workerInternal_?: Worker
  private static finalReg_ = new FinalizationRegistry<number>((mpworkid) => {
    AVMediaPipe.worker.postMessage({
      task: 'cleanUpObject',
      mpworkid
    } satisfies AVMediaPipeWorkerRequest)
  })
  private static mpworkid = 0
  private static reqid = 0
  private static requests = new Map<
    string,
    (result: BackgroundRemoverResult) => void
  >()

  private static get worker(): Worker {
    if (!AVMediaPipe.workerInternal_) {
      AVMediaPipe.workerInternal_ = new Worker(
        new URL('./worker.js', import.meta.url),
        {
          type: 'module'
        }
      )
      AVMediaPipe.workerInternal_.addEventListener(
        'message',
        AVMediaPipe.onMessage
      )
    }
    return AVMediaPipe.workerInternal_
  }

  private static onMessage({
    data
  }: MessageEvent<AVMediaPipeWorkerResponse>): void {
    const { requestid, frame } = data
    const request = AVMediaPipe.requests.get(requestid)
    if (request) {
      request({ frame })
      AVMediaPipe.requests.delete(requestid)
    } else {
      console.log('MEDIA PIPE unknown request', requestid, AVMediaPipe.requests)
    }
  }

  static getNewBackgroundRemover(): BackgroundRemoverHandle {
    const worker = AVMediaPipe.worker
    AVMediaPipe.mpworkid++
    const mpworkid = AVMediaPipe.mpworkid
    worker.postMessage({
      task: 'openAVBackgroundRemover',
      mpworkid
    } satisfies AVMediaPipeWorkerRequest)
    const backgroundRemover: BackgroundRemoverCallback = (frame) => {
      const requestid = AVMediaPipe.reqid++ + '_' + mpworkid
      worker.postMessage(
        {
          task: 'processFrame',
          frame,
          mpworkid,
          requestid
        } satisfies AVMediaPipeWorkerRequest,
        [frame]
      )
      const { promise, resolve } =
        Promise.withResolvers<BackgroundRemoverResult>()
      AVMediaPipe.requests.set(requestid, resolve)
      return promise
    }
    const backgroundRemoverConfig: BackgroundRemoverConfigCallback = ({
      color,
      type
    }) => {
      worker.postMessage({
        task: 'changeConfig',
        color,
        mpworkid,
        type
      } satisfies AVMediaPipeWorkerRequest)
    }
    AVMediaPipe.finalReg_.register(backgroundRemover, mpworkid)
    return { backgroundRemover, backgroundRemoverConfig }
  }
}
