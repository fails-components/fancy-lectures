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
import React, { Component } from 'react'
import Color, { type ColorLike } from 'color'
import type {
  Dispatcher,
  DrawContainerId,
  FormType,
  Sink,
  ToolType
} from '@fails-components/data'
import {
  Blackboard,
  type BlackboardAddFormPict,
  type BlackboardBgPdfInfo,
  type BlackboardCursor,
  type BlackboardIpynbIncoming,
  type BlackboardNotepadScreen,
  type BlackboardPictureInfo,
  type BlackboardScreenShotOptions,
  type BlackboardScreenShotResult,
  type BlackboardStorage,
  type BlackboardToolboxRef
} from './blackboard.tsx'
import { notebookEditPseudoAppid } from './jupyterhublet.tsx'
import type {
  ToolHandlingBBConfig,
  ToolHandlingBBConfigKey,
  ToolHandlingFormToolOptions,
  ToolHandlingUpdateToolPropsOptions
} from '../toolbox/toolhandling.tsx'
import type { ToolBoxBlackboard } from '../toolbox/toolbox.tsx'
import type {
  UtilBoxBlackboard,
  UtilBoxCorner,
  UtilBoxPosition
} from '../toolbox/utilbox.tsx'
import type {
  CopyDeleteBoxBlackboard,
  CopyDeleteBoxPosition
} from '../toolbox/copydeletebox.tsx'

function ToRGBANumber(color: ColorLike): number {
  if (typeof color === 'number') return color // no need to convert
  const cobj = Color(color)
  return ((cobj.rgbNumber() >>> 0) | ((0xff * cobj.alpha()) << 24)) >>> 0
}

export type AddFormPictMode = 0 | 2 | 3 | 4

export interface BlackboardNotepadPoint {
  x: number
  y: number
}

export interface BlackboardNotepadMovePosOptions {
  pos: UtilBoxPosition
  reactivate?: boolean
  corner: UtilBoxCorner
}

export interface BlackboardNotepadToolboxRef extends BlackboardToolboxRef {
  setBBConfig: <ConfigKey extends ToolHandlingBBConfigKey>(
    prop: ConfigKey,
    val: ToolHandlingBBConfig[ConfigKey]
  ) => void
  deactivate: () => void
  reactivate: () => void
}

export interface BlackboardNotepadNoteToolsRef {
  setCanUndo: (canundo: boolean) => void
  setCanTooltip: (cantooltip: boolean) => void
}

export interface BlackboardNotepadUtilBoxRef {
  reactivate: (position: UtilBoxPosition) => void
  setPosition: (position: UtilBoxPosition) => void
  deactivate: () => void
}

export interface BlackboardNotepadCopyDeleteBoxRef {
  reactivate: (position: CopyDeleteBoxPosition) => void
  deactivate: () => void
}

export interface BlackboardNotepadHostScreen extends BlackboardNotepadScreen {
  toolbox?: React.RefObject<BlackboardNotepadToolboxRef | null>
  getNoteTools?: () => BlackboardNotepadNoteToolsRef | null | undefined
  confirmbox?: React.RefObject<BlackboardNotepadUtilBoxRef | null>
  originbox?: React.RefObject<BlackboardNotepadUtilBoxRef | null>
  copydeletebox?: React.RefObject<BlackboardNotepadCopyDeleteBoxRef | null>
  arrangeButtonPressed: () => void
  pictButtonPressed: () => void
  ipynbButtonPressed: () => void
}

interface PalmPositionRange {
  dmin: number
  dmax: number
  dmin2?: number
  dmax2?: number
  id: number
}

interface UndoEntry {
  objid: number
  storagenum: DrawContainerId
}

type PalmRejectEventData = Pick<
  PointerEvent,
  'timeStamp' | 'width' | 'height' | 'pointerId' | 'clientX' | 'clientY'
>

type DrawPointerEventData = Pick<
  PointerEvent,
  'clientX' | 'clientY' | 'pointerId' | 'pressure'
>

interface PointerRejectEntry {
  time: number
  objid: number
  event: PalmRejectEventData
  storagenum: DrawContainerId
  check?: number
}

export interface BlackboardNotepadProps {
  bbwidth: number
  bbheight: number
  backcolor: string
  backclass?: string
  storage?: BlackboardStorage
  outgoingsink?: Dispatcher<Sink>
  bbchannel?: MessagePort
  notepadscreen?: BlackboardNotepadHostScreen
  experimental?: boolean
  notesmode?: boolean
  pageoffset?: number
  pageoffsetabsolute?: boolean
  devicePixelRatio?: number
  informDraw?: () => void
  reportScroll?: ((delta: number) => void) | false
  reportDrawPosCB?: (x: number, y: number) => void
  drawActivityMonitor?: () => void
  makeAppletMaster?: () => void
  screenShotSaver?: (
    options: BlackboardScreenShotOptions
  ) => Promise<BlackboardScreenShotResult>
}

export interface BlackboardNotepadState {
  addformpictmode: AddFormPictMode
  addformpictposx?: number
  addformpictposy?: number
  addformpictwidth?: number
  addformpictheight?: number
  addformpictuuid?: string
  addformpicturl?: string
  addformpicturlthumb?: string
  addformpictformtype?: FormType
  addformpictbColor?: string
  addformpictfColor?: string
  addformpictlw?: number
}

export class BlackboardNotepad
  extends Component<BlackboardNotepadProps, BlackboardNotepadState>
  implements ToolBoxBlackboard, UtilBoxBlackboard, CopyDeleteBoxBlackboard
{
  private curkeyscroll: number
  private realblackboard: React.RefObject<Blackboard | null>
  private pointerobjids: Record<number, number>
  private pointerobjnum: Record<string | number, number>
  private pointerstoragenum: Record<number, DrawContainerId>
  private pointerdraw: Record<number, number>
  private pointerrejectcheck: PointerRejectEntry[]
  private objnum: number
  private undostack: UndoEntry[]
  private lastpos: Record<number, BlackboardNotepadPoint>
  private clientId: string
  private fogtime: Record<number, number>
  private readonly svgscale: number
  private lastkeyscrolltime: number
  private rightmousescroll: boolean
  private rightmousescrollx: number
  private rightmousescrolly: number
  private rightmousescrollpos: number
  private toolcolor: string
  private toolsize: number
  private tooltype: ToolType
  private addformpictmode: AddFormPictMode
  private pointerRejectInterval: ReturnType<typeof setInterval> | undefined
  private mainDiv: React.RefObject<HTMLDivElement | null>
  private readonly palmPos: PalmPositionRange[]
  private touchOn: boolean = true
  private touchPenPrevent: boolean = true
  private touchContactArea: boolean = true
  private touchWrist: boolean = true
  private touchWristPos: number = 0
  private lastpalmw?: number
  private lastpalmh?: number
  private lastTouchTime?: number
  private lastTouchPointerId?: number
  private lastTouchPos?: BlackboardNotepadPoint
  private lastPenEvent?: number
  private laserpointer: boolean = false
  private magictool: boolean = false
  private magictooleraser: boolean = false
  private magicpointerid?: number
  private lastpictmovetime: number = 0
  private beforepictcursor?: BlackboardCursor

  public constructor(
    props: BlackboardNotepadProps // (stage, width, height,backcolor, notepadscreen)
  ) {
    super(props)
    // interactive class
    this.state = { addformpictmode: 0 }

    this.curkeyscroll = 0

    this.realblackboard = React.createRef()

    this.pointerobjids = {} // count obj
    this.pointerobjnum = {}
    this.pointerstoragenum = {}
    this.pointerdraw = {}
    this.pointerrejectcheck = []
    this.objnum = 1

    this.undostack = []

    this.lastpos = {}
    this.clientId = Math.random().toString(36).substring(2, 11) // randomly create clientId

    this.fogtime = {}

    this.svgscale = 2000 // should be kept constant

    this.lastkeyscrolltime = Date.now()

    this.rightmousescroll = false
    this.rightmousescrollx = 0
    this.rightmousescrolly = 0
    this.rightmousescrollpos = 0

    // properties of the current tool
    this.toolcolor = '#000000'
    this.toolsize = 10
    this.tooltype = 0

    this.addformpictmode = 0 // stage of adding picture / form

    this.pointerdown = this.pointerdown.bind(this)
    this.pointermove = this.pointermove.bind(this)
    this.pointerup = this.pointerup.bind(this)
    this.wheel = this.wheel.bind(this)
    this.curFormPictAspect = this.curFormPictAspect.bind(this)
    this.calcAddFormPictSizeAndPos = this.calcAddFormPictSizeAndPos.bind(this)
    this.processEvent = this.processEvent.bind(this)
    this.processPointerReject = this.processPointerReject.bind(this)
    this.recycleObjId = this.recycleObjId.bind(this)
    this.scrollposListener = this.scrollposListener.bind(this)
    this.closeApp = this.closeApp.bind(this)
    this.submitAppPosition = this.submitAppPosition.bind(this)
    this.submitStateUpdate = this.submitStateUpdate.bind(this)
    this.addNewPicture = this.addNewPicture.bind(this)
    this.pointerRejectInterval = setInterval(this.processPointerReject, 100)

    this.mainDiv = React.createRef()

    this.palmPos = [
      { dmin: -90, dmax: 0, id: 0 }, // bottom right
      { dmin: -45, dmax: 45, id: 1 }, // middle right
      { dmin: 0, dmax: 90, id: 2 }, // top right
      { dmin: 90, dmax: 180, id: 3 }, // top left
      { dmin: 135, dmax: 180, dmin2: -180, dmax2: -135, id: 4 }, // middle left
      { dmin: -180, dmax: -90, id: 5 } // bottom left
    ]

    this.loadTouchConfig()
  }

  private preventDefault(e: Event): void {
    // work around for apple ios
    e.preventDefault()
  }

  private setTouchConfigField<ConfigKey extends ToolHandlingBBConfigKey>(
    prop: ConfigKey,
    val: NonNullable<ToolHandlingBBConfig[ConfigKey]>
  ): void {
    switch (prop) {
      case 'touchOn':
        this.touchOn = val as boolean
        break
      case 'touchPenPrevent':
        this.touchPenPrevent = val as boolean
        break
      case 'touchContactArea':
        this.touchContactArea = val as boolean
        break
      case 'touchWrist':
        this.touchWrist = val as boolean
        break
      case 'touchWristPos':
        this.touchWristPos = val as number
        break
    }
  }

  private loadConfigFromStorage<ConfigKey extends ToolHandlingBBConfigKey>(
    prop: ConfigKey,
    parser: (raw: string) => NonNullable<ToolHandlingBBConfig[ConfigKey]>,
    def: NonNullable<ToolHandlingBBConfig[ConfigKey]>
  ): void {
    let raw: string | null = null
    if (window.localStorage) {
      raw = window.localStorage.getItem(prop)
    }
    const parsed = raw === null ? def : parser(raw)
    this.setTouchConfigField(prop, parsed)
    const tb = this.toolbox()
    if (tb) tb.setBBConfig(prop, parsed)
  }

  private loadTouchConfig(): void {
    const parseBool = (raw: string): boolean => raw === 'true'
    const parseNum = (raw: string): number => {
      const n = Number(raw)
      return Number.isNaN(n) ? 0 : n
    }
    this.loadConfigFromStorage('touchOn', parseBool, true)
    this.loadConfigFromStorage('touchPenPrevent', parseBool, true)
    this.loadConfigFromStorage('touchContactArea', parseBool, true)
    this.loadConfigFromStorage('touchWrist', parseBool, true)
    this.loadConfigFromStorage(
      'touchWristPos',
      parseNum,
      0 /* for bottom right */
    )
  }

  public pushTouchConfigToToolbox(): void {
    const tb = this.toolbox()
    if (tb) {
      tb.setBBConfig('touchOn', this.touchOn)
      tb.setBBConfig('touchPenPrevent', this.touchPenPrevent)
      tb.setBBConfig('touchContactArea', this.touchContactArea)
      tb.setBBConfig('touchWrist', this.touchWrist)
      tb.setBBConfig('touchWristPos', this.touchWristPos)
    }
  }

  public saveConfig<ConfigKey extends ToolHandlingBBConfigKey>(
    prop: ConfigKey,
    val: ToolHandlingBBConfig[ConfigKey]
  ): void {
    if (val === undefined) return
    if (window.localStorage) {
      window.localStorage.setItem(prop, String(val))
    }
    this.setTouchConfigField(
      prop,
      val as NonNullable<ToolHandlingBBConfig[ConfigKey]>
    )
    const tb = this.toolbox()
    if (tb) tb.setBBConfig(prop, val)
  }

  public setblocked(isblocked: boolean): void {
    if (this.props.outgoingsink) {
      this.props.outgoingsink.blocked = isblocked
      console.log('dispatcher blocked', this.props.outgoingsink.blocked)
    }
  }

  private toolbox(): BlackboardNotepadToolboxRef | undefined {
    if (this.props.notepadscreen && this.props.notepadscreen.toolbox)
      return this.props.notepadscreen.toolbox.current ?? undefined
    return undefined
  }

  private notetools(): BlackboardNotepadNoteToolsRef | undefined {
    if (this.props.notepadscreen?.getNoteTools)
      return this.props.notepadscreen.getNoteTools() ?? undefined
    return undefined
  }

  private confirmbox(): BlackboardNotepadUtilBoxRef | undefined {
    if (this.props.notepadscreen && this.props.notepadscreen.confirmbox)
      return this.props.notepadscreen.confirmbox.current ?? undefined
    return undefined
  }

  private originbox(): BlackboardNotepadUtilBoxRef | undefined {
    if (this.props.notepadscreen && this.props.notepadscreen.originbox)
      return this.props.notepadscreen.originbox.current ?? undefined
    return undefined
  }

  private copydeletebox(): BlackboardNotepadCopyDeleteBoxRef | undefined {
    if (this.props.notepadscreen && this.props.notepadscreen.copydeletebox)
      return this.props.notepadscreen.copydeletebox.current ?? undefined
    return undefined
  }

  private curFormPictAspect(): number | undefined {
    if (this.realblackboard && this.realblackboard.current)
      return this.realblackboard.current.curFormPictAspect()
    return 1
  }

  public scrollheight(): number | undefined {
    if (this.realblackboard && this.realblackboard.current)
      return this.realblackboard.current.scrollheight()
    return undefined
  }

  public setScrollOffset(scrolloffset: number): void {
    if (this.realblackboard && this.realblackboard.current)
      this.realblackboard.current.setScrollOffset(scrolloffset)
  }

  private calcObjId(pointerId: string | number): number {
    console.log('calcObjId', pointerId)
    const res = parseInt(
      '0x' +
        sha1(
          this.clientId + this.pointerobjnum[pointerId].toString(36) + pointerId
        ).substring(0, 8)
    )
    console.log('inspect objid', res)
    return res
  }

  private recycleObjId(oldid: number): number {
    const res = parseInt(
      '0x' +
        sha1(
          this.clientId + oldid + Math.random().toString(36).substring(2, 11) // we need something random
        ).substring(0, 8)
    )
    console.log('inspect recycle objid', res)
    return res
  }

  private addUndo(objid: number, storagenum: DrawContainerId): void {
    if (objid && Number.isInteger(storagenum)) {
      const nt = this.notetools()
      if (nt) {
        nt.setCanUndo(true)
      }
      this.undostack.push({ objid, storagenum })
    }
    if (this.undostack.length > 20) this.undostack.shift()
  }

  public undo(): void {
    if (this.undostack.length > 0) {
      const element = this.undostack.pop()
      if (element && this.props.outgoingsink) {
        this.props.outgoingsink.deleteObject(
          undefined,
          element.objid,
          undefined,
          element.storagenum
        )
      }
      const nt = this.notetools()
      if (this.undostack.length === 0 && nt) {
        nt.setCanUndo(false)
      }
    }
  }

  private checkPalmReject(event: PalmRejectEventData): boolean {
    const now = event.timeStamp
    // detect if device really reports values that made sense, for example wacom tells nonsense
    if (this.lastpalmw !== event.width || this.lastpalmh !== event.height) {
      this.lastpalmw = event.width
      this.lastpalmh = event.height

      if (event.width * event.height > 45 * 45 && this.touchContactArea) {
        console.log('palm detected contact area', event.width, event.height)
        return true
      } else {
        // console.log('nopalm detected', event.width, event.height)
      }
    }
    if (
      this.touchWrist &&
      this.lastTouchTime !== undefined &&
      this.lastTouchPos !== undefined &&
      ((now - this.lastTouchTime < 500 && now > this.lastTouchTime) ||
        (now < this.lastTouchTime && this.lastTouchTime - now < 500)) && // check if this works
      event.pointerId !== this.lastTouchPointerId
    ) {
      // preparation for better palm detection, off for now
      const x = event.clientX - this.lastTouchPos.x
      const y = -(event.clientY - this.lastTouchPos.y)
      const degrees = (Math.atan2(y, x) * 180) / Math.PI
      const distance = Math.sqrt(x * x + y * y)
      const palmPos = this.palmPos[this.touchWristPos]

      if (
        palmPos &&
        distance * window.devicePixelRatio > 200 &&
        ((degrees > palmPos.dmin && degrees < palmPos.dmax) ||
          (palmPos.dmin2 !== undefined &&
            palmPos.dmax2 !== undefined &&
            degrees > palmPos.dmin2 &&
            degrees < palmPos.dmax2))
      ) {
        console.log(
          'degree palm rejection',
          distance,
          degrees,
          window.devicePixelRatio
        )
        return true
      }
    }
    if (
      this.touchPenPrevent &&
      this.lastPenEvent !== undefined &&
      ((now > this.lastPenEvent && now - this.lastPenEvent < 5 * 1000) ||
        (now < this.lastPenEvent &&
          this.lastPenEvent - now < 2000)) /* || !event.isPrimary */
    ) {
      return true // no touchy touchy
    }
    return false
  }

  private processPointerReject(): void {
    this.pointerrejectcheck = this.pointerrejectcheck.filter((el) => {
      if (
        this.lastTouchTime !== undefined &&
        el.time - 2000 > this.lastTouchTime
      )
        return false
      if (el.check && el.check > 20) return false
      if (!el.check) el.check = 1
      else el.check++
      if (this.checkPalmReject(el.event)) {
        console.log('palm object dismissed retro active')
        this.props.outgoingsink?.deleteObject(
          undefined,
          el.objid,
          undefined,
          el.storagenum
        )
        delete this.pointerdraw[el.event.pointerId]
        delete this.pointerobjids[el.event.pointerId]
        delete this.pointerobjnum[el.event.pointerId]
        delete this.pointerstoragenum[el.event.pointerId]
        return false
      } else return true
    }, this)
  }

  private pointerdown(event: React.PointerEvent<HTMLDivElement>): void {
    console.log(
      'pointerdown pointerId:',
      event.pointerId,
      'pointerType',
      event.pointerType,
      'isPrimary',
      event.isPrimary,
      'width',
      event.width,
      'height',
      event.height,
      'button',
      event.button,
      'cX',
      event.clientX,
      'cY',
      event.clientY
    )
    if (event.button === 2 && event.pointerType === 'mouse') {
      this.rightdown(event)
      return
    }
    const now = event.timeStamp
    if (event.pointerType === 'pen') this.lastPenEvent = now

    if (event.pointerType === 'touch') {
      if (this.checkPalmReject(event)) {
        console.log('palm object rejected')
        return
      }
      if (!this.touchOn) return // touch is turned off!
    }

    if (this.laserpointer && this.addformpictmode === 0) return

    const pos = { x: event.clientX, y: event.clientY }

    this.rightmousescroll = false

    if (
      (this.magictool || event.button === 5) /* eraser */ &&
      this.addformpictmode === 0
    ) {
      console.log(
        'magic pointerdown pointerId:',
        event.pointerId,
        'pointerType',
        event.pointerType,
        'isPrimary',
        event.isPrimary,
        'width',
        event.width,
        'height',
        event.height,
        'button',
        event.button,
        'cX',
        event.clientX,
        'cY',
        event.clientY
      )
      if (!this.magictool) {
        this.magictooleraser = true
        if (this.realblackboard && this.realblackboard.current)
          this.realblackboard.current.setcursor({
            mode: 'magic'
          })
      } else {
        this.magictooleraser = false
      }
      event.preventDefault()
      window.getSelection()?.removeAllRanges()
      if (this.props.informDraw) this.props.informDraw()
      this.magicpointerid = event.pointerId
      this.copydeletebox()?.deactivate()
      const nt = this.notetools()
      if (nt) {
        nt.setCanTooltip(false)
      }
      const tb = this.toolbox()
      if (tb) {
        tb.deactivate()
      }
      if (
        this.realblackboard &&
        this.realblackboard.current &&
        this.props.outgoingsink
      ) {
        this.realblackboard.current.startMagicPath(
          pos.x / this.props.bbwidth,
          pos.y / this.props.bbwidth + this.calcCurpos(),
          {
            // datatarget
            sink: this.props.outgoingsink as unknown as Sink,
            newobjid: (oldid) => this.recycleObjId(oldid),
            deselect: () => {
              if (this.realblackboard && this.realblackboard.current)
                this.realblackboard.current.turnOffMagic()

              this.copydeletebox()?.deactivate()
            }
          }
        )
      }
      return
    }

    if (event.pointerId in this.pointerdraw === true) {
      // finish stale paths
      const objid = this.pointerobjids[event.pointerId]
      this.props.outgoingsink?.finishPath(undefined, objid, undefined)
      if (this.realblackboard && this.realblackboard.current)
        this.realblackboard.current.preFinishPath(undefined, objid, undefined)

      delete this.pointerdraw[event.pointerId]
      delete this.pointerobjids[event.pointerId]
      delete this.pointerobjnum[event.pointerId]
      delete this.pointerstoragenum[event.pointerId]
    }

    if (event.pointerId in this.pointerdraw === false) {
      this.pointerdraw[event.pointerId] = 1
      if (this.props.informDraw) this.props.informDraw()

      if (this.addformpictmode !== 0) {
        switch (this.addformpictmode) {
          case 4:
            this.setState({
              addformpictposx: pos.x / this.props.bbwidth,
              addformpictposy: pos.y / this.props.bbwidth + this.calcCurpos(),
              addformpictheight: 200 / this.props.bbwidth,
              addformpictwidth: 200 / this.props.bbwidth,
              addformpictmode: 2 /* for drawing */
            })
            this.lastpictmovetime = now
            this.addformpictmode = 2
            this.addFormPictureMovePos({
              pos: { x: pos.x + 200, y: pos.y + 200 },
              reactivate: true,
              corner: 'rightBottom'
            })
            this.addFormPictureMovePos({
              pos: { x: pos.x, y: pos.y },
              reactivate: true,
              corner: 'leftTop'
            })

            break
          default:
            // do nothing
            break
        }
      } else {
        if (
          event.isPrimary &&
          this.realblackboard &&
          this.realblackboard.current &&
          this.addformpictmode === 0 &&
          (this.toolsize || this.toolcolor)
        ) {
          this.realblackboard.current.setcursor({
            mode: 'drawing',
            size: this.toolsize,
            color: this.toolcolor
          })
        }
        const nt = this.notetools()
        if (nt) {
          nt.setCanTooltip(false)
        }
        // ok we have to generate an objid
        this.objnum++
        this.pointerobjnum[event.pointerId] = this.objnum
        this.lastpos[event.pointerId] = pos
        const objid = this.calcObjId(event.pointerId)
        this.pointerobjids[event.pointerId] = objid
        this.pointerstoragenum[event.pointerId] = Math.floor(
          pos.y / this.props.bbwidth + this.calcCurpos()
        )
        this.props.outgoingsink?.startPath(
          undefined,
          objid,
          undefined,
          pos.x / this.props.bbwidth,
          pos.y / this.props.bbwidth + this.calcCurpos(),
          this.tooltype,
          Color(this.toolcolor).rgbNumber(),
          this.toolsize / this.svgscale,
          event.pressure
        )
        if (this.realblackboard && this.realblackboard.current)
          this.realblackboard.current.preStartPath(
            undefined,
            objid,
            undefined,
            pos.x / this.props.bbwidth,
            pos.y / this.props.bbwidth + this.calcCurpos(),
            this.tooltype,
            Color(this.toolcolor).rgbNumber(),
            this.toolsize / this.svgscale,
            event.pressure
          )
        if (event.pointerType === 'touch') {
          this.pointerrejectcheck.push({
            time: event.timeStamp,
            objid: this.pointerobjids[event.pointerId],
            event: {
              timeStamp: event.timeStamp,
              width: event.width,
              height: event.height,
              pointerId: event.pointerId,
              clientX: event.clientX,
              clientY: event.clientY
            },
            storagenum: this.pointerstoragenum[event.pointerId]
          })
        }
      }
    }
  }

  private rightdown(event: React.PointerEvent<HTMLDivElement>): void {
    if (this.props.notesmode) return

    this.rightmousescrollx = event.screenX
    this.rightmousescrolly = event.screenY
    this.rightmousescroll = true
    this.rightmousescrollpos = this.calcCurpos()
  }

  private calcAddFormPictSizeAndPos(
    state: Readonly<BlackboardNotepadState>,
    pos: UtilBoxPosition,
    corner: UtilBoxCorner
  ): Partial<BlackboardNotepadState> {
    const aspectratio = this.curFormPictAspect()
    switch (corner) {
      case 'rightBottom': {
        let nx = pos.x / this.props.bbwidth - (state.addformpictposx ?? 0)
        let ny =
          pos.y / this.props.bbwidth +
          this.calcCurpos() -
          (state.addformpictposy ?? 0)
        if (nx === 0) nx = 0.001
        if (ny === 0) ny = 0.001
        if (aspectratio) {
          const anx = Math.abs(nx)
          const any = Math.abs(ny)
          if (anx > any) {
            if (nx > 0) nx = any * aspectratio
            else nx = -any * aspectratio
          } else {
            if (ny > 0) ny = anx / aspectratio
            else ny = -anx / aspectratio
          }
          if (nx > 1.0) {
            const rescale = nx > 1.2 ? 0.8 / nx : 1.0 / nx
            nx *= rescale
            ny *= rescale
          }
        }
        return { addformpictwidth: nx, addformpictheight: ny }
      }
      case 'leftTop': {
        const npx = pos.x / this.props.bbwidth
        const npy = pos.y / this.props.bbwidth + this.calcCurpos()
        // old sizes

        return {
          addformpictposx: npx,
          addformpictposy: npy
        }
      }
      default:
        throw new Error('unknown corner')
    }
  }

  public addFormPictureMovePos({
    pos,
    reactivate,
    corner
  }: BlackboardNotepadMovePosOptions): void {
    this.setState((state) => {
      const retstate = this.calcAddFormPictSizeAndPos(state, pos, corner)
      const task = reactivate ? 'reactivate' : 'setPosition'
      const addformpictposx =
        retstate.addformpictposx ?? state.addformpictposx ?? 0
      const addformpictposy =
        retstate.addformpictposy ?? state.addformpictposy ?? 0
      const addformpictheight =
        retstate.addformpictheight ?? state.addformpictheight ?? 0
      const addformpictwidth =
        retstate.addformpictwidth ?? state.addformpictwidth ?? 0
      let box = this.confirmbox()
      if (box)
        box[task]({
          x: addformpictposx + addformpictwidth,
          y: addformpictposy + addformpictheight - this.calcCurpos()
        })

      box = this.originbox()
      if (box)
        box[task]({
          x: addformpictposx,
          y: addformpictposy - this.calcCurpos()
        })

      return retstate as Pick<
        BlackboardNotepadState,
        | 'addformpictposx'
        | 'addformpictposy'
        | 'addformpictwidth'
        | 'addformpictheight'
      >
    })
  }

  private reportFoG(
    x: number | null,
    y: number | null,
    clientid: string
  ): void {
    this.props.bbchannel?.postMessage({
      command: 'FoG',
      data: { x, y, clientid }
    })
  }

  private fogHandle(
    x: number,
    y: number,
    pointerid: number,
    now: number
  ): void {
    const newtime = now

    if (!this.fogtime[pointerid]) {
      this.fogtime[pointerid] = newtime
      return
    }

    const timeelapsed = (newtime - this.fogtime[pointerid]) / 1000
    if (timeelapsed > 0.05) {
      //
      this.fogtime[pointerid] = newtime

      this.reportFoG(x, y, this.clientId)
      if (this.realblackboard && this.realblackboard.current)
        this.realblackboard.current.preReceiveFoG({
          x,
          y,
          clientid: this.clientId
        })
    }
  }

  private processEvent(mevent: DrawPointerEventData): void {
    const pos = { x: mevent.clientX, y: mevent.clientY }

    const lastpos = this.lastpos[mevent.pointerId]
    if (lastpos) {
      const distance =
        (lastpos.x - pos.x) * (lastpos.x - pos.x) +
        (lastpos.y - pos.y) * (lastpos.y - pos.y)
      if (distance > 0) {
        const objid = this.pointerobjids[mevent.pointerId]
        this.props.outgoingsink?.addToPath(
          undefined,
          objid,
          undefined,
          pos.x / this.props.bbwidth,
          pos.y / this.props.bbwidth + this.calcCurpos(),
          mevent.pressure
        )
        if (this.realblackboard && this.realblackboard.current)
          // preview
          this.realblackboard.current.preAddToPath(
            undefined,
            objid,
            undefined,
            pos.x / this.props.bbwidth,
            pos.y / this.props.bbwidth + this.calcCurpos(),
            mevent.pressure
          )
        this.lastpos[mevent.pointerId] = pos
      }
    }
  } // end process event

  public componentDidMount(): void {
    // work around for apple ios
    this.mainDiv.current?.addEventListener('touchmove', this.preventDefault, {
      passive: false
    })
  }

  public componentWillUnmount(): void {
    if (this.pointerRejectInterval !== undefined) {
      clearInterval(this.pointerRejectInterval)
      this.pointerRejectInterval = undefined
    }
    this.mainDiv.current?.removeEventListener('touchmove', this.preventDefault)
  }

  private pointermove(event: React.PointerEvent<HTMLDivElement>): void {
    const now = event.timeStamp
    if (event.pointerType === 'pen' /* || event.pointerType === 'mouse' */)
      // also applies to mouse, behaviour of some wacom tablet in the not windows ink mode
      // no is not true in this case it is a mixure of mouse and touch events emulating the pen
      // this would not work
      this.lastPenEvent = now

    if (!this.rightmousescroll) {
      if (
        (event.pointerId in this.pointerdraw === true ||
          ((this.magictool || this.magictooleraser) &&
            event.pointerId === this.magicpointerid)) &&
        !this.laserpointer
      ) {
        if (event.pointerType === 'touch') {
          if (
            this.checkPalmReject(event) &&
            !(this.magictool || this.magictooleraser)
          ) {
            // dismiss object
            console.log('palm object dismissed')
            this.props.outgoingsink?.deleteObject(
              undefined,
              this.pointerobjids[event.pointerId],
              undefined,
              this.pointerstoragenum[event.pointerId]
            )
            delete this.pointerdraw[event.pointerId]
            delete this.pointerobjids[event.pointerId]
            delete this.pointerobjnum[event.pointerId]
            delete this.pointerstoragenum[event.pointerId]

            return
          }
          if (!this.touchOn) return // touch turned off
        }

        // if (event.pointerType === 'touch') {
        // always use writing pos for orientation
        this.lastTouchPos = { x: event.clientX, y: event.clientY }
        this.lastTouchTime = now
        this.lastTouchPointerId = event.pointerId
        // }
        if (
          (this.magictool || this.magictooleraser) &&
          event.pointerId === this.magicpointerid
        ) {
          const pos = { x: event.clientX, y: event.clientY }
          if (this.realblackboard && this.realblackboard.current)
            this.realblackboard.current.addToMagicPath(
              pos.x / this.props.bbwidth,
              pos.y / this.props.bbwidth + this.calcCurpos()
            )
        } else {
          this.pointerdraw[event.pointerId]++
          if (typeof event.nativeEvent.getCoalescedEvents === 'function') {
            // are coalesced events supported, yes now process them all
            const coalevents = event.nativeEvent.getCoalescedEvents()
            if (coalevents.length > 0) {
              coalevents.forEach(this.processEvent)
              this.pointerdraw[event.pointerId] += coalevents.length
            } else {
              this.processEvent(event)
            }
          } else {
            this.processEvent(event)
          }
        }
      } else if (this.addformpictmode !== 0) {
        const pos = { x: event.clientX, y: event.clientY }
        if (now - this.lastpictmovetime > 25) {
          // console.log('createmousemovement', pos)
          switch (this.addformpictmode) {
            case 4:
              this.setState({
                addformpictposx: pos.x / this.props.bbwidth,
                addformpictposy: pos.y / this.props.bbwidth + this.calcCurpos()
              })
              break
            case 3:
              this.addFormPictureMovePos({ pos, corner: 'rightBottom' })
              break
            default:
              break
          }
          this.lastpictmovetime = now
        }
      } else if (
        this.pointerdraw &&
        Object.keys(this.pointerdraw).length === 0 &&
        Object.getPrototypeOf(this.pointerdraw) === Object.prototype
      ) {
        if (
          event.pointerType === 'touch' &&
          this.lastPenEvent !== undefined &&
          now - this.lastPenEvent < 5 * 1000
        )
          return // no touchy touchy  // this is handled in pointer down already, no it is not in this case
        const pos = { x: event.clientX, y: event.clientY }
        if (this.laserpointer)
          this.fogHandle(
            pos.x / this.props.bbwidth,
            pos.y / this.props.bbwidth + this.calcCurpos(),
            event.pointerId,
            now
          )
      }
    } else {
      this.props.outgoingsink?.scrollBoard(
        undefined,
        this.clientId,
        0,
        this.rightmousescrollpos +
          (-event.screenY + this.rightmousescrolly) / this.props.bbwidth
      )
      if (this.realblackboard && this.realblackboard.current)
        this.realblackboard.current.preScrollBoard(
          undefined,
          this.clientId,
          0,
          this.rightmousescrollpos +
            (-event.screenY + this.rightmousescrolly) / this.props.bbwidth
        )
    }
  }

  private pointerup(event: React.PointerEvent<HTMLDivElement>): void {
    if (event.button === 2 && event.pointerType === 'mouse') {
      this.rightup(event)
      return
    }
    const pos = { x: event.clientX, y: event.clientY }

    if (
      event.pointerId === this.magicpointerid &&
      (this.magictool || this.magictooleraser)
    ) {
      console.log(
        'magic pointerup pointerId:',
        event.pointerId,
        'pointerType',
        event.pointerType,
        'isPrimary',
        event.isPrimary,
        'width',
        event.width,
        'height',
        event.height,
        'button',
        event.button,
        'cX',
        event.clientX,
        'cY',
        event.clientY
      )
      const nt = this.notetools()
      if (nt) {
        nt.setCanTooltip(true)
      }
      const tb = this.toolbox()
      if (tb) {
        tb.reactivate()
      }
      delete this.magicpointerid
      const cleanup = () => {
        if (this.magictooleraser) {
          this.magictooleraser = false
          if (
            event.isPrimary &&
            this.realblackboard &&
            this.realblackboard.current &&
            this.addformpictmode === 0 &&
            (this.toolsize || this.toolcolor)
          )
            this.realblackboard.current.setcursor({
              mode: 'drawing',
              size: this.toolsize,
              color: this.toolcolor
            })
        }
      }
      if (this.realblackboard && this.realblackboard.current) {
        this.realblackboard.current.finishMagic((magicPos) => {
          this.copydeletebox()?.reactivate({
            x: magicPos.x,
            y: magicPos.y - this.calcCurpos()
          })
          cleanup()
        })
      } else {
        cleanup()
      }
    } else if (event.pointerId in this.pointerdraw === true) {
      const nt = this.notetools()
      if (nt) {
        nt.setCanTooltip(true)
      }
      const objid = this.pointerobjids[event.pointerId]
      console.log(
        'pointerup pointerId:',
        event.pointerId,
        'pointerType',
        event.pointerType,
        'isPrimary',
        event.isPrimary,
        'width',
        event.width,
        'height',
        event.height,
        'button',
        event.button,
        'cX',
        event.clientX,
        'cY',
        event.clientY
      )
      if (event.clientX !== 0 && event.clientY !== 0) {
        this.props.outgoingsink?.addToPath(
          undefined,
          objid,
          undefined,
          pos.x / this.props.bbwidth,
          pos.y / this.props.bbwidth + this.calcCurpos(),
          event.pressure
        )
        if (this.realblackboard && this.realblackboard.current)
          this.realblackboard.current.preAddToPath(
            undefined,
            objid,
            undefined,
            pos.x / this.props.bbwidth,
            pos.y / this.props.bbwidth + this.calcCurpos(),
            event.pressure
          )
      }
      this.addUndo(objid, this.pointerstoragenum[event.pointerId])
      this.props.outgoingsink?.finishPath(undefined, objid, undefined)
      if (this.realblackboard && this.realblackboard.current)
        this.realblackboard.current.preFinishPath(undefined, objid, undefined)

      delete this.pointerdraw[event.pointerId]
      delete this.pointerobjids[event.pointerId]
      delete this.pointerobjnum[event.pointerId]
      delete this.pointerstoragenum[event.pointerId]
    }
  }

  private wheel(event: React.WheelEvent<HTMLDivElement>): void {
    if (this.props.reportScroll) {
      this.props.reportScroll(event.deltaY / this.props.bbwidth)
    }
    if (event.deltaMode === 0) {
      this.scrollboardKeys(0, event.deltaY / this.props.bbwidth)
    }
  }

  private rightup(event: React.PointerEvent<HTMLDivElement>): void {
    if (this.rightmousescroll) {
      this.props.outgoingsink?.scrollBoard(
        undefined,
        this.clientId,
        0,
        this.rightmousescrollpos +
          (-event.screenY + this.rightmousescrolly) / this.props.bbwidth
      )
      if (this.realblackboard && this.realblackboard.current)
        this.realblackboard.current.preScrollBoard(
          undefined,
          this.clientId,
          0,
          this.rightmousescrollpos +
            (-event.screenY + this.rightmousescrolly) / this.props.bbwidth
        )
      this.rightmousescroll = false
    }
  }

  public scrollboardTB(_x: number, y: number, reference: number): void {
    if (this.props.outgoingsink)
      this.props.outgoingsink.scrollBoard(
        undefined,
        this.clientId,
        0,
        reference + y
      )
    if (this.realblackboard && this.realblackboard.current)
      this.realblackboard.current.preScrollBoard(
        undefined,
        this.clientId,
        0,
        reference + y
      )
  }

  public scrollboardKeys(_x: number, y: number): void {
    if (this.props.notesmode) return
    const time = Date.now()

    let resetkeyscroll: number | null = null

    if (time - this.lastkeyscrolltime > 1000) {
      // This prevents weird effects
      // if network has a hickup
      resetkeyscroll = this.getCurScrollPos()
    }

    this.lastkeyscrolltime = time

    let curkeyscroll = this.curkeyscroll
    if (resetkeyscroll !== null) curkeyscroll = resetkeyscroll

    curkeyscroll += y
    if (curkeyscroll <= 0) curkeyscroll = 0.0001
    if (this.props.outgoingsink)
      this.props.outgoingsink.scrollBoard(
        undefined,
        this.clientId,
        0,
        curkeyscroll
      )
    if (this.realblackboard && this.realblackboard.current)
      this.realblackboard.current.preScrollBoard(
        undefined,
        this.clientId,
        0,
        curkeyscroll
      )
    this.curkeyscroll = curkeyscroll
  }

  public activateLaserPointer(): void {
    this.laserpointer = true
    this.magictool = false
    if (this.realblackboard && this.realblackboard.current)
      this.realblackboard.current.setcursor({
        mode: 'laserpointer'
      })
  }

  public deactivateLaserPointer(): void {
    if (this.laserpointer === true) {
      this.reportFoG(null, null, this.clientId)
      if (this.realblackboard && this.realblackboard.current)
        this.realblackboard.current.preReceiveFoG({
          x: null,
          y: null,
          clientid: this.clientId
        })
      this.laserpointer = false
    }
  }

  private deselectOldTool(): void {
    if (this.magictool && this.realblackboard && this.realblackboard.current)
      this.realblackboard.current.turnOffMagic()
    this.copydeletebox()?.deactivate()
    if (this.addformpictmode > 0) {
      this.addformpictmode = 0
      this.setState({
        addformpictuuid: undefined,
        addformpicturl: undefined,
        addformpicturlthumb: undefined,
        addformpictmode: 0,
        addformpictformtype: undefined
      })
      this.deactivateUtilBoxes()
    }
    this.laserpointer = false
    this.magictool = false
  }

  public setMenuMode(): void {
    this.saveLastCursorState()
    if (this.realblackboard && this.realblackboard.current)
      this.realblackboard.current.setcursor({
        mode: 'menu'
      })
  }

  public deleteMagicButtonPressed(): void {
    if (this.magictool && this.realblackboard && this.realblackboard.current) {
      const magicobjids = this.realblackboard.current.getMagicObjIds()
      this.realblackboard.current.turnOffMagic()
      for (let pos = 0; pos < magicobjids.length; pos++) {
        const element = magicobjids[pos]
        if (element.storagenum === undefined) {
          console.error(
            'deleteMagicButtonPressed: missing storagenum for object',
            element.objid
          )
          continue
        }
        this.props.outgoingsink?.deleteObject(
          undefined,
          element.objid,
          undefined,
          element.storagenum
        )
      }
    }
  }

  public copyMagicButtonPressed(): void {
    if (this.magictool && this.realblackboard && this.realblackboard.current) {
      this.realblackboard.current.copyMagic()
    }
  }

  public setMagicTool(): void {
    this.deselectOldTool()
    this.undostack = []
    const nt = this.notetools()
    if (nt) {
      nt.setCanUndo(false)
    }
    this.magictool = true
    if (this.realblackboard && this.realblackboard.current)
      this.realblackboard.current.setcursor({
        mode: 'magic'
      })
  }

  public updateToolProps({
    size,
    lw,
    color,
    bordercolor,
    fillcolor
  }: ToolHandlingUpdateToolPropsOptions): void {
    if (this.state.addformpictmode !== 0 && (bordercolor || fillcolor || lw)) {
      this.setState((_state) => {
        const nstate: Partial<BlackboardNotepadState> = {}
        if (bordercolor) nstate.addformpictbColor = bordercolor
        if (fillcolor) nstate.addformpictfColor = fillcolor
        if (lw) nstate.addformpictlw = lw
        return nstate as Pick<
          BlackboardNotepadState,
          'addformpictbColor' | 'addformpictfColor' | 'addformpictlw'
        >
      })
    }

    if (this.state.addformpictmode === 0) {
      this.toolsize = size || this.toolsize

      this.toolcolor = color || this.toolcolor
    }
    if (
      this.realblackboard &&
      this.realblackboard.current &&
      this.addformpictmode === 0 &&
      (size || color)
    )
      this.realblackboard.current.setcursor({
        mode: 'drawing',
        size: this.toolsize,
        color: this.toolcolor
      })
  }

  public setPenTool(color: string, size: number): void {
    this.deselectOldTool()
    this.tooltype = 0
    this.toolsize = size
    this.toolcolor = color
    if (this.realblackboard && this.realblackboard.current)
      this.realblackboard.current.setcursor({
        mode: 'drawing',
        size,
        color
      })
    // console.log("sPT",this.tooltype, this.toolsize,this.toolcolor );
  }

  public setFormTool({
    type,
    bColor,
    lw,
    fColor,
    lastdrawx,
    lastdrawy
  }: ToolHandlingFormToolOptions): void {
    this.saveLastCursorState()
    this.deselectOldTool()
    this.addformpictmode = 2 // stage of adding picture
    if (this.realblackboard && this.realblackboard.current)
      this.realblackboard.current.setcursor({
        mode: 'normal'
      })

    this.lastpictmovetime = performance.now()

    let sugposx: number | undefined
    let sugposy: number | undefined
    if (lastdrawx !== undefined) {
      sugposx = lastdrawx + 0.01
      if (sugposx < 0.025) sugposx = 0.05
      if (sugposx > 0.95) sugposx = 0.85
    }

    if (lastdrawy !== undefined) {
      sugposy = lastdrawy + 0.01
      if (sugposy < 0.025) sugposy = 0.05
      const scrollh = this.scrollheight()
      if (scrollh !== undefined && sugposy > scrollh - 0.05)
        sugposy = scrollh - 0.1
    }

    let movePosCoords:
      { posx: number; posy: number; width: number; height: number } | undefined

    this.setState(
      (state) => {
        const curScrollPos = this.getCurScrollPos()
        const posx = state.addformpictposx ?? sugposx ?? 0.3
        const posy =
          state.addformpictposy ??
          (sugposy !== undefined ? sugposy + curScrollPos : 0.1 + curScrollPos)
        let height = state.addformpictheight ?? 0.1
        let width = state.addformpictwidth ?? 0.1
        if (type === 3) width = height = (width + height) * 0.5
        movePosCoords = { posx, posy, width, height }

        return {
          addformpictfColor: fColor,
          addformpictbColor: bColor,
          addformpictlw: lw,
          addformpictuuid: undefined,
          addformpicturl: undefined,
          addformpicturlthumb: undefined,
          addformpictposx: posx,
          addformpictposy: posy,
          addformpictheight: height,
          addformpictwidth: width,
          addformpictmode: 2,
          addformpictformtype: type
        }
      },
      () => {
        if (!movePosCoords) return
        const { posx, posy, width, height } = movePosCoords
        const curScrollPos = this.getCurScrollPos()
        this.addFormPictureMovePos({
          pos: {
            x: (posx + width) * this.props.bbwidth,
            y: (posy + height - curScrollPos) * this.props.bbwidth
          },
          reactivate: true,
          corner: 'rightBottom'
        })
        this.addFormPictureMovePos({
          pos: {
            x: posx * this.props.bbwidth,
            y: (posy - curScrollPos) * this.props.bbwidth
          },
          reactivate: true,
          corner: 'leftTop'
        })
      }
    )
  }

  private scrollposListener(scrollpos: number): void {
    if (this.addformpictmode === 2) {
      const posx = this.state.addformpictposx ?? 0.3
      const posy =
        this.state.addformpictposy ?? 0.1 + this.calcCurpos(scrollpos)
      const height = this.state.addformpictheight ?? 0.1
      const width = this.state.addformpictwidth ?? 0.1

      let box = this.confirmbox()
      if (box)
        box.setPosition({
          x: posx + width,
          y: posy + height - this.calcCurpos(scrollpos)
        })

      box = this.originbox()
      if (box)
        box.setPosition({
          x: posx,
          y: posy - this.calcCurpos(scrollpos)
        })
    }
  }

  public setMarkerTool(color: string, size: number): void {
    this.deselectOldTool()
    this.tooltype = 1
    this.toolsize = size
    this.toolcolor = color
    if (this.realblackboard && this.realblackboard.current)
      this.realblackboard.current.setcursor({
        mode: 'drawing',
        size,
        color,
        alpha: 0.3
      })
    // console.log("sMT",this.tooltype, this.toolsize,this.toolcolor );
  }

  public setEraserTool(size: number): void {
    this.deselectOldTool()
    this.tooltype = 2
    this.toolsize = size
    if (this.realblackboard && this.realblackboard.current)
      this.realblackboard.current.setcursor({
        mode: 'drawing',
        size,
        color: this.props.backcolor
      })
    // console.log("sET",this.tooltype, this.toolsize,this.toolcolor );
  }

  public arrangeButtonPressed(): void {
    this.setblocked(true)
    this.props.notepadscreen?.arrangeButtonPressed()
  }

  private saveLastCursorState(): void {
    if (
      this.realblackboard &&
      this.realblackboard.current &&
      this.realblackboard.current.state.cursor &&
      this.realblackboard.current.state.cursor.mode !== 'picture' &&
      this.realblackboard.current.state.cursor.mode !== 'menu' &&
      this.realblackboard.current.state.cursor.mode !== 'normal'
    )
      this.beforepictcursor = this.realblackboard.current.state.cursor
  }

  private restoreLastCursorState(): void {
    if (
      this.realblackboard &&
      this.realblackboard.current &&
      this.beforepictcursor
    ) {
      this.realblackboard.current.setcursor(this.beforepictcursor)
    }
  }

  public pictButtonPressed(): void {
    this.setblocked(true)
    this.saveLastCursorState()
    this.deselectOldTool()
    this.props.notepadscreen?.pictButtonPressed()
    if (this.realblackboard && this.realblackboard.current)
      this.realblackboard.current.setcursor({
        mode: 'picture'
      })
  }

  public ipynbButtonPressed(): void {
    // may be do something else
    this.props.notepadscreen?.ipynbButtonPressed()
  }

  private addNewPicture(
    x: number,
    y: number,
    width: number,
    height: number,
    sha: string
  ): void {
    this.objnum++
    // eslint-disable-next-line dot-notation
    this.pointerobjnum['newpicture'] = this.objnum
    const objid = this.calcObjId('newpicture')
    this.props.outgoingsink?.addPicture(
      undefined,
      objid,
      undefined,
      x,
      y,
      width,
      height,
      sha
    )
  }

  public okButtonPressed(): void {
    if (this.addformpictmode !== 0) {
      this.setblocked(false)
      this.objnum++
      // eslint-disable-next-line dot-notation
      this.pointerobjnum['picture'] = this.objnum

      const objid = this.calcObjId('picture')
      const {
        addformpictposx: posx,
        addformpictposy: posy,
        addformpictwidth: width,
        addformpictheight: height,
        addformpictformtype: formtype,
        addformpictbColor: bColor,
        addformpictfColor: fColor,
        addformpictlw: lw,
        addformpictuuid: uuid
      } = this.state

      if (
        !this.props.outgoingsink ||
        posx === undefined ||
        posy === undefined ||
        width === undefined ||
        height === undefined
      ) {
        console.error(
          'okButtonPressed: missing required outgoingsink or geometry',
          { posx, posy, width, height }
        )
      } else if (formtype !== undefined) {
        if (bColor === undefined || fColor === undefined || lw === undefined) {
          console.error(
            'okButtonPressed: missing required form styling properties',
            { bColor, fColor, lw }
          )
        } else {
          this.props.outgoingsink.addForm(
            undefined,
            objid,
            undefined,
            posx,
            posy,
            width,
            height,
            formtype,
            ToRGBANumber(bColor),
            ToRGBANumber(fColor),
            lw / this.svgscale
          )
          this.addUndo(objid, Math.floor(posy))
        }
      } else {
        if (!uuid) {
          console.error('okButtonPressed: missing required picture uuid')
        } else {
          this.props.outgoingsink.addPicture(
            undefined,
            objid,
            undefined,
            posx,
            posy,
            width,
            height,
            uuid
          )
          this.addUndo(objid, Math.floor(posy))
        }
      }
      const tb = this.toolbox()
      if (tb && posx !== undefined && posy !== undefined)
        tb.reportDrawPos(posx + 0.01, posy + 0.01 - this.getCurScrollPos())

      this.setState({
        addformpictuuid: undefined,
        addformpicturl: undefined,
        addformpicturlthumb: undefined,
        addformpictposx: undefined,
        addformpictposy: undefined,
        addformpictheight: undefined,
        addformpictwidth: undefined,
        addformpictformtype: undefined,
        addformpictmode: 0
      })
      this.addformpictmode = 0
      this.restoreLastCursorState()
      this.deactivateUtilBoxes()
      this.reactivateToolBox()
    }
  }

  public cancelButtonPressed(): void {
    if (this.addformpictmode !== 0) {
      this.setblocked(false)
      this.setState({
        addformpictuuid: undefined,
        addformpicturl: undefined,
        addformpicturlthumb: undefined,
        addformpictheight: undefined,
        addformpictwidth: undefined,
        addformpictposx: undefined,
        addformpictposy: undefined,
        addformpictformtype: undefined,
        addformpictmode: 0
      })
      // todo report about new picture
      this.addformpictmode = 0
      this.restoreLastCursorState()
      this.deactivateUtilBoxes()
      this.reactivateToolBox()
    }
  }

  private deactivateUtilBoxes(): void {
    this.confirmbox()?.deactivate()
    this.originbox()?.deactivate()
  }

  public reactivateToolBox(): void {
    console.log('reactivate Toolbox called BB!', this.toolbox())
    this.toolbox()?.reactivate()
  }

  public enterAddPictureMode(
    uuid: string,
    url: string,
    urlthumb?: string
  ): void {
    this.addformpictmode = 4 // stage of adding picture
    if (this.realblackboard && this.realblackboard.current)
      this.realblackboard.current.setcursor({
        mode: 'normal'
      })
    this.setState({
      addformpictuuid: uuid,
      addformpicturl: url,
      addformpicturlthumb: urlthumb,
      addformpictposx: 0.3,
      addformpictposy: 0.3 + this.getCurScrollPos(),
      addformpictheight: undefined,
      addformpictwidth: 0.1,
      addformpictmode: 4,
      addformpictformtype: undefined
    })
  }

  public onAppStart(id: string, sha: string, appid: string): void {
    const scrollheight = this.scrollheight() ?? 9 / 16
    if (appid === notebookEditPseudoAppid) {
      this.props.outgoingsink?.startApp(
        undefined /* time */,
        0.1,
        Math.min(9 / 16, scrollheight) * 0.1 + this.getCurScrollPos(),
        0.8,
        Math.min(9 / 16, scrollheight) * 0.8, // typical screen ration
        id,
        sha,
        appid
      )
      return
    }
    this.props.outgoingsink?.startApp(
      undefined /* time */,
      0.15,
      scrollheight * 0.3 + this.getCurScrollPos(),
      0.25,
      scrollheight * 0.5,
      id,
      sha,
      appid
    )
  }

  private closeApp(): void {
    this.props.outgoingsink?.closeApp(undefined /* time */)
  }

  private submitAppPosition(
    x: number,
    y: number,
    width: number,
    height: number,
    deactivate: boolean
  ): void {
    this.props.outgoingsink?.moveApp(
      undefined /* time */,
      x,
      y,
      width,
      height,
      deactivate
    )
  }

  private submitStateUpdate(update: Uint8Array | ArrayBuffer): void {
    this.props.outgoingsink?.dataApp(undefined /* time */, update)
  }

  public receivePictInfo(data: BlackboardPictureInfo): void {
    if (this.realblackboard && this.realblackboard.current)
      this.realblackboard.current.receivePictInfo(data)
  }

  public receiveIpynbInfo(data: BlackboardIpynbIncoming): void {
    if (this.realblackboard && this.realblackboard.current)
      this.realblackboard.current.receiveIpynbInfo(data)
  }

  public receiveBgpdfInfo(data: BlackboardBgPdfInfo): void {
    if (this.realblackboard && this.realblackboard.current)
      this.realblackboard.current.receiveBgpdfInfo(data)
  }

  public getStartScrollboardTB(): number | undefined {
    if (this.realblackboard && this.realblackboard.current)
      return this.realblackboard.current.getCurScrollPos()
    return undefined
  }

  private getCurScrollPos(): number {
    if (this.realblackboard && this.realblackboard.current)
      return this.realblackboard.current.getCurScrollPos()
    return 0
  }

  private calcCurpos(curscrollpos?: number): number {
    if (this.realblackboard && this.realblackboard.current)
      return this.realblackboard.current.calcCurpos(curscrollpos)
    return 0
  }

  public doRedraw(): void {
    if (this.realblackboard && this.realblackboard.current)
      this.realblackboard.current.doRedraw()
  }

  public render(): React.JSX.Element {
    let addformpict: BlackboardAddFormPict | undefined
    if (
      this.state.addformpictformtype !== undefined &&
      this.state.addformpictposx !== undefined &&
      this.state.addformpictposy !== undefined &&
      this.state.addformpictwidth !== undefined &&
      this.state.addformpictheight !== undefined &&
      this.state.addformpictlw !== undefined &&
      this.state.addformpictbColor !== undefined &&
      this.state.addformpictfColor !== undefined
    ) {
      addformpict = {
        kind: 'form',
        formType: this.state.addformpictformtype,
        lw: (this.state.addformpictlw * this.props.bbwidth) / this.svgscale,
        bColor: ToRGBANumber(this.state.addformpictbColor),
        fColor: ToRGBANumber(this.state.addformpictfColor),
        posx: this.state.addformpictposx,
        posy: this.state.addformpictposy,
        width: this.state.addformpictwidth,
        height: this.state.addformpictheight
      }
    } else if (
      this.state.addformpictuuid &&
      this.state.addformpicturl &&
      this.state.addformpictposx !== undefined &&
      this.state.addformpictposy !== undefined &&
      this.state.addformpictwidth !== undefined
    ) {
      addformpict = {
        kind: 'picture',
        uuid: this.state.addformpictuuid,
        url: this.state.addformpicturl,
        urlthumb: this.state.addformpicturlthumb,
        posx: this.state.addformpictposx,
        posy: this.state.addformpictposy,
        width: this.state.addformpictwidth,
        height: this.state.addformpictheight
      }
    } else {
      addformpict = undefined
    }
    const addformpictmessstyle: React.CSSProperties = {
      position: 'absolute',
      top: '5px',
      left: '20px',
      color: 'red',
      textShadow: '0 0 3px #FF0000',
      zIndex: 1202
    }
    return (
      <div
        style={{
          width: '100%',
          height: '100%',
          touchAction: 'none',
          userSelect: 'none',
          WebkitUserSelect: 'none'
        }}
        ref={this.mainDiv}
        onPointerDown={this.pointerdown}
        onPointerMove={this.pointermove}
        onPointerUp={this.pointerup}
        onPointerLeave={this.pointerup}
        onPointerCancel={this.pointerup}
        onWheel={this.wheel}
      >
        {this.state.addformpictmode === 4 && (
          <div style={addformpictmessstyle}>
            <h3> Select upper left corner of picture </h3>
          </div>
        )}
        {this.state.addformpictmode === 3 && (
          <div style={addformpictmessstyle}>
            <h3> Select lower right corner of picture</h3>
          </div>
        )}
        <Blackboard
          backcolor={this.props.backcolor}
          backclass={this.props.backclass}
          bbchannel={this.props.bbchannel}
          outgodispatcher={this.props.outgoingsink}
          reportDrawPosCB={this.props.reportDrawPosCB}
          bbwidth={this.props.bbwidth}
          addformpict={addformpict}
          bbheight={this.props.bbheight}
          storage={this.props.storage}
          ref={this.realblackboard}
          notepadscreen={this.props.notepadscreen}
          experimental={this.props.experimental}
          isnotepad={true}
          zOffset={this.props.notesmode ? 100 : undefined}
          notesmode={this.props.notesmode}
          pageoffset={this.props.pageoffset}
          pageoffsetabsolute={this.props.pageoffsetabsolute}
          scrollposListener={this.scrollposListener}
          drawActivityMonitor={this.props.drawActivityMonitor}
          makeAppletMaster={this.props.makeAppletMaster}
          screenShotSaver={this.props.screenShotSaver}
          addNewPicture={this.addNewPicture}
          closeApp={this.closeApp}
          submitAppPosition={this.submitAppPosition}
          submitStateUpdate={this.submitStateUpdate}
        ></Blackboard>
      </div>
    )
  }
}
