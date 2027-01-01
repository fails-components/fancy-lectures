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

/* global BlobPart */

import React, { Component } from 'react'
import {
  DrawObjectGlyph,
  DrawObjectPicture,
  DrawObjectForm,
  type DrawObject,
  type ShiftTarget
} from '@fails-components/drawobjects'
import {
  MemContainer,
  type ClientType,
  type ColorType,
  type ContainerId,
  type Dispatcher,
  type DrawContainerId,
  type FormType,
  type NetworkSource,
  type OptClientNum,
  type OptTime,
  type RedrawCollection,
  type Sink,
  type ToolType
} from '@fails-components/data'
import type {
  ReloadBoardPayload,
  SocketAppletInfo
} from '@fails-components/data/socket-api-types'

import Color, { type ColorLike } from 'color'
import {
  MagicObject,
  type MagicObjectId,
  type MagicPoint
} from './magicobject.tsx'
import { ImageHelper } from './imagehelper.tsx'
import { BackgroundPDF } from './backgroundpdf.tsx'
import {
  SVGWriting2,
  SVGSpotlight,
  FormHelper,
  type SpotlightPosition
} from './helpers.tsx'
import { JupyterHublet } from './jupyterhublet.tsx'
import type { SocketToBlackboardMessage } from '../../socket/protocol.ts'

window.addEventListener('contextmenu', function (e: MouseEvent): false {
  e.preventDefault()
  e.stopPropagation()
  return false
})

function ToRGBANumber(color: ColorLike): number {
  if (typeof color === 'number') return color // no need to convert
  const cobj = Color(color)
  return ((cobj.rgbNumber() >>> 0) | ((0xff * cobj.alpha()) << 24)) >>> 0
}

export interface BlackboardStorage {
  incomdispatcher: Dispatcher<Sink>
  collection: RedrawCollection
  networkreceive?: NetworkSource
}

export interface BlackboardCommandState {
  time?: number
  scrollx?: number
  scrolly?: number
}

export interface BlackboardToolboxRef {
  reportDrawPos: (x: number, y: number) => void
}

export interface BlackboardNotepadScreen {
  toolbox?: React.RefObject<BlackboardToolboxRef | null>
  getNoteTools?: () => unknown
  setCommandState: (cs: BlackboardCommandState) => void
}

export interface BlackboardPictureInfo {
  uuid: string
  url: string
  urlthumb?: string
  thumburl?: string
  mimetype?: string
}

export interface BlackboardIpynbInfo {
  name: string
  filename?: string
  note?: string
  id: string
  mimetype: string
  sha: string
  url: string
  applets?: SocketAppletInfo[]
}

export interface BlackboardIpynbIncoming extends BlackboardIpynbInfo {
  appletMaster?: boolean
}

export interface BlackboardAppPos {
  x: number
  y: number
  width: number
  height: number
}

export interface BlackboardAppIds {
  id: string
  sha: string
  appid: string
}

export interface BlackboardAppDataReceiver {
  receiveData?: (buffer: Uint8Array | ArrayBuffer, replay: boolean) => void
}

export type BlackboardAddFormPict =
  | {
      kind: 'picture'
      url: string
      urlthumb?: string
      uuid?: string
      posx: number
      posy: number
      width: number
      height?: number
    }
  | {
      kind: 'form'
      formType: FormType
      bColor: ColorType | string
      fColor: ColorType | string
      lw: number
      posx: number
      posy: number
      width: number
      height: number
    }

export type BlackboardCursor =
  | {
      mode: 'drawing'
      size: number
      color: string
      alpha?: number
    }
  | { mode: 'picture' }
  | { mode: 'laserpointer' }
  | { mode: 'menu' }
  | { mode: 'magic' }
  | { mode: 'normal' }

export interface BlackboardBgPdfInfo {
  none?: boolean
  url?: string
}

export interface BlackboardFoGData {
  x: number | null | undefined
  y: number | null | undefined
  clientid?: string
}

export interface BlackboardScreenShotOptions {
  data: BlobPart
  type: string
}

export interface BlackboardScreenShotResult {
  sha: string
  tsha: string
}

export interface BlackboardProps {
  bbwidth: number
  bbheight: number
  backcolor: string
  backclass?: string
  storage?: BlackboardStorage
  bbchannel?: MessagePort
  notepadscreen?: BlackboardNotepadScreen
  outgodispatcher?: Dispatcher<Sink>
  reportDrawPosCB?: (x: number, y: number) => void
  drawActivityMonitor?: () => void
  pageoffset?: number
  pageoffsetabsolute?: boolean
  zOffset?: number
  isnotepad?: boolean
  notesmode?: boolean
  experimental?: boolean
  stage?: unknown
  scrollposListener?: (newpos: number) => void
  reportScroll?: ((delta: number) => void) | false
  addformpict?: BlackboardAddFormPict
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
  submitStateUpdate?: (update: Uint8Array | ArrayBuffer) => void
  addNewPicture?: (
    x: number,
    y: number,
    width: number,
    height: number,
    sha: string
  ) => void
}

export interface BlackboardState {
  objects: DrawObject[]
  pathstarted: boolean
  curscrollpos: number
  redrawing: boolean
  scrolloffset: number
  drawversion: number
  appon?: boolean
  appdeactivated?: boolean
  apppos?: BlackboardAppPos
  appids?: BlackboardAppIds
  appipynb?: BlackboardIpynbInfo
  appletMaster?: boolean
  bgpdf?: string | null
  cursor?: BlackboardCursor
}

export class Blackboard
  extends Component<BlackboardProps, BlackboardState>
  implements Sink
{
  private work: { objects: DrawObject[] }
  private copyobjts: DrawObject[]
  private workobj: Record<number, DrawObjectGlyph>
  private preworkobj: Record<number, DrawObjectGlyph>
  private addpictobj: React.RefObject<ImageHelper | null>
  private addformobj: React.RefObject<FormHelper | null>
  private spotlight: React.RefObject<SVGSpotlight | null>
  private redrawing: boolean
  private rendermin: number
  private rendermax: number
  private forceredraw: boolean
  private pictures: Record<string, BlackboardPictureInfo>
  private ipynbs: Record<string, BlackboardIpynbInfo>
  private lastrenderprops: { bbwidth?: number; backcolor?: string }
  private lastrpd: number
  private rafId: number | null = null
  private lastRafUpdate = 0
  private finishMagicTimer: number | undefined
  private isdirty: boolean
  private objdirty: boolean
  private isdirtyapp: boolean
  private pendingStateUpdates: (Uint8Array | ArrayBuffer)[]
  private appDataReceiver: BlackboardAppDataReceiver | undefined
  private networkreceive: NetworkSource | undefined
  private collection: RedrawCollection | undefined
  private magicobject?: MagicObject
  private currentSetDeletePos: ((pos: MagicPoint) => void) | undefined
  private appon: boolean | undefined
  private appdeactivated: boolean | undefined
  private apppos: BlackboardAppPos | undefined
  private appids: BlackboardAppIds | undefined
  private myclientnum: ClientType | undefined
  private clientid: string | undefined

  public constructor(props: BlackboardProps) {
    super(props)

    this.state = {
      objects: [],
      pathstarted: false,
      curscrollpos: 0,
      redrawing: false,
      scrolloffset: 0,
      drawversion: 0
    }

    this.work = { objects: [] } // handles drawing, now only objects
    this.copyobjts = [] // storage for objects during copying
    this.workobj = {}

    this.preworkobj = {}

    this.addpictobj = React.createRef<ImageHelper>()
    this.addformobj = React.createRef<FormHelper>()
    this.spotlight = React.createRef<SVGSpotlight>()

    this.redrawing = false // not to be confused with the state

    this.rendermin = 0
    this.rendermax = props.bbheight / props.bbwidth
    this.forceredraw = false

    this.pictures = {}
    this.ipynbs = {}

    this.changeStorage()

    this.lastrenderprops = {}

    this.lastrpd = Date.now()

    this.handleBBChannel = this.handleBBChannel.bind(this)

    this.stepDrawVersion = this.stepDrawVersion.bind(this)
    this.renderObjectsWithCache = this.renderObjectsWithCache.bind(this)
    this.renderObjectsWithoutCache = this.renderObjectsWithoutCache.bind(this)
    this.renderFilter = this.renderFilter.bind(this)
    console.log('Blackboard start up completed!')
    this.changeMagic = this.changeMagic.bind(this)
    this.isdirty = false
    this.objdirty = false
    this.isdirtyapp = false
    this.pendingStateUpdates = []
    this.appDataReceiver = undefined
  }

  private changeStorage(prevstorage?: BlackboardStorage): void {
    if (prevstorage) {
      prevstorage.incomdispatcher.removeSink(this)
    }
    if (this.props.storage) {
      this.networkreceive = this.props.storage.networkreceive
      this.props.storage.incomdispatcher.addSink(this) // we also want to draw everything
      this.collection = this.props.storage.collection
    } else {
      this.networkreceive = undefined
      this.collection = undefined
    }
  }

  private changeMagic(): void {
    this.isdirty = true
    if (this.magicobject) {
      const deletepos = this.magicobject.findCopyDeleteBoxPos()
      if (deletepos && this.currentSetDeletePos)
        this.currentSetDeletePos(deletepos)
    }
  }

  private rafTick = (now: number): void => {
    this.rafId = window.requestAnimationFrame(this.rafTick)
    if (now - this.lastRafUpdate < 40) return
    this.lastRafUpdate = now
    this.updateObjects()
  }

  private updateObjects(): void {
    if (this.isdirty) {
      this.setState(this.stepDrawVersion)
      this.isdirty = false
    }
    if (this.objdirty) {
      this.setState({
        objects: this.work.objects.concat(this.copyobjts)
      })
      this.objdirty = false
    }
    if (this.isdirtyapp) {
      let ipynb: BlackboardIpynbInfo | undefined
      if (this.appon && this.appids) {
        const key = this.appids.sha + ':' + this.appids.id
        ipynb = this.ipynbs[key]
      }
      this.setState({
        appon: this.appon,
        appdeactivated: this.appdeactivated,
        apppos: this.apppos,
        appids: this.appids,
        appipynb: ipynb
      })
      this.pendingStateUpdates.forEach((buffer) =>
        this.appDataReceiver?.receiveData?.(buffer, true)
      )
      this.pendingStateUpdates = []
      this.isdirtyapp = false
    }
  }

  private handleBBChannel(
    event: MessageEvent<SocketToBlackboardMessage>
  ): void {
    const data = event.data
    const type = data.type
    switch (type) {
      case 'replaceData':
        {
          const callback = (cs: BlackboardCommandState): void => {
            if (this.props.outgodispatcher)
              this.props.outgodispatcher.setTimeandScrollPos(
                cs.time,
                cs.scrollx,
                cs.scrolly
              )
            this.props.notepadscreen?.setCommandState(cs)
          }
          this.replaceData(data.data, callback)
        }
        break
      case 'receiveData':
        if (
          this.props.outgodispatcher &&
          typeof data.data.time === 'number' &&
          data.data.time > this.props.outgodispatcher.getTime()
        ) {
          this.props.outgodispatcher.setTimeandScrollPos(data.data.time)
        }
        if (this.networkreceive) {
          this.networkreceive.receiveData(data.data)
        } else {
          console.error(
            'Blackboard.handleBBChannel: networkreceive is not initialized'
          )
        }
        if (this.props.drawActivityMonitor) this.props.drawActivityMonitor()
        break
      case 'receivePictInfo':
        this.receivePictInfo(data.data)
        break
      case 'receiveIpynbInfo':
        this.receiveIpynbInfo(data.data)
        break
      case 'switchAppMaster':
        this.switchAppMaster(data.data)
        break
      case 'receiveFoG':
        this.receiveFoG(data.data)
        if (this.props.drawActivityMonitor) this.props.drawActivityMonitor()
        break
      default:
        throw new Error('Unknown bbchannel type ' + String(type))
    }
  }

  public componentDidMount(): void {
    if (this.props.bbchannel) {
      this.props.bbchannel.onmessage = this.handleBBChannel
    }
    this.rafId = window.requestAnimationFrame(this.rafTick)
  }

  public componentDidUpdate(
    prevprops: BlackboardProps,
    _prevState: BlackboardState
  ): void {
    if (
      this.props.pageoffset !== undefined &&
      !Number.isNaN(this.props.pageoffset) &&
      prevprops.pageoffset !== this.props.pageoffset
    ) {
      this.checkRedraw()
    }
    if (prevprops.storage !== this.props.storage) {
      this.changeStorage(prevprops.storage)
    }
    if (prevprops.bbchannel !== this.props.bbchannel) {
      if (prevprops.bbchannel) {
        prevprops.bbchannel.onmessage = null
      }
      if (this.props.bbchannel) {
        this.props.bbchannel.onmessage = this.handleBBChannel
      }
    }
  }

  public componentWillUnmount(): void {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId)
      this.rafId = null
    }
    if (this.finishMagicTimer !== undefined) {
      window.clearTimeout(this.finishMagicTimer)
      this.finishMagicTimer = undefined
    }
    if (this.props.bbchannel) {
      this.props.bbchannel.onmessage = null
    }
    this.networkreceive = undefined
    this.collection = undefined
    if (this.props.storage) this.props.storage.incomdispatcher.removeSink(this)
  }

  private toolbox(): BlackboardToolboxRef | undefined {
    return this.props.notepadscreen?.toolbox?.current ?? undefined
  }

  public scrollheight(): number {
    return this.props.bbheight / this.props.bbwidth
  }

  public curFormPictAspect(): number | undefined {
    if (this.addpictobj.current) return this.addpictobj.current.Aspect()
    if (this.addformobj.current) return this.addformobj.current.Aspect()
    return 1
  }

  public setScrollOffset(scrolloffset: number): void {
    this.setState({ scrolloffset })
    // console.log('setScrollOffset', scrolloffset)
    this.scrollBoard(0, 'myself', 0, this.getCurScrollPos())
  }

  private updateRenderArea(_x: number, y: number): void {
    this.rendermin = Math.min(y, this.rendermin)
    this.rendermax = Math.max(y, this.rendermax)
  }

  public addPicture(
    _time: OptTime,
    objnum: number,
    _curclient: OptClientNum,
    x: number,
    y: number,
    width: number,
    height: number,
    uuid: string
  ): void {
    this.updateRenderArea(x, y)
    this.updateRenderArea(x + width, y + height)
    const pictinfo = this.pictures[uuid]
    if (pictinfo) {
      const addpict = new DrawObjectPicture(objnum)

      addpict.addPicture(
        x,
        y,
        width,
        height,
        uuid,
        pictinfo.url,
        pictinfo.mimetype,
        pictinfo.urlthumb
      )

      this.work.objects.push(addpict)

      this.setState({ objects: this.work.objects.concat() })
    }

    // resubmitpath
  }

  public addForm(
    _time: OptTime,
    objnum: number,
    _curclient: OptClientNum,
    x: number,
    y: number,
    width: number,
    height: number,
    type: FormType,
    bColor: ColorType,
    fColor: ColorType,
    lw: number
  ): void {
    this.updateRenderArea(x, y)
    this.updateRenderArea(x + width, y + height)
    const addform = new DrawObjectForm(objnum)

    addform.addForm(x, y, width, height, type, bColor, fColor, lw)

    this.work.objects.push(addform)

    this.setState({ objects: this.work.objects.concat() })

    // resubmitpath
  }

  private stepDrawVersion(
    state: Readonly<BlackboardState>
  ): Pick<BlackboardState, 'drawversion'> {
    return { drawversion: state.drawversion + 1 }
  }

  public turnOffMagic(): void {
    if (this.finishMagicTimer !== undefined) {
      window.clearTimeout(this.finishMagicTimer)
      this.finishMagicTimer = undefined
    }
    if (this.magicobject) {
      this.magicobject.cleanup()
      // TODO cleanup magicobject
      delete this.magicobject
      this.copyobjts = []
      this.objdirty = true
    }
  }

  public getMagicObjIds(): MagicObjectId[] {
    if (this.magicobject) return this.magicobject.getObjIds()
    else return []
  }

  public startMagicPath(x: number, y: number, datatarget: ShiftTarget): void {
    // TODO remove old selections
    this.turnOffMagic()
    this.magicobject = new MagicObject({
      changemagic: this.changeMagic,
      datatarget
    })
    this.magicobject.addPoint(x, y)
    this.isdirty = true
  }

  public addToMagicPath(x: number, y: number): void {
    const now = Date.now()
    if (this.magicobject) {
      this.magicobject.addPoint(x, y)
      this.isdirty = true
      if (now - this.lastrpd > 200) {
        // this is quite expensive, do not do this during a redraw, but this is never a redraw
        this.lastrpd = now
        const tb = this.toolbox()
        if (tb)
          tb.reportDrawPos(
            x,
            y - this.state.curscrollpos - this.state.scrolloffset
          )

        if (this.props.reportDrawPosCB)
          this.props.reportDrawPosCB(
            x,
            (y - this.state.curscrollpos - this.state.scrolloffset) /
              this.scrollheight()
          )
      }
    }
  }

  public finishMagic(setdeletepos: (pos: MagicPoint) => void): void {
    // TODO selection stuff
    if (this.magicobject) {
      this.isdirty = true
      const magicobj = this.magicobject
      magicobj.activateInputHandling()
      if (this.finishMagicTimer !== undefined) {
        window.clearTimeout(this.finishMagicTimer)
      }
      this.finishMagicTimer = window.setTimeout(() => {
        this.finishMagicTimer = undefined
        const objects = this.work.objects
        if (this.magicobject === magicobj) {
          let selected = false
          for (const obj of objects) {
            selected = magicobj.testAndSelectDrawObject(obj) || selected
          }
          if (selected) {
            const deletepos = magicobj.findCopyDeleteBoxPos()
            this.currentSetDeletePos = setdeletepos
            if (deletepos) setdeletepos(deletepos)
            magicobj.activateMove()
          } else {
            this.turnOffMagic()
          }
        }
        this.isdirty = true
      }, 0)
      // delete this.magicobject
    }
  }

  public copyMagic(): void {
    if (this.magicobject) {
      const magicobj = this.magicobject
      this.copyobjts = magicobj.copyObjsAndSelect()
      this.objdirty = true
    }
  }

  public startPath(
    _time: OptTime,
    objnum: number,
    _curclient: OptClientNum,
    x: number,
    y: number,
    type: ToolType,
    color: ColorType,
    width: number,
    pressure: number
  ): void {
    if (this.workobj[objnum]) {
      // in case of lost messages
      console.log('lost case', objnum)
    }

    this.workobj[objnum] = new DrawObjectGlyph(objnum)
    this.workobj[objnum].setPreview(true)
    this.work.objects.push(this.workobj[objnum]) // moved from finish path
    this.workobj[objnum].startPath(x, y, type, color, width, pressure)

    this.updateRenderArea(x, y)

    if (!this.redrawing) {
      this.isdirty = true
      this.objdirty = true
    }
  }

  public preStartPath(
    _time: OptTime | null,
    objnum: number,
    _curclient: OptClientNum | null,
    x: number,
    y: number,
    type: ToolType,
    color: ColorType,
    width: number,
    pressure: number
  ): void {
    if (this.preworkobj[objnum]) {
      // in case of lost messages
      console.log('lost case preview')
    }

    this.preworkobj[objnum] = new DrawObjectGlyph(objnum)
    this.preworkobj[objnum].startPath(x, y, type, color, width, pressure)

    this.isdirty = true
    this.objdirty = true
  }

  public addToPath(
    _time: OptTime,
    objid: number,
    _curclient: OptClientNum,
    x: number,
    y: number,
    pressure: number
  ): void {
    if (this.workobj[objid]) {
      // TODO handle objid
      this.workobj[objid].addToPath(x, y, pressure)

      //  console.log('addtopath rs', x, y, pressure)

      if (!this.redrawing && !this.preworkobj[objid]) {
        this.isdirty = true
      }

      this.updateRenderArea(x, y)
    }
    // console.log("addToPath",time,curclient,x,y,x*this.props.bbwidth,y*this.props.bbwidth);
  }

  public preAddToPath(
    _time: OptTime | null,
    objid: number,
    _curclient: OptClientNum | null,
    x: number,
    y: number,
    pressure: number
  ): void {
    if (this.preworkobj[objid]) {
      // TODO handle objid
      this.preworkobj[objid].addToPath(x, y, pressure)

      // console.log('preaddtopath rs', x, y, pressure)
      const now = Date.now()

      this.isdirty = true
      if (now - this.lastrpd > 200) {
        // this is quite expensive, do not do this during a redraw, but this is never a redraw
        this.lastrpd = now
        const tb = this.toolbox()
        if (tb)
          tb.reportDrawPos(
            x,
            y - this.state.curscrollpos - this.state.scrolloffset
          )
        if (this.props.reportDrawPosCB)
          this.props.reportDrawPosCB(
            x,
            (y - this.state.curscrollpos - this.state.scrolloffset) /
              this.scrollheight()
          )
      }
    }
  }

  public finishPath(
    _time: OptTime,
    objid: number,
    _curclient: OptClientNum
  ): void {
    if (this.workobj[objid]) {
      this.workobj[objid].finishPath()
      this.workobj[objid].setPreview(false)
      delete this.workobj[objid]
      delete this.preworkobj[objid] // also remove preview

      if (!this.redrawing) {
        this.isdirty = true
      }
    }
  }

  public preFinishPath(
    _time: OptTime | null,
    objid: number,
    _curclient: OptClientNum | null
  ): void {
    if (this.preworkobj[objid]) {
      this.preworkobj[objid].finishPath()

      if (!this.redrawing) {
        this.isdirty = true
      }
    }
  }

  public deleteObject(
    _time: OptTime,
    objnum: number,
    _curclient: OptClientNum,
    _storagenum: DrawContainerId | null | undefined
  ): void {
    // not very efficient, if multiple deleteObjects are present
    // optimize later?
    this.work.objects = this.work.objects.filter((el) => el.objid !== objnum)
    delete this.preworkobj[objnum] // also remove preview

    if (!this.redrawing) {
      this.isdirty = true
      this.objdirty = true
    }
  }

  public moveObject(
    _time: OptTime,
    objnum: number,
    _curclient: OptClientNum,
    x: number,
    y: number
  ): void {
    if (!this.work.objects) return
    this.work.objects.forEach((el) => {
      if (el.objid === objnum) {
        el.moveObject(x, y)
      }
    })

    if (!this.redrawing) {
      this.isdirty = true
      this.objdirty = true
    }
  }

  public startApp(
    _time: OptTime,
    x: number,
    y: number,
    width: number,
    height: number,
    id: string,
    sha: string,
    appid: string
  ): void {
    // if (!this.redrawing) {
    this.isdirtyapp = true
    // }
    this.appon = true
    this.appdeactivated = false
    this.apppos = { x, y, width, height }
    this.appids = {
      id,
      sha,
      appid
    }
    this.pendingStateUpdates = []
  }

  public closeApp(_time: OptTime): void {
    this.isdirtyapp = true
    this.appon = false
    this.appdeactivated = false
    this.apppos = undefined
    this.appids = undefined
    this.pendingStateUpdates = []
  }

  public moveApp(
    _time: OptTime,
    x: number,
    y: number,
    width: number,
    height: number,
    deactivate: boolean
  ): void {
    this.apppos = { x, y, width, height }
    this.appdeactivated = deactivate
    this.isdirtyapp = true
  }

  public dataApp(_time: OptTime, buffer: Uint8Array | ArrayBuffer): void {
    if (!this.isdirtyapp) {
      this.appDataReceiver?.receiveData?.(buffer, false)
    } else {
      this.pendingStateUpdates.push(buffer)
    }
  }

  public scrollBoard(
    _time: OptTime,
    clientnum: ClientType,
    x: number,
    y: number
  ): void {
    if (this.myclientnum && clientnum === this.myclientnum) return // only scrolls from other people
    if (x !== 0) {
      // implement
    }

    if (y !== 0) {
      let newpos = y
      if (newpos < 0) newpos = 0
      this.setState({ curscrollpos: newpos })
      if (this.props.scrollposListener) this.props.scrollposListener(newpos)
    }
    if (x !== 0 || y !== 0 || this.forceredraw) {
      this.checkRedraw()
    }
  }

  public preScrollBoard(
    _time: OptTime | null,
    clientnum: ClientType,
    x: number,
    y: number
  ): void {
    if (x !== 0) {
      // implement
    }

    if (y !== 0) {
      this.myclientnum = clientnum
      let newpos = y
      if (newpos < 0) newpos = 0
      this.setState({ curscrollpos: newpos })
      if (this.props.scrollposListener) this.props.scrollposListener(newpos)
    }
    if (x !== 0 || y !== 0 || this.forceredraw) {
      this.checkRedraw()
    }
  }

  public calcCurpos(curscrollpos?: number): number {
    if (this.props.pageoffsetabsolute) return this.props.pageoffset ?? 0
    let pageoffset = 0
    if (this.props.pageoffset) pageoffset = this.props.pageoffset
    return (
      (curscrollpos || this.state.curscrollpos) +
      pageoffset +
      this.state.scrolloffset
    )
  }

  private checkRedraw(): void {
    if (!this.collection) {
      if (this.forceredraw) this.doRedraw()
      return
    }
    if (
      this.collection.suggestRedraw(
        this.rendermin,
        this.rendermax,
        this.calcCurpos(),
        this.calcCurpos() + this.scrollheight()
      ) ||
      this.forceredraw
    ) {
      this.doRedraw()
    }
  }

  public doRedraw(): void {
    this.forceredraw = false
    if (!this.collection) {
      console.error('Blackboard.doRedraw: collection is not initialized')
      return
    }
    this.rendermin = this.rendermax =
      this.state.curscrollpos + this.state.scrolloffset
    // this.clear();
    this.work.objects = []
    this.setState({ objects: [], pathstarted: false, redrawing: true })
    console.log('Redraw!')
    this.redrawing = true // not to be confused with the state
    this.collection.redrawTo(
      this,
      this.calcCurpos() - 1.5,
      this.calcCurpos() + this.scrollheight() + 1.5
    )
    this.redrawing = false
    this.setState({ redrawing: false, objects: [...this.work.objects] })

    console.log('redraw done')
  }

  public getCurScrollPos(): number {
    return this.state.curscrollpos
  }

  private replaceData(
    data: ReloadBoardPayload,
    callback?: (cs: BlackboardCommandState) => void
  ): void {
    if (!this.collection) {
      console.error('Blackboard.replaceData: collection is not initialized')
      return
    }
    if (data.data && data.number !== undefined) {
      const containerId: ContainerId =
        data.number === 'command' || data.number === 'jupyter'
          ? data.number
          : Number(data.number)
      const buffer: ArrayBuffer =
        data.data instanceof ArrayBuffer
          ? data.data
          : new Uint8Array(data.data).slice().buffer
      this.collection.replaceStoredData(containerId, buffer) // also do this only if the container is non empty
      console.log('replace data', data.number /* , data */)
      if (
        data.number === 'command' &&
        this.collection.commandcontainer instanceof MemContainer
      ) {
        const cs = this.collection.commandcontainer.getCurCommandState()
        if (callback) callback(cs) // calls the outgoing dispatcher
        if (
          typeof cs.scrollx === 'number' &&
          typeof cs.scrolly === 'number' &&
          (cs.scrollx !== 0 || cs.scrolly !== 0)
        )
          this.scrollBoard(cs.time, 'data', cs.scrollx, cs.scrolly)
      }
    }
    const containerNum =
      typeof data.number === 'number' ? data.number : Number(data.number)
    if (Number.isFinite(containerNum)) {
      this.rendermin = Math.min(containerNum, this.rendermin)
      this.rendermax = Math.max(containerNum + 1, this.rendermax)
    }
    if (data.last) {
      this.rendermin = this.rendermax =
        this.state.curscrollpos + this.state.scrolloffset
      // this.clear();

      this.work.objects = [] // clear them
      this.setState(() => ({
        objects: [...this.work.objects],
        pathstarted: false
      })) // flushForRedraw
      this.setState({ redrawing: true })
      this.redrawing = true // not to be confused with the state
      this.collection.redrawTo(
        this,
        this.calcCurpos() - 1.5,
        this.calcCurpos() + this.scrollheight() + 1.5
      )
      this.collection.reparseJupyter(this) // get appstate
      this.redrawing = false // not to be confused with the state
      let ipynb: BlackboardIpynbInfo | undefined
      if (this.appon && this.appids) {
        const key = this.appids.sha + ':' + this.appids.id
        ipynb = this.ipynbs[key]
      }
      this.setState({
        redrawing: false,
        objects: [...this.work.objects],
        /* appstuff */
        appon: this.appon,
        appdeactivated: this.appdeactivated,
        apppos: this.apppos,
        appids: this.appids,
        appipynb: ipynb
      })
      console.log('Redraw! replace Data')
    }
  }

  public receivePictInfo(data: BlackboardPictureInfo): void {
    this.pictures[data.uuid] = data
  }

  public receiveIpynbInfo(data: BlackboardIpynbIncoming): void {
    // console.log('receiveIpynbInfo', data)
    const {
      name,
      filename,
      note,
      id,
      mimetype,
      sha,
      url,
      appletMaster,
      applets
    } = data
    this.ipynbs[sha + ':' + id] = {
      name,
      filename,
      note,
      id,
      mimetype,
      sha,
      url,
      applets
    }
    this.isdirtyapp = true
    if (typeof appletMaster !== 'undefined') this.setState({ appletMaster })
  }

  private switchAppMaster(data: { appletMaster?: boolean }): void {
    const { appletMaster } = data
    if (typeof appletMaster !== 'undefined') this.setState({ appletMaster })
  }

  public receiveBgpdfInfo(data: BlackboardBgPdfInfo): void {
    if (data.none) this.setState({ bgpdf: null })
    else if (data.url) this.setState({ bgpdf: data.url })
  }

  private receiveFoG(data: BlackboardFoGData): void {
    if (data.clientid === this.clientid) return
    let fogpos: SpotlightPosition | false = false
    if (typeof data.x === 'number' && typeof data.y === 'number') {
      fogpos = { x: data.x, y: data.y }
    }
    if (this.spotlight.current) this.spotlight.current.setFogpos(fogpos)
  }

  public preReceiveFoG(data: BlackboardFoGData): void {
    if (data.clientid) this.clientid = data.clientid
    let fogpos: SpotlightPosition | false = false
    if (typeof data.x === 'number' && typeof data.y === 'number') {
      fogpos = { x: data.x, y: data.y }
    }
    if (this.spotlight.current) this.spotlight.current.setFogpos(fogpos)
  }

  public setcursor(args: BlackboardCursor): void {
    if (args.mode === 'drawing') {
      const svgscale = 2000
      this.setState({
        cursor: {
          mode: 'drawing',
          size: Math.max(args.size, (4 * svgscale) / this.props.bbwidth),
          color: args.color,
          alpha: args.alpha
        }
      })
    } else if (args.mode === 'picture') {
      this.setState({
        cursor: { mode: 'picture' }
      })
    } else if (args.mode === 'laserpointer') {
      this.setState({
        cursor: { mode: 'laserpointer' }
      })
    } else if (args.mode === 'menu') {
      this.setState({
        cursor: { mode: 'menu' }
      })
    } else if (args.mode === 'magic') {
      this.setState({
        cursor: { mode: 'magic' }
      })
    } else if (args.mode === 'normal') {
      this.setState({
        cursor: { mode: 'normal' }
      })
    }
  }

  private cursor(): string {
    if (!this.state.cursor) return 'auto'
    if (this.state.cursor.mode === 'laserpointer') return 'none'
    if (this.state.cursor.mode === 'picture') return 'crosshair'
    if (this.state.cursor.mode === 'magic') {
      return 'crosshair'
    }
    if (this.state.cursor.mode !== 'drawing') return 'auto'
    const svgscale = 2000
    const circleradius =
      (this.state.cursor.size * 0.5 * this.props.bbwidth) / svgscale
    let color = this.state.cursor.color

    if (typeof color === 'string') color = color.replace('#', '%23')

    let alpha = 1.0
    if (this.state.cursor.alpha) alpha = this.state.cursor.alpha

    const vw = 2.1 * circleradius
    const vh = 2.1 * circleradius
    const vbx1 = -1.05 * circleradius
    const vby1 = -1.05 * circleradius
    return `url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" version="1.1" width="${vw}" height="${vh}" viewBox="${vbx1} ${vby1} ${vw} ${vh}"><circle cx="0" cy="0" r="${circleradius}" style="fill:${color};fill-opacity:${alpha};stroke:black"/></svg>') ${circleradius} ${circleradius}, crosshair`
  }

  private renderObjectsWithCache(el: DrawObject): React.ReactElement {
    return this.renderObjects(true, el)
  }

  private renderObjectsWithoutCache(el: DrawObject): React.ReactElement {
    return this.renderObjects(false, el)
  }

  private renderObjects(usecache: boolean, el: DrawObject): React.ReactElement {
    let zindex = el.getPreview() ? 10 : 50
    if (this.props.zOffset) zindex += this.props.zOffset
    const key = el.objid
    let rendercache = el.getRenderCache(key)
    if (!rendercache || !usecache) {
      if (el instanceof DrawObjectGlyph) {
        rendercache = (
          <SVGWriting2
            glyph={el}
            key={key}
            backcolor={this.props.backcolor}
            pixelwidth={this.props.bbwidth}
            zIndex={zindex}
            predraw={el.getPreview()}
          ></SVGWriting2>
        )
      } else if (el instanceof DrawObjectPicture) {
        let ox = 0
        let oy = 0
        if (el.preshift) {
          ox = el.preshift.x
          oy = el.preshift.y
        }
        rendercache = (
          <ImageHelper
            selected={el.isSelected()}
            x={(el.posx + ox) * this.props.bbwidth}
            y={(el.posy + oy) * this.props.bbwidth}
            zIndex={zindex}
            width={el.width * this.props.bbwidth}
            height={el.height * this.props.bbwidth}
            url={el.url}
            urlthumb={el.urlthumb}
            uuid={el.uuid}
            key={key}
          ></ImageHelper>
        )
      } else if (el instanceof DrawObjectForm && el.formtype !== '') {
        let ox = 0
        let oy = 0
        if (el.preshift) {
          ox = el.preshift.x
          oy = el.preshift.y
        }
        rendercache = (
          <FormHelper
            selected={el.isSelected()}
            x={(el.posx + ox) * this.props.bbwidth}
            y={(el.posy + oy) * this.props.bbwidth}
            zIndex={zindex}
            width={el.width * this.props.bbwidth}
            height={el.height * this.props.bbwidth}
            type={el.formtype}
            bColor={el.bColor}
            fColor={el.fColor}
            lw={el.lw * this.props.bbwidth}
            key={key}
          ></FormHelper>
        )
      } else {
        console.log('unknown drawing', el)
        rendercache = <React.Fragment key={key}></React.Fragment>
      }
      el.setRenderCache(key, rendercache)
    }
    return rendercache
  }

  private renderFilter(el: DrawObject): boolean {
    return !(el.objid in this.preworkobj)
  }

  public render(): React.JSX.Element {
    let zoffset = 0
    if (this.props.zOffset) zoffset += this.props.zOffset
    let cursor = 'auto'
    if (this.props.isnotepad) cursor = this.cursor()
    let usecache = true
    if (
      this.lastrenderprops.bbwidth !== this.props.bbwidth ||
      this.lastrenderprops.backcolor !== this.props.backcolor
    ) {
      usecache = false
    }
    this.lastrenderprops = {
      bbwidth: this.props.bbwidth,
      backcolor: this.props.backcolor
    }

    const written = this.state.objects
      .filter(this.renderFilter)
      .map(
        usecache ? this.renderObjectsWithCache : this.renderObjectsWithoutCache
      )

    const pwobj: React.ReactElement[] = []
    for (const prop in this.preworkobj) {
      const glyph = this.preworkobj[prop]
      const key = 'pre' + prop
      let rendercache = glyph.getRenderCache(glyph.objid)
      if (!rendercache || !usecache) {
        rendercache = (
          <SVGWriting2
            glyph={glyph}
            backcolor={this.props.backcolor}
            pixelwidth={this.props.bbwidth}
            zIndex={50 + zoffset}
            preview={true}
            key={key}
          />
        )
        glyph.setRenderCache(glyph.objid, rendercache)
      }
      pwobj.push(rendercache)
    }

    const top = -this.calcCurpos() * this.props.bbwidth + 'px'
    const stylespan: React.CSSProperties = {
      position: 'absolute',
      left: 0.0 * this.props.bbwidth + 'px',
      top
    }

    const ystart = this.calcCurpos()
    const yend = this.calcCurpos() + this.scrollheight()
    return (
      <div
        className={this.props.backclass}
        style={{
          width: '100%',
          height: '100%',
          position: 'absolute',
          left: '0px',
          top: '0px',
          cursor,
          overscrollBehavior: 'none',
          touchAction: 'none',
          userSelect: 'none',
          WebkitUserSelect: 'none',
          backgroundPosition: '0px ' + top
        }}
        onWheel={(event) => {
          if (this.props.reportScroll) {
            this.props.reportScroll(event.deltaY / this.props.bbwidth)
          }
        }}
      >
        {this.state.bgpdf && (
          <BackgroundPDF
            url={this.state.bgpdf}
            ystart={ystart}
            yend={yend}
            bbwidth={this.props.bbwidth}
            zIndex={9 + zoffset}
          >
            {' '}
          </BackgroundPDF>
        )}
        {!this.state.redrawing && (
          <span style={stylespan}>
            {written}
            {pwobj}
            {this.props.addformpict?.kind === 'picture' && (
              <ImageHelper
                x={this.props.addformpict.posx * this.props.bbwidth}
                y={this.props.addformpict.posy * this.props.bbwidth}
                zIndex={50 + zoffset}
                width={this.props.addformpict.width * this.props.bbwidth}
                height={
                  this.props.addformpict.height !== undefined
                    ? this.props.addformpict.height * this.props.bbwidth
                    : undefined
                }
                url={this.props.addformpict.url}
                urlthumb={this.props.addformpict.urlthumb}
                uuid={this.props.addformpict.uuid}
                ref={this.addpictobj}
              ></ImageHelper>
            )}
            {this.props.addformpict?.kind === 'form' && (
              <FormHelper
                x={this.props.addformpict.posx * this.props.bbwidth}
                y={this.props.addformpict.posy * this.props.bbwidth}
                zIndex={50 + zoffset}
                width={this.props.addformpict.width * this.props.bbwidth}
                height={this.props.addformpict.height * this.props.bbwidth}
                type={this.props.addformpict.formType}
                bColor={ToRGBANumber(this.props.addformpict.bColor)}
                fColor={ToRGBANumber(this.props.addformpict.fColor)}
                lw={this.props.addformpict.lw}
                ref={this.addformobj}
                helplines={true}
              ></FormHelper>
            )}
            {this.magicobject &&
              this.magicobject.getRenderObject({
                zIndex: 51 + zoffset /* z Index */,
                pixelwidth: this.props.bbwidth
              })}

            <SVGSpotlight
              ref={this.spotlight}
              bbwidth={this.props.bbwidth}
              zIndex={152 + zoffset}
            ></SVGSpotlight>
            {this.state.appon && this.state.apppos && (
              <JupyterHublet
                pos={this.state.apppos}
                scrollpos={this.state.curscrollpos + this.state.scrolloffset}
                scrollheight={this.scrollheight()}
                deactivated={this.state.appdeactivated}
                isnotepad={this.props.isnotepad}
                bbwidth={this.props.bbwidth}
                zIndex={151 + zoffset}
                appids={this.state.appids}
                ipynb={this.state.appipynb}
                master={this.state.appletMaster}
                laserPointerOn={this.state.cursor?.mode === 'laserpointer'}
                makeAppletMaster={this.props.makeAppletMaster}
                screenShotSaver={this.props.screenShotSaver}
                closeApp={this.props.closeApp}
                submitAppPosition={(
                  x: number,
                  y: number,
                  width: number,
                  height: number,
                  deactivated: boolean
                ) => {
                  this.props.submitAppPosition?.(
                    x,
                    y,
                    width,
                    height,
                    deactivated
                  )
                  this.setState({
                    appdeactivated: deactivated,
                    apppos: { x, y, width, height }
                  })
                }}
                submitStateUpdate={(update: Uint8Array | ArrayBuffer) => {
                  if (this.state.appletMaster) {
                    this.props.submitStateUpdate?.(update)
                  }
                }}
                setStateReceiver={(receiver: BlackboardAppDataReceiver) => {
                  this.appDataReceiver = receiver
                }}
                addPicture={this.props.addNewPicture}
              />
            )}
          </span>
        )}
      </div>
    )
  }
}
