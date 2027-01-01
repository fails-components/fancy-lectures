/*
    Fails Components (Fancy Automated Internet Lecture System - Components)
    Copyright (C)  2015-2017 (original FAILS), 
                   2021- (FAILS Components)  Marten Richter <marten.richter@freenet.de>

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
// eslint-disable-next-line import/extensions
import sha1 from 'tiny-hashes/sha1'
import React, { Component, Fragment } from 'react'
import { CloseButton, Popover, Tooltip } from '@mantine/core'
import {
  faMaximize,
  faArrowsAlt,
  faCamera,
  faChevronLeft,
  faChevronRight,
  faChevronDown,
  faArrowsLeftRight,
  faChevronUp
} from '@fortawesome/free-solid-svg-icons'
import {
  IconDownload,
  IconInfoCircle,
  IconLock,
  IconLockOpen,
  IconX
} from '@tabler/icons-react'
import { fiSteer } from '../icons/icons.tsx'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { JupyterEdit } from '@fails-components/jupyter-react-edit'
import powerByJupyterLogo from '../jupyterlogo/poweredbyjupyter-square-lightbg.svg'
import fileDownload from 'js-file-download'
import type {
  BlackboardAppDataReceiver,
  BlackboardAppIds,
  BlackboardAppPos,
  BlackboardIpynbInfo,
  BlackboardScreenShotOptions,
  BlackboardScreenShotResult
} from './blackboard.tsx'

const jupyterProxyDomains: string[] = (
  import.meta.env.REACT_APP_JUPYTER_PROXY_DOMAINS ?? ''
)
  .split(' ')
  .filter(Boolean)
  .map((el) => 'https://' + el)

export const notebookEditPseudoAppid = '1e5584e0-718c-4228-a666-0bdaf57fb82e'

type JupyterEditProps = React.ComponentProps<typeof JupyterEdit>
type JupyterDocument = JupyterEditProps['document']
type JupyterEditStateUpdate = Parameters<
  NonNullable<JupyterEditProps['stateCallback']>
>[0]

export interface AppletButtonProps {
  icon?: React.ReactNode | (() => React.ReactNode)
  selected?: boolean
  hide?: boolean
  tooltip?: string | false
  onClick?: React.MouseEventHandler<HTMLButtonElement>
  onPointerDown?: React.PointerEventHandler<HTMLButtonElement>
  onPointerMove?: React.PointerEventHandler<HTMLButtonElement>
  onPointerUp?: React.PointerEventHandler<HTMLButtonElement>
}

interface DictCursor {
  length: number
  pos: number
  chunk: Uint8Array
  chunkview: DataView
}

type DictPrimitive = string | number | bigint | boolean | null | undefined
type DictValue = DictPrimitive | DictRecord | DictValue[]
interface DictRecord {
  [key: string]: DictValue
}

interface JupyterInterceptorUpdate {
  path: string
  mime: string
  state: DictRecord
}

interface StoredCompressState {
  state: DictRecord
  fullstate: DictRecord
}

interface StoredDecompressState {
  state: DictRecord
  fullstate: DictRecord
  mime: string
}

type GetRefFullStateCallback = (path: string, mime: string) => DictRecord

interface ProxyConfig {
  allowedSites?: string[]
}

interface JupyterLicensePackage {
  name?: string
  versionInfo?: string
  licenseId?: string
  extractedText?: string
}

interface JupyterLicenseBundle {
  packages?: JupyterLicensePackage[]
}

interface JupyterLicensesResponse {
  licenses?: {
    bundles?: Record<string, JupyterLicenseBundle | undefined>
  }
}

type MoveButtonId = 'resize' | 'move'

interface PointerPoint {
  x: number
  y: number
}

interface ResizeDelta {
  width: number
  height: number
}

export interface JupyterHubletProps {
  pos: BlackboardAppPos
  scrollpos: number
  scrollheight: number
  deactivated?: boolean
  isnotepad?: boolean
  bbwidth: number
  zIndex: number
  appids?: BlackboardAppIds
  ipynb?: BlackboardIpynbInfo
  master?: boolean
  laserPointerOn?: boolean
  makeAppletMaster?: () => void
  screenShotSaver?: (
    options: BlackboardScreenShotOptions
  ) => Promise<BlackboardScreenShotResult>
  closeApp?: () => void
  submitAppPosition?: (
    x: number,
    y: number,
    width: number,
    height: number,
    deactivated: boolean
  ) => void
  submitStateUpdate?: (update: Uint8Array) => void
  setStateReceiver?: (receiver: BlackboardAppDataReceiver) => void
  addPicture?: (
    x: number,
    y: number,
    width: number,
    height: number,
    sha: string
  ) => void
}

export interface JupyterHubletState {
  movemodeactiv: Partial<Record<MoveButtonId, boolean>>
  kernelStatus: string
  appLocked: boolean
  allowedSites?: string[]
  jupyteredit?: boolean
  jupyterDocument?: JupyterDocument
  appletwidth?: number
  appletheight?: number
  movepos?: PointerPoint
  resize?: ResizeDelta
  jupyterState?: JupyterEditStateUpdate
  jupyterInfoOpen?: boolean
}

export class AppletButton extends Component<AppletButtonProps> {
  private buttonRef: React.RefObject<HTMLButtonElement | null>

  public constructor(args: AppletButtonProps) {
    super(args)
    this.buttonRef = React.createRef<HTMLButtonElement>()
  }

  public setPointerCapture(pointerid: number): void {
    this.buttonRef.current?.setPointerCapture?.(pointerid)
  }

  public render(): React.ReactElement {
    const icon: React.ReactNode =
      typeof this.props.icon === 'function'
        ? this.props.icon()
        : this.props.icon
    const style: React.CSSProperties = {}
    if (this.props.hide) style.visibility = 'hidden'
    const btn = (
      <button
        className={
          this.props.selected
            ? 'appletButtons appletButtonSelected'
            : 'appletButtons'
        }
        ref={this.buttonRef}
        style={style}
        onClick={this.props.onClick}
        onPointerDown={this.props.onPointerDown}
        onPointerMove={this.props.onPointerMove}
        onPointerUp={this.props.onPointerUp}
      >
        {icon}
      </button>
    )
    if (this.props.tooltip) {
      return (
        <Tooltip
          label={this.props.tooltip}
          color='#009688'
          position='top'
          openDelay={1000}
          zIndex={1400}
          withArrow
        >
          {btn}
        </Tooltip>
      )
    }
    return btn
  }
}

class Dict {
  protected static readonly reservedTypes = 32
  protected _dictIndex!: Map<string, number>
  protected _dict!: string[]
  protected _dictWindowPointer!: number
  protected _dictId: number | undefined

  public constructor() {
    this.resetDict()
  }

  public resetDict(): void {
    this._dictIndex = new Map<string, number>()
    this._dict = []
    this._dictWindowPointer = 0
    this._dictId = undefined
  }
}

class DictCompressor extends Dict {
  private static readonly maxBufferSize = 4 * 1024 * 1024
  private _compressorId: string
  private _dictNum: number

  public constructor() {
    super()
    this._compressorId = Math.random().toString(36).substr(2, 9)
    this._dictNum = 0
  }

  public codeState(
    path: string,
    mime: string,
    state: DictRecord,
    reffullstate?: DictRecord
  ): Uint8Array {
    // we will compress the incoming state, with a special dictionary

    const chunk = new Uint8Array(32768)
    const cur: DictCursor = {
      length: 32768,
      pos: 0,
      chunk,
      chunkview: new DataView(chunk.buffer)
    }
    if (typeof this._dictId === 'undefined') {
      this._dictNum++
      this._dictId = parseInt(
        '0x' +
          sha1(this._compressorId + this._dictNum.toString(36)).substr(0, 8),
        16
      )
    }
    // header
    this.checkLength(5, cur)
    cur.chunkview.setUint8(cur.pos, 1) // version
    cur.chunkview.setUint32(cur.pos + 1, this._dictId) // unique stream id
    cur.pos += 5
    this.writeString(path, cur)
    this.writeString(mime, cur)

    this.writeObject(state, cur, reffullstate)
    return new Uint8Array(cur.chunk.buffer, 0, cur.pos)
  }

  private checkLength(length: number, cur: DictCursor): void {
    if (cur.pos + length >= cur.length) {
      const oldlength = cur.length
      const newlength = oldlength * 2
      if (
        newlength > DictCompressor.maxBufferSize ||
        cur.pos + length >= newlength
      ) {
        throw new Error('Compressed state buffer exceeded maximum allowed size')
      }
      const oldchunk = cur.chunk
      cur.chunk = new Uint8Array(newlength)
      cur.chunk.set(oldchunk, 0)
      cur.length = newlength
      // reallocate
      cur.chunkview = new DataView(cur.chunk.buffer)
    }
  }

  private writeObject(
    val: DictRecord,
    cur: DictCursor,
    reffullstate?: DictValue
  ): void {
    const refObj =
      reffullstate !== null &&
      typeof reffullstate === 'object' &&
      !Array.isArray(reffullstate)
        ? reffullstate
        : undefined
    this.writeSimpleType(8, cur) // Start of Object
    for (const [key, value] of Object.entries(val)) {
      // first code the key, we allow a dictionary of 65635 - reserved types values
      this.writeString(key, cur)
      // now we code the value
      this.writeBasicTypes(value, cur, refObj?.[key])
      if (
        refObj &&
        (!refObj[key] ||
          typeof refObj[key] !== 'object' ||
          typeof value !== typeof refObj[key] ||
          Array.isArray(value) !== Array.isArray(refObj[key]))
      )
        refObj[key] = value
    }
    this.writeSimpleType(9, cur) // End of Object
  }

  private writeArray(
    val: DictValue[],
    cur: DictCursor,
    reffullstate?: DictValue
  ): void {
    const refArr = Array.isArray(reffullstate) ? reffullstate : undefined
    this.writeSimpleType(9, cur) // Start of Array
    const length = Math.min(val.length, 254)
    this.writeVarType(length, cur)
    for (let ind = 0; ind < length; ind++) {
      // now we code the value
      this.writeBasicTypes(val[ind], cur, refArr?.[ind])
      if (
        refArr &&
        (!refArr[ind] ||
          typeof refArr[ind] !== 'object' ||
          typeof val[ind] !== typeof refArr[ind] ||
          Array.isArray(val[ind]) !== Array.isArray(refArr[ind]))
      )
        refArr[ind] = val[ind]
    }
  }

  private writeBasicTypes(
    value: DictValue,
    cur: DictCursor,
    reffullstate?: DictValue
  ): void {
    /* if (value === reffullstate) {
      return this.writeSimpleType(12, cur) // we coded use reffull state
    } */
    switch (typeof value) {
      case 'undefined':
        this.writeSimpleType(1, cur)
        break
      case 'boolean':
        if (value === true) this.writeSimpleType(2, cur)
        else this.writeSimpleType(3, cur)
        break
      case 'number':
        if (
          !Number.isInteger(value) ||
          value < -2147483648 ||
          value > 2147483647
        ) {
          this.writeFloat(value, cur)
        } else if (value > -127 && value < 128) {
          this.writeBInt(value, cur)
        } else {
          this.writeInt(value, cur)
        }
        break
      case 'bigint':
        this.writeBigInt(value, cur)
        break
      case 'object':
        if (Array.isArray(value)) {
          this.writeArray(value, cur, reffullstate)
        } else if (value === null) {
          this.writeSimpleType(10, cur)
        } else {
          this.writeObject(value, cur, reffullstate)
        }
        break
      case 'string':
        this.writeString(value, cur)
        break
      case 'function':
      case 'symbol':
      default:
        throw new Error('Default/symbol/function case is forbidden')
    }
  }

  private writeSimpleType(type: number, cur: DictCursor): void {
    this.writeVarType(type, cur)
  }

  private writeVarType(type: number, cur: DictCursor): void {
    if (type < 0x80) {
      this.checkLength(1, cur)
      cur.chunkview.setUint8(cur.pos, type)
      cur.pos += 1
    } else {
      this.checkLength(2, cur)
      cur.chunkview.setUint8(cur.pos, (type & 0x7f) | 0x80)
      cur.chunkview.setUint8(cur.pos + 1, (type >> 7) & 0xff)
      cur.pos += 2
    }
  }

  private writeBInt(value: number, cur: DictCursor): void {
    this.writeVarType(11, cur)
    this.checkLength(1, cur)
    cur.chunkview.setInt8(cur.pos, value)
    cur.pos += 1
  }

  private writeInt(value: number, cur: DictCursor): void {
    this.writeVarType(4, cur)
    this.checkLength(4, cur)
    cur.chunkview.setInt32(cur.pos, value)
    cur.pos += 4
  }

  private writeBigInt(value: bigint, cur: DictCursor): void {
    this.writeVarType(6, cur)
    this.checkLength(8, cur)
    cur.chunkview.setBigInt64(cur.pos, value)
    cur.pos += 8
  }

  private writeFloat(value: number, cur: DictCursor): void {
    this.writeVarType(5, cur)
    this.checkLength(4, cur)
    cur.chunkview.setFloat32(cur.pos, value)
    cur.pos += 4
  }

  private writeString(string: string, cur: DictCursor): void {
    this.checkLength(2 + 1 + Math.min(254, 3 * string.length), cur)
    const tencoder = new TextEncoder()
    const numtypes = 32767 - Dict.reservedTypes
    const type = this._dictIndex.get(string) || 0 // means new string
    this.writeVarType(type, cur)
    if (type === 0) {
      // we limit strings to 254 characters, seriously, 255 is reserved for future length extension
      let { written } = tencoder.encodeInto(
        string,
        cur.chunk.subarray(cur.pos + 1, cur.pos + 1 + 254)
      )
      if (written > 254) written = 254
      cur.chunkview.setUint8(cur.pos, written)
      cur.pos += written + 1
      if (this._dict[this._dictWindowPointer]) {
        this._dictIndex.delete(this._dict[this._dictWindowPointer])
      }
      this._dict[this._dictWindowPointer] = string
      this._dictIndex.set(string, this._dictWindowPointer + Dict.reservedTypes)
      this._dictWindowPointer = (this._dictWindowPointer + 1) % numtypes
    }
  }
}

class DictDecompressor extends Dict {
  public decodeState(
    buffer: Uint8Array,
    getReffullstate: GetRefFullStateCallback
  ): JupyterInterceptorUpdate | undefined {
    // we will compress the incoming state, with a special dictionary
    try {
      const cur: DictCursor = {
        length: buffer.byteLength,
        pos: 0,
        chunk: buffer,
        chunkview: new DataView(
          buffer.buffer,
          buffer.byteOffset,
          buffer.byteLength
        )
      }

      this.checkLength(5, cur)
      const version = cur.chunkview.getUint8(cur.pos) // version
      if (version !== 1)
        throw new Error('Unsupported compression version and type')
      const dictId = cur.chunkview.getUint32(cur.pos + 1) // unique stream id
      if (dictId !== this._dictId) {
        // May be we need a map of dictionaries?
        this.resetDict()
        this._dictId = dictId
      }
      cur.pos += 5

      const path = this.readString(cur)
      const mime = this.readString(cur)
      const reffullstate = getReffullstate(path, mime)

      const state = this.readObject(cur, reffullstate)
      if (typeof state === 'undefined') return undefined
      return { path, mime, state }
    } catch (error) {
      console.log('decode State error: ', error)
      return undefined
    }
  }

  private checkLength(length: number, cur: DictCursor): void {
    if (cur.pos + length > cur.length) {
      throw new Error('Unexpected end of compressed buffer')
    }
  }

  private readObject(
    cur: DictCursor,
    reffullstate?: DictValue
  ): DictRecord | undefined {
    const refObj =
      reffullstate !== null &&
      typeof reffullstate === 'object' &&
      !Array.isArray(reffullstate)
        ? reffullstate
        : undefined
    const type = this.readSimpleType(cur) // Start of Object
    if (type !== 8) return undefined // not a object
    const retobj: DictRecord = {}
    while (true) {
      // first code the key, we allow a dictionary of 65635 - reserved types values
      const key = this.readString(cur)
      if (typeof key === 'undefined') {
        // broken
        return undefined
      }
      // now we code the value
      const value = this.readBasicTypes(cur, refObj?.[key])
      if (
        refObj &&
        (!refObj[key] ||
          typeof refObj[key] !== 'object' ||
          typeof value !== typeof refObj[key] ||
          Array.isArray(value) !== Array.isArray(refObj[key]))
      )
        refObj[key] = value
      retobj[key] = value
      const ntype = this.peakSimpleType(cur)
      if (ntype === 9) break // end of object
    }
    this.readSimpleType(cur) // End of Object
    return retobj
  }

  private readArray(
    cur: DictCursor,
    reffullstate?: DictValue
  ): DictValue[] | undefined {
    const refArr = Array.isArray(reffullstate) ? reffullstate : undefined
    const type = this.readSimpleType(cur) // Start of array
    if (type !== 9) return undefined // not a array
    const length = this.readVarType(cur)
    const retarray: DictValue[] = new Array<DictValue>(length)
    for (let ind = 0; ind < length; ind++) {
      // now we code the value
      const value = this.readBasicTypes(cur, refArr?.[ind])
      if (
        refArr &&
        (!refArr[ind] ||
          typeof refArr[ind] !== 'object' ||
          typeof value !== typeof refArr[ind] ||
          Array.isArray(value) !== Array.isArray(refArr[ind]))
      )
        refArr[ind] = value
      retarray[ind] = value
    }
    return retarray
  }

  private readBasicTypes(cur: DictCursor, reffullstate?: DictValue): DictValue {
    const ptype = this.peakSimpleType(cur)
    switch (ptype) {
      case 12: // reffullstate
        this.readSimpleType(cur)
        return reffullstate
      case 1: // 'undefined':
        this.readSimpleType(cur)
        return undefined
      case 2: // boolean true
        this.readSimpleType(cur)
        return true
      case 3: // boolean false
        this.readSimpleType(cur)
        return false
      case 5: // number float
        return this.readFloat(cur)
      case 11: // number byte int
        return this.readBInt(cur)
      case 4:
        return this.readInt(cur)
      case 6:
        return this.readBigInt(cur)
      case 8:
        return this.readObject(cur, reffullstate)
      case 9:
        return this.readArray(cur, reffullstate)
      case 10:
        this.readSimpleType(cur)
        return null
      default:
        if (ptype !== 0 && ptype < Dict.reservedTypes) {
          throw new Error('Unknown compressed type: ' + ptype)
        }
        // string
        return this.readString(cur)
    }
  }

  private readSimpleType(cur: DictCursor): number {
    return this.readVarType(cur)
  }

  private peakSimpleType(cur: DictCursor): number {
    return this.peakVarType(cur)
  }

  private readVarType(cur: DictCursor): number {
    this.checkLength(1, cur)
    let type = cur.chunkview.getUint8(cur.pos)
    cur.pos += 1
    if (type & 0x80) {
      this.checkLength(1, cur)
      const next = cur.chunkview.getUint8(cur.pos)
      cur.pos += 1
      type = (type & 0x7f) | (next << 7)
    }
    return type
  }

  private peakVarType(cur: DictCursor): number {
    this.checkLength(1, cur)
    let type = cur.chunkview.getUint8(cur.pos)
    if (type & 0x80) {
      this.checkLength(2, cur)
      const next = cur.chunkview.getUint8(cur.pos + 1)
      type = (type & 0x7f) | (next << 7)
    }
    return type
  }

  private readBInt(cur: DictCursor): number | undefined {
    const type = this.readVarType(cur)
    if (type !== 11) return undefined
    this.checkLength(1, cur)
    const value = cur.chunkview.getInt8(cur.pos)
    cur.pos += 1
    return value
  }

  private readInt(cur: DictCursor): number | undefined {
    const type = this.readVarType(cur)
    if (type !== 4) return undefined
    this.checkLength(4, cur)
    const value = cur.chunkview.getInt32(cur.pos)
    cur.pos += 4
    return value
  }

  private readBigInt(cur: DictCursor): bigint | undefined {
    const type = this.readVarType(cur)
    if (type !== 6) return undefined
    this.checkLength(8, cur)
    const value = cur.chunkview.getBigInt64(cur.pos)
    cur.pos += 8
    return value
  }

  private readFloat(cur: DictCursor): number | undefined {
    const type = this.readVarType(cur)
    if (type !== 5) return undefined
    this.checkLength(4, cur)
    const value = cur.chunkview.getFloat32(cur.pos)
    cur.pos += 4
    return value
  }

  private readString(cur: DictCursor): string {
    const tdecoder = new TextDecoder()
    const numtypes = 32767 - Dict.reservedTypes
    const type = this.readVarType(cur)

    // const type = this._dictIndex.get(string) || 0 // means new string
    if (type === 0) {
      // we limit strings to 254 characters, seriously, 255 is reserved for future length extension
      this.checkLength(1, cur)
      const length = cur.chunkview.getUint8(cur.pos)
      cur.pos++
      if (length > 254) throw new Error('Invalid string data')
      this.checkLength(length, cur)
      const data = cur.chunk.subarray(cur.pos, cur.pos + length)
      const string = tdecoder.decode(data)
      cur.pos += length
      if (this._dict[this._dictWindowPointer]) {
        this._dictIndex.delete(this._dict[this._dictWindowPointer])
      }
      this._dict[this._dictWindowPointer] = string
      this._dictIndex.set(string, this._dictWindowPointer + Dict.reservedTypes)
      this._dictWindowPointer = (this._dictWindowPointer + 1) % numtypes
      return string
    }
    const dictindex = type - Dict.reservedTypes
    if (typeof this._dict[dictindex] === 'undefined')
      throw new Error('Unknown dictionary value')
    return this._dict[dictindex]
  }
}

// will likely go into fails data, when ready
class JupyterStateStore {
  private _state: Map<string, StoredCompressState>
  private _dstate: Map<string, StoredDecompressState>
  private dictCompress: DictCompressor
  private dictDecompress: DictDecompressor

  public constructor() {
    this._state = new Map<string, StoredCompressState>()
    this._dstate = new Map<string, StoredDecompressState>()
    this.dictCompress = new DictCompressor()
    this.dictDecompress = new DictDecompressor()
  }

  public flushCompress(): void {
    this._state = new Map<string, StoredCompressState>()
    this.dictCompress.resetDict()
  }

  public updateState(key: string, mime: string, state: DictRecord): Uint8Array {
    let old = this._state.get(key)
    if (!old) {
      // in state we have the current diff as in the message
      // in fullstate, we do not allow deletes, e.g. for plotly,
      // that confuses a state with a message mechanism
      // but the messages are diffs...
      old = { state: {}, fullstate: {} }
      this._state.set(key, old)
    }

    /* const objdiff = diff(old.state, state)
    const objdifffull = diff(old.fullstate, state)
    diffApply(old.state, objdiff)
    diffApply(
      old.fullstate,
      objdiff.filter((cmd) => cmd.op !== 'remove')
    )
    console.log(
      'current states',
      old.state,
      old.fullstate,
      JSON.stringify(state).length,
      JSON.stringify(objdiff).length,
      JSON.stringify(objdifffull).length
    )
      */
    const coded = this.dictCompress.codeState(key, mime, state, old.fullstate)
    /* console.log(
      'coded state test',
      JSON.stringify(state).length,
      coded.byteLength
    )
    console.log('fullstate', old.fullstate) */
    /*
    console.log(
      'coded state diff',
      diff(state, decoded?.state),
      state,
      decoded?.state
    )
    console.log(
      'coded fullstate diff',
      diff(old.fullstate, dold.fullstate),
      old.fullstate,
      dold.fullstate
    )
    console.log('coded state path', key, decoded?.path, mime, decoded?.mime) */

    // return objdiff
    return coded
  }

  public receiveData(
    buffer: Uint8Array | ArrayBuffer
  ): JupyterInterceptorUpdate | undefined {
    const decoded = this.dictDecompress.decodeState(
      new Uint8Array(buffer),
      (path: string, mime: string) => {
        let dold = this._dstate.get(path)
        if (!dold) {
          // in state we have the current diff as in the message
          // in fullstate, we do not allow deletes, e.g. for plotly,
          // that confuses a state with a message mechanism
          // but the messages are diffs...
          dold = { state: {}, fullstate: {}, mime }
          this._dstate.set(path, dold)
        }
        return dold.fullstate
      }
    )
    return decoded
  }

  public getAllStateData(): JupyterInterceptorUpdate[] {
    const toret: JupyterInterceptorUpdate[] = []
    for (const [key, value] of this._dstate.entries()) {
      toret.push({ path: key, mime: value.mime, state: value.fullstate })
    }
    return toret
  }
}

export class JupyterHublet extends Component<
  JupyterHubletProps,
  JupyterHubletState
> {
  private buttonRef: Record<MoveButtonId, React.RefObject<AppletButton | null>>
  private jupyteredit: React.RefObject<JupyterEdit | null>
  private jupytereditembedding: React.RefObject<HTMLDivElement | null>
  private kernelStatusRef: React.RefObject<HTMLDivElement | null>
  private moveid: Partial<Record<MoveButtonId, number>>
  private movemodeactiv: Partial<Record<MoveButtonId, boolean>>
  private moveposcurrent: Partial<Record<MoveButtonId, PointerPoint>>
  private moveposstart: Partial<Record<MoveButtonId, PointerPoint>>
  private lastmovetime: Partial<Record<MoveButtonId, number>>
  private appletwidth: number
  private appletheight: number
  private jState: JupyterStateStore
  private pendingStateUpdates: (Uint8Array | ArrayBuffer)[]
  private kernelReady: boolean
  private pendingKernelReadyTrigger?: ReturnType<typeof setTimeout>

  public constructor(props: JupyterHubletProps) {
    super(props)
    this.buttonRef = {
      resize: React.createRef<AppletButton>(),
      move: React.createRef<AppletButton>()
    }
    this.jupyteredit = React.createRef<JupyterEdit>()
    this.jupytereditembedding = React.createRef<HTMLDivElement>()
    this.kernelStatusRef = React.createRef<HTMLDivElement>()
    this.moveid = {}
    this.movemodeactiv = {}
    this.moveposcurrent = {}
    this.moveposstart = {}
    this.lastmovetime = {}
    this.state = {
      movemodeactiv: {},
      kernelStatus: 'unknown',
      appLocked: true
    }
    this.appletwidth = 100
    this.appletheight = 100
    this.jState = new JupyterStateStore()
    this.pendingStateUpdates = []
    this.kernelReady = false
  }

  public componentDidMount(): void {
    // we just got mounted, we should load the file
    this.pendingStateUpdates = [] // clear state updates
    this.kernelReady = false

    fetch(new URL('/config/proxy.json', window.location.origin), {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json'
      }
    })
      .then(async (res) => {
        if (!res.ok) {
          throw new Error('HTTP error! status:' + res.status)
        }
        const config = (await res.json()) as ProxyConfig | null
        console.log('We got a proxy config', config)
        if (config?.allowedSites) {
          this.setState({ allowedSites: config.allowedSites })
        }
      })
      .catch((error) => {
        console.log(
          'Get config/proxy.json problem/not found, this must not be an error',
          error
        )
      })

    this.jState.flushCompress()
    this.tryLoadJupyterFile()
    if (this.props.setStateReceiver) {
      this.installStateReceiver()
    }
  }

  public componentDidUpdate(
    prevProps: JupyterHubletProps,
    prevState: JupyterHubletState
  ): void {
    if (this.props.ipynb?.sha !== prevProps.ipynb?.sha) {
      this.setState({ jupyteredit: false })
      this.pendingStateUpdates = [] // clear state updates
      this.kernelReady = false
      this.jState.flushCompress()
      this.tryLoadJupyterFile()
    }
    if (
      this.props.appids?.appid !== prevProps.appids?.appid &&
      this.props.appids?.appid === notebookEditPseudoAppid
    ) {
      this.setState({ appletheight: undefined, appletwidth: undefined })
    }
    if (this.props.master !== prevProps.master) {
      // check if we have to initiate a master rescale
      this.checkAdjustAppletSize()
      if (this.props.master) {
        // we became a master, so flush the jstate
        this.jState.flushCompress()
      }
    }
    if (
      this.props.setStateReceiver &&
      this.props.setStateReceiver !== prevProps.setStateReceiver
    ) {
      this.installStateReceiver()
    }

    if (!this.props.isnotepad) {
      if (
        prevState.appLocked !== this.state.appLocked &&
        this.state.appLocked
      ) {
        // We are locked again, so go back to locked state!
        this.sendCompleteStateUpdate()
      }
    }
  }

  public componentWillUnmount(): void {
    if (this.pendingKernelReadyTrigger) {
      clearTimeout(this.pendingKernelReadyTrigger)
      delete this.pendingKernelReadyTrigger
    }
    this.props.setStateReceiver?.({})
  }

  private installStateReceiver(): void {
    if (!this.props.setStateReceiver) return
    this.props.setStateReceiver({
      receiveData: (buffer: Uint8Array | ArrayBuffer, replay: boolean) => {
        if (replay) this.pendingStateUpdates.push(buffer)
        else {
          this.receiveStateUpdate(buffer)
        }
      }
    })
  }

  private async jupyterLicense(): Promise<void> {
    if (!this.jupyteredit.current) return
    try {
      const response =
        (await this.jupyteredit.current.getLicenses()) as JupyterLicensesResponse
      const bundles = response?.licenses?.bundles
      if (!bundles) {
        console.error('No license bundles returned by Jupyter')
        return
      }
      const lines: string[] = []
      for (const [key, value] of Object.entries(bundles)) {
        lines.push(
          key + '\n' + '#'.repeat(key.length) + '\n\n',
          'Dependencies:\n'
        )
        const text = value?.packages
          ?.map?.(
            ({
              name = '',
              versionInfo = '',
              licenseId = '',
              extractedText = ''
            }) => {
              const heading = name + '(' + versionInfo + ', ' + licenseId + ')'
              return (
                heading +
                ':\n' +
                '-'.repeat(heading.length) +
                '\n' +
                extractedText
              )
            }
          )
          ?.join('\n')
        if (text) lines.push(text)
      }
      // now generate a blob and download
      const blob = new Blob([lines.join('')], {
        type: 'text/plain'
      })
      const url = URL.createObjectURL(blob)
      window.open(url, '_blank')
      URL.revokeObjectURL(url)
    } catch (error) {
      console.error('Problem loading Jupyter licenses', error)
    }
  }

  private async tryLoadJupyterFile(): Promise<void> {
    if (!this.props.ipynb?.sha || !this.props.ipynb?.url) {
      this.setState({ jupyteredit: false })
      return
    }
    try {
      const response = await fetch(this.props.ipynb.url)
      if (!response.ok)
        throw new Error(
          'Fetch failed with code: ' +
            response.status +
            ' ' +
            response.statusText
        )
      const jupyterDocument = (await response.json()) as JupyterDocument
      this.setState({ jupyterDocument, jupyteredit: true })
    } catch (error) {
      console.log('Problem loading Jupyter file', error)
    }
  }

  private async doScreenshot(): Promise<void> {
    if (!this.props.screenShotSaver) return
    if (!this.props.addPicture) return
    if (!this.jupyteredit.current) return
    try {
      // we need to calculate our own dpi, as the dimensions on the pdf
      // do not match the dimensions in the pdf

      // calculate desired width
      const dwidth =
        400 /* dpi */ *
        210 /* mm */ *
        0.0393701 /* inch/ mm */ *
        this.props.pos.width

      const scaleratio = dwidth / this.appletwidth
      const dpi = 96 * scaleratio
      const screenshot = (await this.jupyteredit.current.screenShot({
        dpi
      })) as BlackboardScreenShotOptions | undefined
      if (!screenshot) {
        throw new Error('No screenshot returned in doScreenshot')
      }
      const { sha } = await this.props.screenShotSaver(screenshot)
      if (!sha) {
        throw new Error('No sha in doScreeenshot')
      }
      // TODO issue picture command
      this.props.addPicture(
        this.props.pos.x,
        this.props.pos.y,
        this.props.pos.width,
        this.props.pos.height,
        sha
      )
      // remove app, this also ensures, that it happens after the new picture arrives
      if (!this.props.submitAppPosition) return
      this.props.submitAppPosition(
        this.props.pos.x,
        this.props.pos.y,
        this.props.pos.width,
        this.props.pos.height,
        true
      )
    } catch (error) {
      console.log('Screenshot error', error)
    }
  }

  private receiveStateUpdate(buffer: Uint8Array | ArrayBuffer): void {
    if (this.props.master) return
    // master gets no updates
    const stateUpdate = this.jState.receiveData(buffer)
    if (!stateUpdate) return
    // do not update jupyter edit, while student is allowed to alter the state
    if (!this.props.isnotepad && !this.state.appLocked) return
    const { path, mime, state } = stateUpdate
    this.jupyteredit.current?.sendInterceptorUpdate?.({
      path,
      mime,
      state
    })
  }

  private processInitialStateUpdates(): void {
    // Note also a master should get this
    const updates = this.pendingStateUpdates
    this.pendingStateUpdates = []
    if (updates.length === 0) return
    for (const buffer of updates) {
      this.jState.receiveData(buffer)
    }
    // ok, we got all updates
    // we know iterate over all fullstate models and send them out
    this.sendCompleteStateUpdate()
  }

  private sendCompleteStateUpdate(): void {
    this.jState.getAllStateData().forEach(({ path, mime, state }) => {
      this.jupyteredit.current?.sendInterceptorUpdate?.({
        path,
        mime,
        state
      })
    })
  }

  private kernelStateTrigger(status: string): void {
    // see if the initial kernel startup is over!
    if (status === 'idle') {
      if (!this.kernelReady) {
        if (this.pendingKernelReadyTrigger)
          clearTimeout(this.pendingKernelReadyTrigger)
        this.pendingKernelReadyTrigger = setTimeout(() => {
          delete this.pendingKernelReadyTrigger
          this.kernelReady = true
          this.processInitialStateUpdates()
        }, 500) // needs to be idle for more than 500 ms
      }
    } else {
      if (this.pendingKernelReadyTrigger) {
        clearTimeout(this.pendingKernelReadyTrigger)
        delete this.pendingKernelReadyTrigger
      }
    }
  }

  private canMove(): boolean {
    return Boolean(this.props.master) // or unlocked
  }

  private onPointerDown(
    buttonid: MoveButtonId,
    event: React.PointerEvent<HTMLButtonElement>
  ): void {
    if (!this.canMove()) return
    if (this.buttonRef[buttonid].current) {
      this.buttonRef[buttonid].current.setPointerCapture(event.pointerId)
    }
    const stateChange: Partial<Record<MoveButtonId, boolean>> = {}
    stateChange[buttonid] = true
    this.setState((state) => ({
      movemodeactiv: { ...state.movemodeactiv, ...stateChange }
    }))
    this.movemodeactiv[buttonid] = true
    this.moveid[buttonid] = event.pointerId
    this.lastmovetime[buttonid] = Date.now() - 50
    this.moveposstart[buttonid] = { x: event.clientX, y: event.clientY }
    this.moveposcurrent[buttonid] = { x: event.clientX, y: event.clientY }
  }

  private onPointerMove(
    buttonid: MoveButtonId,
    event: React.PointerEvent<HTMLButtonElement>
  ): void {
    if (!this.canMove()) return
    // by pass for better smoothness
    const now = Date.now()
    if (
      this.movemodeactiv[buttonid] &&
      this.moveid[buttonid] === event.pointerId &&
      now - (this.lastmovetime[buttonid] ?? 0) > 25
    ) {
      this.moveposcurrent[buttonid] = { x: event.clientX, y: event.clientY }
      // const pos = { x: event.clientX, y: event.clientY }
      /* this.blackboard().addFormPictureMovePos({
        pos,
        corner: this.props.corner
      }) */
      this.lastmovetime[buttonid] = now
      this.updateMovePos()
    }
  }

  private onPointerUp(
    buttonid: MoveButtonId,
    event: React.PointerEvent<HTMLButtonElement>
  ): void {
    if (!this.canMove()) return
    // rewrite
    if (
      this.movemodeactiv[buttonid] &&
      this.moveid[buttonid] === event.pointerId
    ) {
      this.commitMovePos()
      const stateChange: Partial<Record<MoveButtonId, boolean>> = {}
      stateChange[buttonid] = false
      this.setState((state) => ({
        movemodeactiv: { ...state.movemodeactiv, ...stateChange }
      }))
      delete this.movemodeactiv[buttonid]
      delete this.moveid[buttonid]
      delete this.moveposstart[buttonid]
      delete this.moveposcurrent[buttonid]
      this.updateMovePos()
    }
  }

  private get aspect(): number {
    if (this.appletheight > 0) return this.appletwidth / this.appletheight
    return this.props.pos.height > 0
      ? this.props.pos.width / this.props.pos.height
      : 1
  }

  private commitMovePos(): void {
    if (this.props.master && this.props.submitAppPosition) {
      this.props.submitAppPosition(
        this.props.pos.x + (this.state?.movepos?.x ?? 0) / this.props.bbwidth,
        this.props.pos.y + (this.state?.movepos?.y ?? 0) / this.props.bbwidth,
        this.props.pos.width +
          (this.state?.resize?.width ?? 0) / this.props.bbwidth,
        this.props.pos.height +
          (this.state?.resize?.height ?? 0) / this.props.bbwidth,
        Boolean(this.props.deactivated)
      )
    }
  }

  private updateMovePos(): void {
    const stateChange: Pick<JupyterHubletState, 'movepos' | 'resize'> = {
      movepos: undefined,
      resize: undefined
    }
    if (
      this.movemodeactiv.move &&
      this.moveposcurrent.move &&
      this.moveposstart.move
    ) {
      stateChange.movepos = {
        x: this.moveposcurrent.move.x - this.moveposstart.move.x,
        y: this.moveposcurrent.move.y - this.moveposstart.move.y
      }
    }
    if (
      this.movemodeactiv.resize &&
      this.moveposcurrent.resize &&
      this.moveposstart.resize
    ) {
      // this one is trickier, first calculate the width and height
      const oldwidth = this.props.pos.width * this.props.bbwidth
      const oldheight = this.props.pos.height * this.props.bbwidth
      let newwidth =
        oldwidth + this.moveposcurrent.resize.x - this.moveposstart.resize.x
      let newheight =
        oldheight + this.moveposcurrent.resize.y - this.moveposstart.resize.y
      // filter out edge cases
      newwidth = Math.max(150, newwidth)
      newheight = Math.max(150, newheight)
      const destaspect = this.aspect
      if (this.props.appids?.appid !== notebookEditPseudoAppid) {
        if (newwidth > newheight) {
          newheight = newwidth / destaspect
        } else {
          newwidth = newheight * destaspect
        }
      }
      newheight -= oldheight
      newwidth -= oldwidth

      stateChange.resize = {
        width: newwidth,
        height: newheight
      }
    }

    this.setState(stateChange)
  }

  private setAspectScaleFactor(width: number, height: number): void {
    if (!(width > 0 && height > 0)) return
    if (width !== this.appletwidth || height !== this.appletheight) {
      this.appletwidth = width
      this.appletheight = height
    }
    this.setState({ appletwidth: width, appletheight: height })
    this.checkAdjustAppletSize()
  }

  private checkAdjustAppletSize(): void {
    if (
      this.props.master &&
      this.props.appids?.appid !== notebookEditPseudoAppid
    ) {
      const oldaspect = this.props.pos.width / this.props.pos.height
      const newaspect = this.aspect
      if (oldaspect !== newaspect) {
        // Keep the area constant
        const area = this.props.pos.width * this.props.pos.height
        this.props.submitAppPosition?.(
          this.props.pos.x,
          this.props.pos.y,
          Math.sqrt(newaspect * area),
          Math.sqrt(area / newaspect),
          Boolean(this.props.deactivated)
        )
        /* if (
          this.props.pos.height * newaspect < this.props.pos.width &&
          this.props.pos.height * newaspect > 0.1
        ) {
          // we have to choose the height as reference
          this.props.submitAppPosition(
            this.props.pos.x,
            this.props.pos.y,
            this.props.pos.height * newaspect,
            this.props.pos.height,
            this.props.deactivated
          )
        } else {
          // we have to choose the width as reference
          this.props.submitAppPosition(
            this.props.pos.x,
            this.props.pos.y,
            this.props.pos.width,
            this.props.pos.width / newaspect,
            this.props.deactivated
          )
        } */
      }
    }
  }

  public render(): React.ReactElement {
    const rootFontSize = parseFloat(
      getComputedStyle(document.documentElement).fontSize
    )
    const buttonVSize = 2.357 /* rem */ * rootFontSize + 8 /* border */
    const buttonHSize = 1.35 * rootFontSize
    const applet = this.props.ipynb?.applets?.find?.(
      (el) => this.props.appids?.appid === el.appid
    )
    const heading = applet?.appname || this.props.ipynb?.name
    const master = this.props.master
    const stopProp = (event: React.PointerEvent<HTMLDivElement>): void =>
      event.stopPropagation()
    const width =
      this.props.pos.width * this.props.bbwidth +
      2 * buttonHSize +
      (this.state.resize?.width ?? 0)

    const wscale = Math.min(
      5,
      Math.max(
        0.2,
        (this.props.pos.width * this.props.bbwidth +
          (this.state.resize?.width ?? 0)) /
          (this.state?.appletwidth ??
            this.props.pos.width * this.props.bbwidth +
              (this.state.resize?.width ?? 0))
      )
    )
    const hscale = Math.min(
      5,
      Math.max(
        0.2,
        (this.props.pos.height * this.props.bbwidth +
          (this.state.resize?.height ?? 0)) /
          (this.state?.appletheight ??
            this.props.pos.height * this.props.bbwidth +
              (this.state.resize?.height ?? 0))
      )
    )
    let className = 'appletMain'
    if (this.state.movepos || this.state.resize) className += ' appletMainMove'
    if (this.props.laserPointerOn) className += ' appletMainLaserPointer'

    return (
      <Fragment>
        <div
          className={className}
          key='appletMain'
          style={{
            position: 'absolute',
            left:
              (this.props.deactivated
                ? -width - 100
                : this.props.pos.x * this.props.bbwidth -
                  buttonHSize +
                  (this.state.movepos?.x ?? 0)) + 'px',
            top:
              this.props.pos.y * this.props.bbwidth -
              buttonVSize +
              (this.state.movepos?.y ?? 0) +
              'px',
            width: width + 'px',
            height:
              this.props.pos.height * this.props.bbwidth +
              2 * buttonVSize +
              (this.state.resize?.height ?? 0) +
              'px',
            zIndex: this.props.zIndex
          }}
          onPointerDown={stopProp}
          onPointerMove={stopProp}
          onPointerUp={stopProp}
        >
          <div
            style={{
              position: 'absolute',
              left: '0px',
              bottom: '0px'
            }}
          >
            {master && (
              <AppletButton
                icon={<FontAwesomeIcon icon={faChevronLeft} />}
                key='collapsebutton'
                tooltip='Collapse applet'
                onClick={() =>
                  this.props.submitAppPosition?.(
                    this.props.pos.x,
                    this.props.pos.y,
                    this.props.pos.width,
                    this.props.pos.height,
                    true
                  )
                }
              />
            )}
            {!master && this.props.makeAppletMaster && (
              <AppletButton
                icon={fiSteer}
                key='controlbutton'
                onClick={() => {
                  this.props.makeAppletMaster?.()
                }}
                tooltip='Steer applet state'
              />
            )}
            {master && this.props.pos.width + this.props.pos.x > 1.0 && (
              <AppletButton
                icon={<FontAwesomeIcon icon={faArrowsLeftRight} />}
                key='shrinkbutton'
                onClick={() => {
                  const aspect = this.props.pos.width / this.props.pos.height
                  const newwidth = Math.max(0.9 - this.props.pos.x, 0.1)
                  this.props.submitAppPosition?.(
                    this.props.pos.x,
                    this.props.pos.y,
                    newwidth,
                    newwidth / aspect,
                    Boolean(this.props.deactivated)
                  )
                }}
                tooltip='Shrink width to visible'
              />
            )}
          </div>
          <div style={{ position: 'absolute', right: '0px', bottom: '0px' }}>
            {!this.props.isnotepad && (
              <AppletButton
                icon={
                  !this.state.appLocked ? (
                    <IconLockOpen size={18} stroke={1.5} aria-hidden='true' />
                  ) : (
                    <IconLock size={18} stroke={1.5} aria-hidden='true' />
                  )
                }
                key='lockbutton'
                tooltip='Unlock/Lock to instructors applet state'
                onClick={() => {
                  this.setState((state) => ({ appLocked: !state.appLocked }))
                }}
              />
            )}
            {this.state.jupyterState?.dirty &&
              this.props.appids?.appid === notebookEditPseudoAppid && (
                <AppletButton
                  icon={
                    <IconDownload size={18} stroke={1.5} aria-hidden='true' />
                  }
                  key='downloadbutton'
                  tooltip='Download jupyter notebook'
                  onClick={async () => {
                    if (this.jupyteredit.current) {
                      try {
                        const toSave =
                          await this.jupyteredit.current.saveJupyter()
                        const theblob = new Blob([JSON.stringify(toSave)], {
                          type: 'application/x-ipynb+json'
                        })
                        fileDownload(
                          theblob,
                          this.props.ipynb?.filename || 'unknown.ipynb'
                        )
                      } catch (error) {
                        console.error('Download jupyter notebook error', error)
                      }
                    }
                  }}
                />
              )}
            {master &&
              this.props.appids?.appid !== notebookEditPseudoAppid &&
              this.props.screenShotSaver && (
                <AppletButton
                  icon={<FontAwesomeIcon icon={faCamera} />}
                  key='appletbutton'
                  onClick={() => {
                    this.doScreenshot()
                  }}
                  tooltip='Create picture from applet'
                />
              )}
            <Popover
              opened={Boolean(this.state.jupyterInfoOpen)}
              onChange={(opened) => this.setState({ jupyterInfoOpen: opened })}
              withinPortal
              zIndex={500}
              shadow='md'
              withArrow
            >
              <Popover.Target>
                <span style={{ display: 'inline-flex' }}>
                  <AppletButton
                    icon={
                      <IconInfoCircle
                        size={18}
                        stroke={1.5}
                        aria-hidden='true'
                      />
                    }
                    key='infobutton'
                    onClick={() => {
                      this.setState((state) => ({
                        jupyterInfoOpen: !state.jupyterInfoOpen
                      }))
                    }}
                    tooltip='Info about applet and license'
                  />
                </span>
              </Popover.Target>
              <Popover.Dropdown
                className='tbChild'
                style={{ maxWidth: '420px' }}
              >
                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <CloseButton
                    size='sm'
                    onClick={() => this.setState({ jupyterInfoOpen: false })}
                  />
                </div>
                <h3 style={{ marginTop: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center' }}>
                    <img
                      src={powerByJupyterLogo}
                      style={{ width: '60px', marginLeft: '5px' }}
                      alt='powered by jupyter logo'
                    />
                    <div style={{ marginLeft: '10px', textAlign: 'left' }}>
                      FAILS&apos; apps and jupyter notebook support are powered
                      by Jupyter Jupyter Lite{' '}
                    </div>
                  </div>
                </h3>
                Build upon the shoulders of giants, see{' '}
                <button
                  onClick={() => {
                    if (this.jupyteredit.current) {
                      this.jupyterLicense()
                    }
                  }}
                  className='link-button'
                >
                  {' '}
                  OSS attribution and licensing{' '}
                </button>{' '}
                for jupyter related content.
                <br /> <br />
              </Popover.Dropdown>
            </Popover>

            <AppletButton
              icon={<FontAwesomeIcon icon={faMaximize} />}
              key='sizebutton'
              hide={!master}
              tooltip={
                !(this.state.movepos || this.state.resize) && 'Resize applet'
              }
              ref={this.buttonRef.resize}
              selected={!!this.state.movemodeactiv.resize}
              onPointerDown={(event) => this.onPointerDown('resize', event)}
              onPointerMove={(event) => this.onPointerMove('resize', event)}
              onPointerUp={(event) => this.onPointerUp('resize', event)}
            />
          </div>
          <div className='appletHeading'>
            <AppletButton
              icon={<FontAwesomeIcon icon={faArrowsAlt} />}
              key='movebutton'
              tooltip={
                !(this.state.movepos || this.state.resize) && 'Move applet'
              }
              hide={!master}
              ref={this.buttonRef.move}
              selected={!!this.state.movemodeactiv.move}
              onPointerDown={(event) => this.onPointerDown('move', event)}
              onPointerMove={(event) => this.onPointerMove('move', event)}
              onPointerUp={(event) => this.onPointerUp('move', event)}
            />
            <div className='appletHeadingText'>{heading || 'Loading...'}</div>
            <Tooltip
              label={'Kernel state: ' + this.state.kernelStatus}
              color='#009688'
              position='top'
              openDelay={1000}
              zIndex={1400}
              withArrow
            >
              <div
                ref={this.kernelStatusRef}
                className={
                  'appletKernelStatus appletKernelStatus' +
                  this.state.kernelStatus
                }
              />
            </Tooltip>
            <AppletButton
              icon={<IconX size={18} stroke={1.5} aria-hidden='true' />}
              key='closebutton'
              hide={!(master && this.props.closeApp)}
              onClick={() => {
                this.props.closeApp?.()
              }}
              tooltip='Close applet'
            />
          </div>
          <div
            className='appletIframe'
            style={{
              position: 'absolute',
              inset: buttonVSize + 'px ' + buttonHSize + 'px'
            }}
          >
            <div
              style={{
                transform: 'scale(' + wscale + ',' + hscale + ')',
                transformOrigin: 'top left',
                width: '100%',
                height: '100%'
              }}
              ref={this.jupytereditembedding}
            >
              <JupyterEdit
                editActivated={this.state.jupyteredit}
                jupyterurl={window.location.origin + '/jupyter/index.html'}
                pointerOff={
                  !(
                    (this.props.master && this.props.isnotepad) ||
                    (!this.state.appLocked && !this.props.isnotepad) ||
                    this.props.appids?.appid === notebookEditPseudoAppid
                  )
                }
                rerunAtStartup={true}
                installScreenShotPatches={
                  !!this.props
                    .makeAppletMaster /* only install, if it can become master */
                }
                GDPRProxy={{
                  proxySites: jupyterProxyDomains,
                  allowedSites: this.state.allowedSites || [],
                  proxyURL: globalThis.location.origin + '/jupyter/proxy/'
                }}
                ref={this.jupyteredit}
                document={this.state.jupyterDocument}
                filename={this.props.ipynb?.filename ?? 'unknown.ipynb'}
                appid={
                  this.props.appids?.appid !== notebookEditPseudoAppid
                    ? this.props.appids?.appid
                    : undefined
                }
                stateCallback={(stateChange) => {
                  this.setState((state) => ({
                    jupyterState: {
                      ...(state.jupyterState || {}),
                      ...stateChange
                    }
                  }))
                }}
                appletSizeChanged={(appid, width, height) => {
                  if (appid === this.props.appids?.appid) {
                    this.setAspectScaleFactor(width, height)
                  }
                }}
                kernelStatusCallback={(status) => {
                  console.log('kernelStatus', status)
                  this.kernelStateTrigger(status)
                  this.setState({ kernelStatus: status })
                }}
                receiveInterceptorUpdate={({
                  path,
                  mime,
                  state
                }: JupyterInterceptorUpdate) => {
                  // console.log('receiveInterceptorUpdate', path, mime, state)
                  if (!this.props.master) return // only a master processes state updates
                  // TODO check for mime
                  const diff = this.jState.updateState(path, mime, state)
                  this.props?.submitStateUpdate?.(diff)
                }}
              />
            </div>
            {/* Id: {this.props.appids.id} <br />
            Sha: {this.props.appids.sha} <br />
            AppId: {this.props.appids.appid} <br />
            Url: {this.props.ipynb?.url || 'No url'} <br /> */}
          </div>
        </div>
        <div
          className={
            this.props.deactivated
              ? 'appletCollapsed'
              : 'appletCollapsed appletCollapsedHidden'
          }
          key='appletCollapsed'
          onPointerDown={stopProp}
          onPointerMove={stopProp}
          onPointerUp={stopProp}
          onClick={() =>
            this.props.submitAppPosition?.(
              this.props.pos.x,
              this.props.pos.y,
              this.props.pos.width,
              this.props.pos.height,
              false
            )
          }
          style={{
            position: 'absolute',
            top:
              (this.props.pos.y + this.props.pos.height * 0.5) *
                this.props.bbwidth -
              0.5 * buttonVSize +
              (this.state.movepos?.y ?? 0) +
              'px',
            zIndex: this.props.zIndex
          }}
        >
          <div className='appletCollapsedContent'>
            <FontAwesomeIcon icon={faChevronRight} />
          </div>
        </div>

        <div
          className={
            this.props.pos.y + this.props.pos.height <
            (this.props.scrollpos ?? 0)
              ? 'appletAbove'
              : 'appletAbove appletAboveHidden'
          }
          key='appletAbove'
          onPointerDown={stopProp}
          onPointerMove={stopProp}
          onPointerUp={stopProp}
          onClick={() =>
            this.props.submitAppPosition?.(
              this.props.pos.x,
              this.props.scrollpos + 0.1,
              this.props.pos.width,
              this.props.pos.height,
              false
            )
          }
          style={{
            position: 'absolute',
            left:
              (this.props.pos.x + this.props.pos.width * 0.5) *
                this.props.bbwidth -
              0.5 * buttonHSize +
              'px',
            top: this.props.scrollpos * this.props.bbwidth + 5 + 'px',
            zIndex: this.props.zIndex
          }}
        >
          <div className='appletAboveContent'>
            <FontAwesomeIcon icon={faChevronDown} />
          </div>
        </div>

        <div
          className={
            this.props.pos.y >
            (this.props.scrollpos ?? 0) + this.props.scrollheight
              ? 'appletBelow'
              : 'appletBelow appletBelowHidden'
          }
          key='appletBelow'
          onPointerDown={stopProp}
          onPointerMove={stopProp}
          onPointerUp={stopProp}
          onClick={() =>
            this.props.submitAppPosition?.(
              this.props.pos.x,
              this.props.scrollpos + 0.1,
              this.props.pos.width,
              this.props.pos.height,
              false
            )
          }
          style={{
            position: 'absolute',
            left:
              (this.props.pos.x + this.props.pos.width * 0.5) *
                this.props.bbwidth -
              0.5 * buttonHSize +
              'px',
            top:
              (this.props.scrollpos + this.props.scrollheight) *
                this.props.bbwidth -
              buttonVSize +
              5 +
              'px',
            zIndex: this.props.zIndex
          }}
        >
          <div className='appletBelowContent'>
            <FontAwesomeIcon icon={faChevronUp} />
          </div>
        </div>
      </Fragment>
    )
  }
}
