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
import { ImageSegmenter } from '@mediapipe/tasks-vision'
import visionWasmModuleJs from '@mediapipe/tasks-vision/vision_wasm_module_internal.js?url'
import visionWasmModuleBinary from '@mediapipe/tasks-vision/vision_wasm_module_internal.wasm?url'
import type {
  AVMediaPipeWorkerRequest,
  AVMediaPipeWorkerResponse,
  BackgroundRemoverConfigOptions,
  BackgroundRemoverType,
  RGBColor
} from './index.ts'

interface MediaPipeWorkerGlobalScope {
  postMessage(message: AVMediaPipeWorkerResponse, transfer: VideoFrame[]): void
  addEventListener(
    type: 'message',
    listener: (event: MessageEvent<AVMediaPipeWorkerRequest>) => void
  ): void
}

interface AVBackgroundRemoverOptions {
  mpworkid: number
}

interface ProcessFrameOptions {
  frame: VideoFrame
  requestid: string
}

const workerSelf = globalThis as unknown as MediaPipeWorkerGlobalScope

class AVBackgroundRemover {
  private static readonly fragmentShaderCodeColor: string = `#version 300 es
  precision mediump float;
 
  uniform sampler2D image;
  uniform sampler2D mask;
   
  in vec2 texCoord;
  out vec4 fragColor;
  uniform vec4 backgroundColor;
   
  void main() {
     vec4 imageColor = texture(image, texCoord);
     float maskval = texture(mask, texCoord).r;
     float intval = smoothstep(0.6,0.85,maskval);
     fragColor = mix(backgroundColor,imageColor,intval);
  }`

  private static readonly fragmentShaderCodeBlur: string = `#version 300 es
  precision mediump float;
 
  uniform sampler2D image;
  uniform sampler2D mask;
   
  in vec2 texCoord;
  out vec4 fragColor;
   
  void main() {
     vec4 imageColor = texture(image, texCoord);
     float maskval = texture(mask, texCoord).r;
     float intval = smoothstep(0.6,0.85,maskval);
     imageColor = texture(image, texCoord);
     if (intval < 1.0) {
        vec2 texelSize = 1.0 / vec2(textureSize(image, 0));
        float intensity = (1.0 -intval);
        vec2 rad = texelSize * intensity * intensity * 20.5;
        // poor man's not so gaussian blur
        imageColor = texture(image, texCoord + vec2(rad.s, 0));
        imageColor += texture(image, texCoord + vec2(0, rad.t));
        imageColor += texture(image, texCoord + vec2(-rad.s, 0));
        imageColor += texture(image, texCoord + vec2(0, -rad.t));
        imageColor += texture(image, texCoord + 0.70710 * vec2(rad.s, rad.t));
        imageColor += texture(image, texCoord + 0.70710 * vec2(-rad.s, -rad.t));
        imageColor += texture(image, texCoord + 0.70710 * vec2(rad.s, -rad.t));
        imageColor += texture(image, texCoord + 0.70710 * vec2(-rad.s, rad.t));
        rad *= 2.0;
        imageColor += texture(image, texCoord + vec2(rad.s, 0));
        imageColor += texture(image, texCoord + vec2(0, rad.t));
        imageColor += texture(image, texCoord + vec2(-rad.s, 0));
        imageColor += texture(image, texCoord + vec2(0, -rad.t));
        imageColor += texture(image, texCoord + 0.70710 * vec2(rad.s, rad.t));
        imageColor += texture(image, texCoord + 0.70710 * vec2(-rad.s, -rad.t));
        imageColor += texture(image, texCoord + 0.70710 * vec2(rad.s, -rad.t));
        imageColor += texture(image, texCoord + 0.70710 * vec2(-rad.s, rad.t));
        imageColor*=1.0/16.0;
     }
     fragColor = imageColor;
  }`

  private static readonly vertexShaderCode: string = `#version 300 es
  in vec4 aPosition;
  in vec2 aTexCoord;
  out vec2 texCoord;
 
  void main() {
    gl_Position = aPosition;
    texCoord = aTexCoord;
  }
  `
  private mpworkid: number
  private canvas: OffscreenCanvas
  private type: BackgroundRemoverType
  private color: RGBColor
  private segmenter: Promise<ImageSegmenter>
  private timeorigin?: number
  private inprogress?: Promise<void>
  private gl?: WebGL2RenderingContext
  private vShader?: WebGLShader
  private fShaderColor?: WebGLShader
  private fShaderBlur?: WebGLShader
  private programColor?: WebGLProgram
  private programBlur?: WebGLProgram
  private program?: WebGLProgram
  private texture?: WebGLTexture
  private texturemask?: WebGLTexture
  private posBuffer?: WebGLBuffer
  private texCoordBuffer?: WebGLBuffer
  private imageLoc: WebGLUniformLocation | null = null
  private maskLoc: WebGLUniformLocation | null = null
  private backColLoc: WebGLUniformLocation | null = null
  private posAttrLoc = -1
  private texCoordAttrLoc = -1

  constructor(options: AVBackgroundRemoverOptions) {
    this.mpworkid = options.mpworkid
    this.canvas = new OffscreenCanvas(320, 240)
    this.type = 'blur' // can be 'blur or 'color'
    this.color = { r: 1, g: 0, b: 0 }
    this.initGlObjects()

    this.segmenter = this.initSegmenter()
    this.segmenter.catch((error) => {
      console.log('Problem creating Image segmenter', error)
    })
    this.timeorigin = undefined
  }

  private initGlObjects(): void {
    try {
      const gl = this.canvas.getContext('webgl2')
      if (!gl) {
        throw new Error('Could not initialize WebGL2 context')
      }
      this.gl = gl
      // init shaders
      const vShader = gl.createShader(gl.VERTEX_SHADER)
      if (!vShader) {
        throw new Error('Could not create BackgroundVertexShader')
      }
      this.vShader = vShader
      gl.shaderSource(vShader, AVBackgroundRemover.vertexShaderCode)
      gl.compileShader(vShader)

      if (!gl.getShaderParameter(vShader, gl.COMPILE_STATUS)) {
        const info = gl.getShaderInfoLog(vShader)
        throw new Error(
          `Could not compile BackgroundVertexShader program. \n\n${info}`
        )
      }
      const fShaderColor = gl.createShader(gl.FRAGMENT_SHADER)
      if (!fShaderColor) {
        throw new Error('Could not create BackgroundFragmentShader Color')
      }
      this.fShaderColor = fShaderColor
      gl.shaderSource(fShaderColor, AVBackgroundRemover.fragmentShaderCodeColor)
      gl.compileShader(fShaderColor)

      if (!gl.getShaderParameter(fShaderColor, gl.COMPILE_STATUS)) {
        const info = gl.getShaderInfoLog(fShaderColor)
        throw new Error(
          `Could not compile BackgroundFragmentShader Color program. \n\n${info}`
        )
      }

      const fShaderBlur = gl.createShader(gl.FRAGMENT_SHADER)
      if (!fShaderBlur) {
        throw new Error('Could not create BackgroundFragmentShader Blur')
      }
      this.fShaderBlur = fShaderBlur
      gl.shaderSource(fShaderBlur, AVBackgroundRemover.fragmentShaderCodeBlur)
      gl.compileShader(fShaderBlur)

      if (!gl.getShaderParameter(fShaderBlur, gl.COMPILE_STATUS)) {
        const info = gl.getShaderInfoLog(fShaderBlur)
        throw new Error(
          `Could not compile BackgroundFragmentShader Clur program. \n\n${info}`
        )
      }

      const programColor = gl.createProgram()
      if (!programColor) {
        throw new Error('Could not create Background program color')
      }
      this.programColor = programColor

      gl.attachShader(programColor, vShader)
      gl.attachShader(programColor, fShaderColor)

      gl.linkProgram(programColor)

      if (!gl.getProgramParameter(programColor, gl.LINK_STATUS)) {
        const info = gl.getProgramInfoLog(programColor)
        throw new Error(`Could not link Background program color. \n\n${info}`)
      }

      const programBlur = gl.createProgram()
      if (!programBlur) {
        throw new Error('Could not create Background program blur')
      }
      this.programBlur = programBlur

      gl.attachShader(programBlur, vShader)
      gl.attachShader(programBlur, fShaderBlur)

      gl.linkProgram(programBlur)

      if (!gl.getProgramParameter(programBlur, gl.LINK_STATUS)) {
        const info = gl.getProgramInfoLog(programBlur)
        throw new Error(`Could not link Background program blur. \n\n${info}`)
      }

      this.selectProgram()

      const texture = gl.createTexture()
      if (!texture) {
        throw new Error('Could not create image texture')
      }
      this.texture = texture

      const texturemask = gl.createTexture()
      if (!texturemask) {
        throw new Error('Could not create mask texture')
      }
      this.texturemask = texturemask
      gl.bindTexture(gl.TEXTURE_2D, texturemask)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)

      gl.enableVertexAttribArray(this.posAttrLoc)
      const posBuffer = gl.createBuffer()
      if (!posBuffer) {
        throw new Error('Could not create position buffer')
      }
      this.posBuffer = posBuffer
      gl.bindBuffer(gl.ARRAY_BUFFER, posBuffer)
      gl.vertexAttribPointer(this.posAttrLoc, 2, gl.FLOAT, false, 0, 0)

      const positions = [-1.0, 1.0, -1.0, -1.0, 1.0, 1.0, 1.0, -1.0]
      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array(positions),
        gl.STATIC_DRAW
      )

      gl.enableVertexAttribArray(this.texCoordAttrLoc)
      const texCoordBuffer = gl.createBuffer()
      if (!texCoordBuffer) {
        throw new Error('Could not create texture coordinate buffer')
      }
      this.texCoordBuffer = texCoordBuffer
      gl.bindBuffer(gl.ARRAY_BUFFER, texCoordBuffer)
      gl.vertexAttribPointer(this.texCoordAttrLoc, 2, gl.FLOAT, false, 0, 0)

      const texCoords = [0.0, 0.0, 0.0, 1.0, 1.0, 0.0, 1.0, 1.0]
      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array(texCoords),
        gl.STATIC_DRAW
      )
    } catch (error) {
      console.log('MEDIAPIPE: error', error)
    }
  }

  private selectProgram(): void {
    const gl = this.gl
    if (!gl) {
      throw new Error('WebGL2 context not initialized')
    }

    const program = this.type === 'blur' ? this.programBlur : this.programColor
    if (!program) {
      throw new Error('WebGL2 program not initialized')
    }
    this.program = program
    gl.useProgram(program)

    this.imageLoc = gl.getUniformLocation(program, 'image')
    this.maskLoc = gl.getUniformLocation(program, 'mask')
    this.posAttrLoc = gl.getAttribLocation(program, 'aPosition')
    this.texCoordAttrLoc = gl.getAttribLocation(program, 'aTexCoord')

    if (this.type === 'color') {
      this.backColLoc = gl.getUniformLocation(program, 'backgroundColor')
      gl.uniform4f(
        this.backColLoc,
        this.color.r,
        this.color.g,
        this.color.b,
        1.0
      )
    }
  }

  private async initSegmenter(): Promise<ImageSegmenter> {
    const wasmFileSet = {
      wasmLoaderPath: visionWasmModuleJs,
      wasmBinaryPath: visionWasmModuleBinary
    }

    return ImageSegmenter.createFromOptions(wasmFileSet, {
      baseOptions: {
        modelAssetPath: new URL(
          './models/selfie_segmenter_landscape.tflite',
          import.meta.url
        ).href,
        delegate: 'GPU'
      },
      canvas: this.canvas,
      outputCategoryMask: false,
      outputConfidenceMasks: true,
      runningMode: 'VIDEO'
    })
  }

  async processFrame({ frame, requestid }: ProcessFrameOptions): Promise<void> {
    try {
      const gl = this.gl
      if (!gl) {
        throw new Error('WebGL2 context not initialized')
      }
      // may be also add the frame to be keyed, well it is the same...
      if (
        frame.displayWidth !== this.canvas.width ||
        frame.displayHeight !== this.canvas.height
      ) {
        this.canvas.width = frame.displayWidth
        this.canvas.height = frame.displayHeight
        gl.viewport(0, 0, this.canvas.width, this.canvas.height)
      }
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, this.texture ?? null)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, frame)

      const segmenter = await this.segmenter
      if (this.inprogress) await this.inprogress
      // TODO we need to make sure, that they are in order
      const { duration, timestamp, visibleRect, displayHeight, displayWidth } =
        frame

      if (
        typeof timestamp === 'number' &&
        typeof this.timeorigin === 'undefined'
      ) {
        this.timeorigin = timestamp
      }
      if (typeof this.timeorigin === 'undefined') {
        throw new Error('Missing timestamp for video frame')
      }

      const { promise: inprogress, resolve } = Promise.withResolvers<void>()
      segmenter.segmentForVideo(
        frame,
        timestamp - this.timeorigin,
        {},
        ({ confidenceMasks }) => {
          try {
            // now apply the mask to the image aka video frame
            if (this.type === 'blur') gl.useProgram(this.programBlur ?? null)
            else gl.useProgram(this.programColor ?? null)
            gl.uniform1i(this.imageLoc, 0)
            gl.uniform1i(this.maskLoc, 1)

            gl.activeTexture(gl.TEXTURE0)
            gl.bindTexture(gl.TEXTURE_2D, this.texture ?? null)
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
            gl.activeTexture(gl.TEXTURE1)
            const myMask = confidenceMasks?.[0]
            if (!myMask) {
              throw new Error('No confidence mask returned')
            }
            if (myMask.hasWebGLTexture()) {
              gl.bindTexture(gl.TEXTURE_2D, myMask.getAsWebGLTexture())
            } else if (myMask.hasUint8Array()) {
              gl.bindTexture(gl.TEXTURE_2D, this.texturemask ?? null)
              gl.texImage2D(
                gl.TEXTURE_2D,
                0,
                gl.R8,
                myMask.width,
                myMask.height,
                0,
                gl.RED,
                gl.UNSIGNED_BYTE,
                myMask.getAsUint8Array(),
                0
              )
            } else if (myMask.hasFloat32Array()) {
              gl.bindTexture(gl.TEXTURE_2D, this.texturemask ?? null)
              gl.texImage2D(
                gl.TEXTURE_2D,
                0,
                gl.R32F,
                myMask.width,
                myMask.height,
                0,
                gl.RED,
                gl.FLOAT,
                myMask.getAsFloat32Array(),
                0
              )
            }
            myMask.close()
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)

            gl.clearColor(0.0, 0.5, 0.0, 1.0)
            gl.clear(gl.COLOR_BUFFER_BIT)
            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)

            avmpworker.sendMessage({
              frame: new VideoFrame(this.canvas, {
                duration: duration ?? undefined,
                timestamp,
                visibleRect: visibleRect ?? undefined,
                displayHeight,
                displayWidth
              }),
              requestid
            })
            resolve()
          } catch (error) {
            console.log('processFrame SgV problem', error)
            resolve()
          }
        }
      )
      this.inprogress = inprogress

      await inprogress
      frame.close()
    } catch (error) {
      console.log('Image problem 2', error)
      avmpworker.sendMessage({ frame, requestid })
    }
  }

  changeConfig({ color, type }: BackgroundRemoverConfigOptions): void {
    let change = false
    if (type !== this.type) change = true
    if (type === 'blur' || type === 'color') {
      this.type = type
    }
    if (this.type === 'color' && color) change = true
    if (color) {
      const { r, g, b } = color
      this.color = { r: r / 255, g: g / 255, b: b / 255 }
    }
    if (change) {
      this.selectProgram()
    }
  }

  finalize(): void {
    this.segmenter
      .then((segmenter) => segmenter.close())
      .catch((error) => {
        console.log('Problem closing Image segmenter', error)
      })
    if (this.gl) {
      const gl = this.gl
      if (this.posBuffer) {
        gl.deleteBuffer(this.posBuffer)
        delete this.posBuffer
      }
      if (this.texCoordBuffer) {
        gl.deleteBuffer(this.texCoordBuffer)
        delete this.texCoordBuffer
      }
      if (this.texture) {
        gl.deleteTexture(this.texture)
        delete this.texture
      }
      if (this.texturemask) {
        gl.deleteTexture(this.texturemask)
        delete this.texturemask
      }
      if (this.programColor) {
        gl.deleteProgram(this.programColor)
        delete this.programColor
      }
      if (this.programBlur) {
        gl.deleteProgram(this.programBlur)
        delete this.programBlur
      }
      delete this.program
      if (this.vShader) {
        gl.deleteShader(this.vShader)
        delete this.vShader
      }
      if (this.fShaderColor) {
        gl.deleteShader(this.fShaderColor)
        delete this.fShaderColor
      }
      if (this.fShaderBlur) {
        gl.deleteShader(this.fShaderBlur)
        delete this.fShaderBlur
      }
      delete this.gl
    }
  }
}

class AVMediaPipeWorker {
  private objects = new Map<number, AVBackgroundRemover>()

  constructor(/* args */) {
    this.onMessage = this.onMessage.bind(this)
  }

  sendMessage(message: AVMediaPipeWorkerResponse): void {
    const transfer: VideoFrame[] = []
    if (message.frame) transfer.push(message.frame)
    workerSelf.postMessage(message, transfer)
  }

  onMessage(event: MessageEvent<AVMediaPipeWorkerRequest>): void {
    const task = event.data.task
    if (!event.data.mpworkid) throw new Error('no mpworkid specified')

    switch (task) {
      case 'openAVBackgroundRemover':
        {
          const newobj = new AVBackgroundRemover({
            mpworkid: event.data.mpworkid
          })
          this.objects.set(event.data.mpworkid, newobj)
        }
        break

      case 'processFrame':
        {
          const object = this.objects.get(event.data.mpworkid)
          if (object && event.data.frame) {
            object.processFrame({
              frame: event.data.frame,
              requestid: event.data.requestid
            })
          }
        }
        break

      case 'changeConfig':
        {
          const object = this.objects.get(event.data.mpworkid)
          if (object) {
            const { color, type } = event.data
            object.changeConfig({
              color,
              type
            })
          }
        }
        break

      case 'cleanUpObject':
        {
          const object = this.objects.get(event.data.mpworkid)
          if (object) {
            object.finalize()
            this.objects.delete(event.data.mpworkid)
          }
        }
        break
      default:
        console.log('Unhandled message task (AVMediaPipeWorker):', task)
    }
  }
}

console.log('AVMediaPipeWorker inited')
const avmpworker = new AVMediaPipeWorker()
workerSelf.addEventListener('message', avmpworker.onMessage)
console.log('AVMediaPipeWorker started')
