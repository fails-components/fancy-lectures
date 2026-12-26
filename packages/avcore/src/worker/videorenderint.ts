export interface AVVideoRenderIntOptions {
  webworkid: number
}

export interface AVVideoRenderSizeOptions {
  width: number
  devicePixelRatio?: number
}

export class AVVideoRenderInt {
  private _webworkid: number
  private _offscreen: OffscreenCanvas | null
  private _ctx: OffscreenCanvasRenderingContext2D | null = null

  constructor(args: AVVideoRenderIntOptions) {
    this._webworkid = args.webworkid
    this._offscreen = null
  }

  get webworkid(): number {
    return this._webworkid
  }

  get offscreen(): OffscreenCanvas | null {
    return this._offscreen
  }

  get ctx(): OffscreenCanvasRenderingContext2D | null {
    return this._ctx
  }

  updateOffScreenRender(offscreen: OffscreenCanvas): void {
    this._offscreen = offscreen
    const ctx = offscreen.getContext('2d')
    if (!ctx) {
      throw new Error('Failed to get 2D rendering context from OffscreenCanvas')
    }
    this._ctx = ctx
  }

  updateRenderSize(args: AVVideoRenderSizeOptions): void {
    if (this._offscreen) {
      this._offscreen.width = args.width // * args.devicePixelRatio
    }
  }
}
