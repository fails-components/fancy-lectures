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
import React, { Component } from 'react'
import {
  AVInterface,
  type AVOutputRenderTarget,
  type AVRenderStream,
  type AVWorkerIncomingMessage
} from '@fails-components/avcore'

export interface AVVideoRenderProps {
  videoid?: string
  screenshare?: boolean
  screenshareid?: string
  width?: number
}

export interface AVVideoRenderState {
  wwidth: number
  wheight?: number
  devicePixelRatio?: number
  output?: AVRenderStream
}

export class AVVideoRender
  extends Component<AVVideoRenderProps, AVVideoRenderState>
  implements AVOutputRenderTarget
{
  private videoref: React.RefObject<HTMLCanvasElement | null>
  private readonly _webworkid: number
  private _srcwebworkid: number | null = null
  private lastcanvas: HTMLCanvasElement | null
  private offscreen?: OffscreenCanvas
  private readonly avinterf: AVInterface

  constructor(props: AVVideoRenderProps) {
    super(props)
    const avinterf = AVInterface.interf
    if (!avinterf) throw new Error('AV Interface not created')
    this.videoref = React.createRef<HTMLCanvasElement>()
    this._webworkid = avinterf.getNewId()
    this._srcwebworkid = null
    this.lastcanvas = null
    this.state = { wwidth: 100 }
    avinterf.registerForFinal(this, this._webworkid)
    AVInterface.worker.postMessage({
      task: 'newAVVideoRender',
      webworkid: this._webworkid
    } satisfies AVWorkerIncomingMessage)
    this.avinterf = avinterf // hold interface

    this.resizeeventlistener = this.resizeeventlistener.bind(this)
  }

  get webworkid(): number {
    return this._webworkid
  }

  get srcwebworkid(): number | null {
    return this._srcwebworkid
  }

  set srcwebworkid(val: number | null) {
    this._srcwebworkid = val
  }

  componentDidMount(): void {
    window.addEventListener('resize', this.resizeeventlistener)
    this.updateOffscreen()
    this.resizeeventlistener()
    this.outputStart().catch((error: unknown) => {
      console.log('Problem in outputStart', error)
    })
  }

  componentWillUnmount(): void {
    window.removeEventListener('resize', this.resizeeventlistener)
    AVInterface.worker.postMessage({
      task: 'close',
      webworkid: this._webworkid
    } satisfies AVWorkerIncomingMessage)
    if (this.state.output) this.state.output.close()
  }

  componentDidUpdate(
    prevProps: AVVideoRenderProps,
    prevState: AVVideoRenderState
  ): void {
    if (!this.props.screenshare) {
      if (prevProps.videoid !== this.props.videoid && this.state.output) {
        this.state.output.setSrcId(this.props.videoid)
      }
    } else {
      if (
        prevProps.screenshareid !== this.props.screenshareid &&
        this.state.output
      ) {
        this.state.output.setSrcId(this.props.screenshareid)
      }
    }
    if (
      (!prevState || prevState.output !== this.state.output) &&
      this.state.output
    ) {
      this.state.output.setOutputRender(this)
    }

    this.updateOffscreen()
  }

  private resizeeventlistener(): void {
    if (
      this.state.wwidth !== window.innerWidth ||
      this.state.wheight !== window.innerHeight
    ) {
      this.setState({
        wwidth: window.innerWidth,
        wheight: window.innerHeight,
        devicePixelRatio: window.devicePixelRatio || 1
      })
      const width = this.props.width || 10
      AVInterface.worker.postMessage({
        task: 'AVVideoRenderSize',
        webworkid: this._webworkid,
        width: (window.innerWidth * width) / 100,
        devicePixelRatio: window.devicePixelRatio || 1
      } satisfies AVWorkerIncomingMessage)
    }
  }

  private async outputStart(): Promise<void> {
    try {
      const avinterf = AVInterface.getInterface()
      if (!avinterf) throw new Error('AV Interface not created')
      const output = await avinterf.openVideoOutput({
        screenshare: this.props.screenshare
      })
      if (!output) throw new Error('Failed to open video output')
      output.buildIncomingPipeline()
      const initialSrcId = this.props.screenshare
        ? this.props.screenshareid
        : this.props.videoid
      if (initialSrcId) output.setSrcId(initialSrcId)
      output.setOutputRender(this)
      this.updateOffscreen()
      this.setState({ output })
    } catch (error) {
      console.log('outputStart failed', error)
    }
  }

  private updateOffscreen(): void {
    if (this.videoref.current) {
      if (this.videoref.current !== this.lastcanvas) {
        this.lastcanvas = this.videoref.current
        this.offscreen = this.videoref.current.transferControlToOffscreen()
        this.updateOffScreenRender(this.offscreen)
      }
    }
  }

  private updateOffScreenRender(offscreen: OffscreenCanvas): void {
    AVInterface.worker.postMessage(
      {
        task: 'updateOffScreenRender',
        webworkid: this._webworkid,
        offscreen
      } satisfies AVWorkerIncomingMessage,
      [offscreen]
    )
  }

  render(): React.ReactElement {
    return (
      <canvas
        ref={this.videoref}
        style={{
          display: 'block',
          background: 'black',
          maxWidth: '100vw',
          maxHeight: '100vh'
        }}
      ></canvas>
    )
  }
}
