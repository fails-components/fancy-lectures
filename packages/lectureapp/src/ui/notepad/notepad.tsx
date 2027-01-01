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

import React, { Component, Fragment } from 'react'
import {
  Blackboard,
  BlackboardNotepad,
  type BlackboardBgPdfInfo,
  type BlackboardCommandState,
  type BlackboardNotepadHostScreen,
  type BlackboardPictureInfo,
  type BlackboardScreenShotOptions,
  type BlackboardScreenShotResult,
  type BlackboardStorage
} from '../blackboard/index.ts'
import {
  ToolBox,
  UtilBox,
  CopyDeleteBox,
  type CopyDeleteBoxNotepad,
  type NoteTools,
  type NoteToolsNotepad,
  type ToolBoxMainState,
  type ToolBoxNotepad,
  type ToolBoxUpdateSizesOptions,
  type UtilBoxNotepad
} from '../toolbox/index.ts'
import {
  Dispatcher,
  RedrawCollection,
  MemContainer,
  NetworkSink,
  NetworkSource,
  DummySink,
  type ClientType,
  type ContainerId,
  type NetCommands,
  type OptTime,
  type ScrollSink as DataScrollSink,
  type Sink
} from '@fails-components/data'
import { DBManager, type StoredLecture } from './dbmanager.ts'
import type { InformIdentitiesPayload } from '../../socket/interface.ts'
import type { BlackboardToSocketMessage } from '../../socket/protocol.ts'

export interface NoteScreenBaseUpdateSizesOptions extends ToolBoxUpdateSizesOptions {
  scrollheight?: number
}

export interface NoteScreenBaseCommonProps {
  width?: React.CSSProperties['width']
  height?: React.CSSProperties['height']
  hidden?: boolean
  backgroundcolor: string
  backclass?: string
  bbchannel: MessagePort
  noteref?: (ref: NoteScreenBase) => void
  updateSizes: (options: NoteScreenBaseUpdateSizesOptions) => void
  showscreennumber?: boolean
  screennumber?: number
  screennumbercolor?: string
  experimental?: boolean
  features?: string[]
  reportDrawPosCB?: (x: number, y: number) => void
  drawActivityMonitor?: () => void
  informDraw?: () => void
}

export interface NoteScreenBaseNotepadProps extends NoteScreenBaseCommonProps {
  isnotepad: true
  mainstate: ToolBoxMainState
  identobj: InformIdentitiesPayload
  startpoll: () => void | Promise<void>
  toggleFullscreen: (
    event: React.MouseEvent<HTMLButtonElement>
  ) => void | Promise<void>
  sendChatMessage: (options: { chattext: string }) => void | Promise<boolean>
  arrangebuttoncallback: () => void
  pictbuttoncallback: () => void
  ipynbbuttoncallback: () => void
  startUpAVBroadcast?: () => void
  makeAppletMaster?: () => void
  screenShotSaver?: (
    options: BlackboardScreenShotOptions
  ) => Promise<BlackboardScreenShotResult>
  dataProcessingAgreementURL?: string
  dataProcessingAgreementLabel?: string
  imprintURL?: string
  imprintLabel?: string
}

export interface NoteScreenBaseScreenProps extends NoteScreenBaseCommonProps {
  isnotepad?: false
  notesmode?: boolean
  notetools?: React.RefObject<NoteTools | null>
  pageoffset?: number
  pageoffsetabsolute?: boolean
  lectdetail?: StoredLecture | null
  reportScroll?: (delta: number) => void
}

export type NoteScreenBaseProps =
  NoteScreenBaseNotepadProps | NoteScreenBaseScreenProps

export interface NoteScreenBaseState {
  bbwidth: number
  bbheight: number
  devicePixelRatio: number
  localstorage?: StorageHandler
}

class ScrollSink extends DummySink {
  private readonly destsink: DataScrollSink

  public constructor(destsink: DataScrollSink) {
    super()
    this.destsink = destsink
  }

  public override scrollBoard(
    time: OptTime,
    clientnum: ClientType,
    x: number,
    y: number
  ): void {
    this.destsink.scrollBoard(time, clientnum, x, y)
  }
}

class StorageHandler implements BlackboardStorage {
  public readonly incomdispatcher: Dispatcher<Sink>
  public readonly collection: RedrawCollection
  public networkreceive?: NetworkSource
  private scrollsink?: ScrollSink

  public constructor() {
    this.incomdispatcher = new Dispatcher<Sink>()
    this.collection = new RedrawCollection(function (id, data) {
      return new MemContainer(id, data)
    }, {})
    this.incomdispatcher.addSink(this.collection)
  }

  public addNetworkSupport(): void {
    this.networkreceive = new NetworkSource(this.incomdispatcher)
  }

  public setScrollSink(destsink: DataScrollSink): void {
    if (this.scrollsink) return
    this.scrollsink = new ScrollSink(destsink)
    this.incomdispatcher.addSink(this.scrollsink)
  }
}

export class NoteScreenBase
  extends Component<NoteScreenBaseProps, NoteScreenBaseState>
  implements BlackboardNotepadHostScreen, CopyDeleteBoxNotepad, NoteToolsNotepad
{
  private readonly blackboardScreenRef: React.RefObject<Blackboard | null>
  private readonly blackboardNotepadRef: React.RefObject<BlackboardNotepad | null>
  private readonly notepadToolHost: ToolBoxNotepad & UtilBoxNotepad
  public readonly blackboardnotes: React.RefObject<BlackboardNotepad | null>
  public readonly toolbox: React.RefObject<ToolBox | null>
  public readonly confirmbox: React.RefObject<UtilBox | null>
  public readonly originbox: React.RefObject<UtilBox | null>
  public readonly copydeletebox: React.RefObject<CopyDeleteBox | null>

  private readonly storage: StorageHandler
  private localstorage?: StorageHandler
  private lectdetail?: StoredLecture | null
  private readonly outgodispatcher: Dispatcher<Sink>
  private readonly networksender: NetworkSink
  private resizeeventlistener?: (event: UIEvent) => void
  private notesautosaver?: ReturnType<typeof setInterval>

  public constructor(props: NoteScreenBaseProps) {
    super(props)
    // console.log('myprops', props)

    // this.animate=this.animate.bind(this);
    this.onKeyDown = this.onKeyDown.bind(this)

    this.blackboardScreenRef = React.createRef<Blackboard | null>()
    this.blackboardNotepadRef = React.createRef<BlackboardNotepad | null>()
    this.notepadToolHost = { blackboard: this.blackboardNotepadRef }
    this.blackboardnotes = React.createRef<BlackboardNotepad | null>()
    this.toolbox = React.createRef<ToolBox | null>()
    this.confirmbox = React.createRef<UtilBox | null>()
    this.originbox = React.createRef<UtilBox | null>()
    this.copydeletebox = React.createRef<CopyDeleteBox | null>()

    this.storage = new StorageHandler()
    this.storage.addNetworkSupport()

    this.lectdetail = undefined // local copy to track changes

    if (!props.isnotepad && props.notesmode) {
      this.localstorage = new StorageHandler()
      this.storage.setScrollSink(this.localstorage.incomdispatcher)
    }

    this.state = {
      bbwidth: window.innerWidth,
      bbheight: window.innerHeight,
      devicePixelRatio: window.devicePixelRatio || 1.0,
      localstorage: this.localstorage
    }

    this.outgodispatcher = new Dispatcher<Sink>()

    this.networksender = new NetworkSink((data: NetCommands) => {
      const msg: BlackboardToSocketMessage = {
        command: 'drawcommand',
        data
      }
      this.props.bbchannel.postMessage(msg)
    })
    this.outgodispatcher.addSink(this.networksender)
  }

  public get blackboard(): React.RefObject<
    Blackboard | BlackboardNotepad | null
  > {
    return this.props.isnotepad
      ? this.blackboardNotepadRef
      : this.blackboardScreenRef
  }

  private addUpdateLocalStorage(): void {
    if (!this.props.isnotepad && this.props.notesmode) {
      if (!this.localstorage) {
        this.localstorage = new StorageHandler()
        this.storage.setScrollSink(this.localstorage.incomdispatcher)
        this.setState({ localstorage: this.localstorage })
      }
    }
  }

  private parseContainerId(board: string | number): ContainerId | undefined {
    if (board === 'command' || board === 'jupyter') return board
    if (typeof board === 'number') {
      return Number.isNaN(board) ? undefined : board
    }
    const parsed = Number(board)
    return Number.isNaN(parsed) ? undefined : parsed
  }

  private syncCommandStateToLocalStorage(): void {
    const cmdContainer = this.storage.collection.commandcontainer
    if (cmdContainer instanceof MemContainer) {
      const cs = cmdContainer.getCurCommandState()
      this.setCommandState(cs)
    }
  }

  private loadNotesFromLocalStorage(uuid: string): void {
    const dbman = DBManager.getDBManager()
    dbman
      .getBoards(uuid)
      .then((boards) => {
        if (!boards || !this.localstorage) return
        boards.forEach((board) => {
          const containerId = this.parseContainerId(board.board)
          if (containerId === undefined) {
            console.error(
              'Invalid board container id in local storage:',
              board.board
            )
            return
          }
          this.localstorage?.collection.replaceStoredData(
            containerId,
            board.boarddata
          )
        })
        this.syncCommandStateToLocalStorage()
        if (this.blackboardnotes.current)
          this.blackboardnotes.current.doRedraw()
      })
      .catch((error) => {
        console.log('Problem getNFLS', error)
      })
  }

  private autosaveNotes(): void {
    if (!this.lectdetail?.uuid || !this.localstorage) return
    const uuid = this.lectdetail.uuid
    const dbman = DBManager.getDBManager()
    const collection = this.localstorage.collection
    const containers = collection.containers
    const contdirty = collection.contdirty
    // iterate through all dirty containers and save them
    for (let cont = 0; cont < contdirty.length; cont++) {
      if (contdirty[cont]) {
        const container = containers[cont]
        if (!(container instanceof MemContainer)) {
          console.error('Unexpected non-MemContainer during autosave:', cont)
          continue
        }
        const data = container.getContainerData()

        dbman
          .addUpdateContainer(uuid, String(cont), data)
          .then(() => {
            collection.unDirty(cont)
            contdirty[cont] = false
          })
          .catch((error) => {
            console.log(
              'saving container: ',
              cont,
              'uuid: ',
              uuid,
              'failed: ',
              error
            )
          })
      }
    }
  }

  public componentDidMount(): void {
    console.log('Component mount notepad')

    this.resizeeventlistener = (event: UIEvent) => {
      const iwidth = window.innerWidth
      const iheight = window.innerHeight

      console.log('resize event!' + event + iwidth + ' ' + iheight)

      this.props.updateSizes({ scrollheight: iheight / iwidth })
      console.log('resize' /*, myself.bgtrick */, iheight / iwidth)

      console.log('device pixel ratio', window.devicePixelRatio)
      this.setState({
        bbwidth: iwidth,
        bbheight: iheight,
        devicePixelRatio: window.devicePixelRatio || 1
      })
    }

    window.addEventListener('resize', this.resizeeventlistener)
    window.addEventListener('keydown', this.onKeyDown, false)

    if (
      this.state.bbwidth !== window.innerWidth ||
      this.state.bbheight !== window.innerHeight
    ) {
      const iwidth = window.innerWidth
      const iheight = window.innerHeight
      console.log('resize mount' /*, myself.bgtrick */, iheight / iwidth)
      this.props.updateSizes({ scrollheight: iheight / iwidth })
      this.setState({
        bbwidth: window.innerWidth,
        bbheight: window.innerHeight,
        devicePixelRatio: window.devicePixelRatio || 1
      })
    }

    this.initNotepad()
    // requestAnimationFrame(this.animate);
  }

  public componentDidUpdate(prevProps: NoteScreenBaseProps): void {
    this.addUpdateLocalStorage()
    const prevNotesmode = !prevProps.isnotepad && Boolean(prevProps.notesmode)
    const curNotesmode = !this.props.isnotepad && Boolean(this.props.notesmode)

    if (curNotesmode !== prevNotesmode) {
      if (!curNotesmode && this.notesautosaver) {
        clearInterval(this.notesautosaver)
        delete this.notesautosaver
      }
    }

    if (!this.props.isnotepad && this.props.notesmode) {
      if (!this.notesautosaver) {
        this.notesautosaver = setInterval(() => {
          this.autosaveNotes()
        }, 10 * 1000)
      }
      if (this.props.lectdetail !== this.lectdetail) {
        const lectdetail = this.props.lectdetail
        if (lectdetail && lectdetail.uuid) {
          const dbman = DBManager.getDBManager()
          const { title, coursetitle, instructors } = lectdetail
          this.localstorage?.collection.clearContainers()
          dbman
            .addUpdateLecture(lectdetail.uuid, {
              uuid: lectdetail.uuid,
              title,
              coursetitle,
              instructors
            })
            .then(() => {
              this.loadNotesFromLocalStorage(lectdetail.uuid)
            })
            .catch((error) => {
              console.log('Problem db in componentDidUpdate', error)
            })
        }
        this.lectdetail = lectdetail
      } else {
        if (curNotesmode !== prevNotesmode) {
          this.syncCommandStateToLocalStorage()
          if (this.blackboardnotes.current)
            this.blackboardnotes.current.doRedraw()
        }
      }
    }
  }

  private initNotepad(): void {
    if (this.props.noteref) this.props.noteref(this)
  }

  public setScrollOffset(scrolloffset: number): void {
    if (this.blackboard.current)
      this.blackboard.current.setScrollOffset(scrolloffset)
    if (this.blackboardnotes.current)
      this.blackboardnotes.current.setScrollOffset(scrolloffset)
  }

  public componentWillUnmount(): void {
    console.log('shutdown notepad')
    //  this.stage.destroy();
    if (this.notesautosaver) {
      clearInterval(this.notesautosaver)
      delete this.notesautosaver
    }
    if (this.resizeeventlistener) {
      window.removeEventListener('resize', this.resizeeventlistener)
      delete this.resizeeventlistener
    }
    window.removeEventListener('keydown', this.onKeyDown, false)
  }

  public calcCurpos(): number {
    if (!this.props.isnotepad && this.blackboardScreenRef.current)
      return (
        (this.blackboardScreenRef.current.calcCurpos() / this.state.bbheight) *
        this.state.bbwidth
      )
    return 0
  }

  public setHasControl(hascntrl: boolean): void {
    console.log('sethascontrol', hascntrl)
    console.log('tbc', this.blackboard.current)
    if (this.props.isnotepad && this.blackboardNotepadRef.current)
      this.blackboardNotepadRef.current.setblocked(!hascntrl)
  }

  public reactivateToolBox(): void {
    console.log('reactivate Toolbox NSB', this.blackboard)
    if (this.blackboardNotepadRef.current)
      this.blackboardNotepadRef.current.reactivateToolBox()
  }

  public selectWrist(pos: number): void {
    if (this.props.isnotepad && this.blackboardNotepadRef.current)
      this.blackboardNotepadRef.current.saveConfig('touchWristPos', pos)
  }

  public arrangeButtonPressed(): void {
    if (this.props.isnotepad) this.props.arrangebuttoncallback()
  }

  public pictButtonPressed(): void {
    if (this.props.isnotepad) this.props.pictbuttoncallback()
  }

  public ipynbButtonPressed(): void {
    if (this.props.isnotepad) this.props.ipynbbuttoncallback()
  }

  public receivePictInfo(data: BlackboardPictureInfo): void {
    if (this.blackboard.current) this.blackboard.current.receivePictInfo(data)
  }

  public receiveBgpdfInfo(data: BlackboardBgPdfInfo): void {
    if (this.blackboard.current) this.blackboard.current.receiveBgpdfInfo(data)
  }

  public enterAddPictureMode(
    uuid: string,
    url: string,
    urlthumb?: string
  ): void {
    if (this.blackboardNotepadRef.current)
      this.blackboardNotepadRef.current.enterAddPictureMode(uuid, url, urlthumb)
  }

  public onAppStart(id: string, sha: string, appid: string): void {
    this.blackboardNotepadRef.current?.onAppStart(id, sha, appid)
  }

  private onKeyDown(key: KeyboardEvent): void {
    if (!this.blackboard.current) return
    switch (key.keyCode) {
      case 0x28: // arrowdown
        this.blackboardNotepadRef.current?.scrollboardKeys(0, 0.05)
        if (!this.props.isnotepad && this.props.reportScroll) {
          this.props.reportScroll(0.05)
        }
        // if (this.blackboardnotes.current.scrollboardKeys)
        //   this.blackboardnotes.current.scrollboardKeys(0, 0.05)
        break
      case 0x26: // arrowUp
        this.blackboardNotepadRef.current?.scrollboardKeys(0, -0.05)
        if (!this.props.isnotepad && this.props.reportScroll) {
          this.props.reportScroll(-0.05)
        }
        // if (this.blackboardnotes.current.scrollboardKeys)
        //   this.blackboardnotes.current.scrollboardKeys(0, -0.05)
        break
      default:
        break
    }
  }

  public getBlackboard(): Blackboard | BlackboardNotepad | undefined {
    return this.blackboard.current ?? undefined
  }

  public getEditBlackboard(): BlackboardNotepad | undefined {
    if (this.props.isnotepad) {
      return this.blackboardNotepadRef.current ?? undefined
    } else if (this.props.notesmode) {
      return this.blackboardnotes.current ?? undefined
    }
    return undefined
  }

  public getNoteTools(): ToolBox | NoteTools | undefined {
    if (this.props.isnotepad) {
      return this.toolbox.current ?? undefined
    } else if (this.props.notesmode) {
      return this.props.notetools?.current ?? undefined
    }
    return undefined
  }

  public setCommandState(cs: BlackboardCommandState): void {
    if (this.localstorage?.incomdispatcher) {
      if (
        typeof cs.scrollx === 'number' &&
        typeof cs.scrolly === 'number' &&
        (cs.scrollx !== 0 || cs.scrolly !== 0)
      ) {
        this.localstorage.incomdispatcher.scrollBoard(
          cs.time,
          'data',
          cs.scrollx,
          cs.scrolly
        )
      }

      this.localstorage.incomdispatcher.setTimeandScrollPos(
        cs.time,
        cs.scrollx,
        cs.scrolly
      )
    }
  }

  public render(): React.ReactNode {
    // console.log("pageoffset",this.props.pageoffset*this.state.bbheight/this.state.bbwidth, this.props.pageoffset,this.state.bbheight,this.state.bbwidth )
    // console.log("screennumbercolor", this.props.screennumbercolor);
    // console.log("tsw",this.state.width,this.state.height,this.blackboard);
    return (
      <div
        style={{
          width: this.props.width,
          height: this.props.height,
          overflow: 'hidden',
          position: 'relative',
          display: this.props.hidden ? 'none' : undefined
        }}
        onScroll={(event) => {
          // Fix, random scrolls initiated by Jupyter lite
          const el = event.currentTarget
          if (el.scrollTop !== 0) {
            console.log('scrollTop changed, resetting to 0')
            el.scrollTop = 0
          }
        }}
      >
        {this.props.showscreennumber && (
          <span
            style={{
              position: 'absolute',
              top: '2vw',
              left: '4vw',
              fontSize: '10vw',
              zIndex: 50,
              textShadow: '2px 2px 8px ' + this.props.screennumbercolor,
              color: this.props.screennumbercolor
            }}
          >
            {' '}
            {this.props.screennumber !== undefined
              ? this.props.screennumber + 1
              : '?'}{' '}
          </span>
        )}
        {!this.props.isnotepad ? (
          <Fragment>
            <Blackboard
              ref={this.blackboardScreenRef}
              storage={this.storage}
              experimental={this.props.experimental}
              backcolor={this.props.backgroundcolor}
              backclass={this.props.backclass}
              bbchannel={this.props.bbchannel}
              notepadscreen={this}
              bbwidth={this.state.bbwidth}
              bbheight={this.state.bbheight}
              reportDrawPosCB={this.props.reportDrawPosCB}
              pageoffset={
                this.props.pageoffset !== undefined
                  ? (this.props.pageoffset * this.state.bbheight) /
                    this.state.bbwidth
                  : undefined
              }
              pageoffsetabsolute={this.props.pageoffsetabsolute}
              drawActivityMonitor={this.props.drawActivityMonitor}
              reportScroll={!this.props.notesmode && this.props.reportScroll}
            ></Blackboard>
            {this.props.notesmode && (
              <BlackboardNotepad
                ref={this.blackboardnotes}
                storage={this.state.localstorage}
                experimental={this.props.experimental}
                outgoingsink={this.state.localstorage?.incomdispatcher}
                backcolor={this.props.backgroundcolor}
                backclass={''}
                notepadscreen={this}
                bbwidth={this.state.bbwidth}
                bbheight={this.state.bbheight}
                devicePixelRatio={this.state.devicePixelRatio}
                pageoffset={
                  this.props.pageoffset !== undefined
                    ? (this.props.pageoffset * this.state.bbheight) /
                      this.state.bbwidth
                    : undefined
                }
                pageoffsetabsolute={this.props.pageoffsetabsolute}
                notesmode={true}
                informDraw={this.props.informDraw}
                reportScroll={this.props.reportScroll}
              ></BlackboardNotepad>
            )}
          </Fragment>
        ) : (
          <BlackboardNotepad
            ref={this.blackboardNotepadRef}
            storage={this.storage}
            experimental={this.props.experimental}
            outgoingsink={this.outgodispatcher}
            backcolor={this.props.backgroundcolor}
            backclass={this.props.backclass}
            bbchannel={this.props.bbchannel}
            notepadscreen={this}
            bbwidth={this.state.bbwidth}
            bbheight={this.state.bbheight}
            reportDrawPosCB={this.props.reportDrawPosCB}
            devicePixelRatio={this.state.devicePixelRatio}
            informDraw={this.props.informDraw}
            makeAppletMaster={this.props.makeAppletMaster}
            screenShotSaver={this.props.screenShotSaver}
            drawActivityMonitor={this.props.drawActivityMonitor}
          ></BlackboardNotepad>
        )}
        {this.props.isnotepad && (
          <ToolBox
            ref={this.toolbox}
            bbwidth={this.state.bbwidth}
            bbheight={this.state.bbheight}
            devicePixelRatio={this.state.devicePixelRatio}
            notepad={this.notepadToolHost}
            startpoll={this.props.startpoll}
            updateSizes={this.props.updateSizes}
            toggleFullscreen={this.props.toggleFullscreen}
            mainstate={this.props.mainstate}
            identobj={this.props.identobj}
            experimental={this.props.experimental}
            features={this.props.features}
            startUpAVBroadcast={this.props.startUpAVBroadcast}
            sendChatMessage={this.props.sendChatMessage}
            dataProcessingAgreementURL={this.props.dataProcessingAgreementURL}
            dataProcessingAgreementLabel={
              this.props.dataProcessingAgreementLabel
            }
            imprintURL={this.props.imprintURL}
            imprintLabel={this.props.imprintLabel}
          />
        )}
        {this.props.isnotepad && (
          <UtilBox
            ref={this.confirmbox}
            bbwidth={this.state.bbwidth}
            bbheight={this.state.bbheight}
            notepad={this.notepadToolHost}
            utilbox={true}
            corner={'rightBottom'}
          />
        )}
        {this.props.isnotepad && (
          <UtilBox
            ref={this.originbox}
            bbwidth={this.state.bbwidth}
            bbheight={this.state.bbheight}
            notepad={this.notepadToolHost}
            corner={'leftTop'}
          />
        )}
        {(this.props.isnotepad || this.props.notesmode) && (
          <CopyDeleteBox
            ref={this.copydeletebox}
            bbwidth={this.state.bbwidth}
            bbheight={this.state.bbheight}
            notepad={this}
          />
        )}
      </div>
    )
  }
}
