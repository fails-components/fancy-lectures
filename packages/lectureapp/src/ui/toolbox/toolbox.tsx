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
import React, { Fragment } from 'react'
import failsLogo from '../logo/logo2.svg'
// eslint-disable-next-line import/extensions
import { Badge } from 'primereact/badge'
import failsLogoExp from '../logo/logo2exp.svg'
// eslint-disable-next-line import/extensions
import { Button, type ButtonProps } from 'primereact/button'
// eslint-disable-next-line import/extensions
import { OverlayPanel } from 'primereact/overlaypanel'
// eslint-disable-next-line import/extensions
import { ListBox } from 'primereact/listbox'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import {
  faEraser,
  faPen,
  faHighlighter,
  faArrowsAltV as faUpdown,
  faLongArrowAltDown as faArrowDownLong,
  faLongArrowAltUp as faArrowUpLong,
  faBars,
  faAdjust,
  faUndoAlt,
  faUser,
  faUserGroup
} from '@fortawesome/free-solid-svg-icons'
import {
  fiLaserpointer,
  fiPoll,
  fiEyeOff,
  fiEyeOn,
  fiArrangeScreens,
  fiPenBlocksTouch,
  fiPalmAreaDetection,
  fiWristPalmRejection,
  fiWristBottomRight,
  fiWristMiddleRight,
  fiWristTopRight,
  fiWristTopLeft,
  fiWristMiddleLeft,
  fiWristBottomLeft,
  fiMagicwand,
  fiTouchOn,
  fiTouchOff,
  fiBroadcastStart,
  fiStudent,
  fiFailsLogo,
  fiFormPictSubMenuIcon,
  fiAddPictIcon,
  fiAddLineIcon,
  fiAddRectangleIcon,
  fiAddEllipseIcon,
  fiAddCircleIcon,
  fiJupyterLiteIcon,
  fiStartActivityIcon
} from '../icons/icons.tsx'
import {
  ToolHandling,
  type ToolHandlingBlackboard,
  type ToolHandlingNotepad,
  type ToolHandlingProps,
  type ToolHandlingState
} from './toolhandling.tsx'
import { detectLatex, convertToLatex } from '../misc/latex.tsx'
// eslint-disable-next-line import/extensions
import { InputTextarea } from 'primereact/inputtextarea'
import type { InformIdentitiesPayload } from '../../socket/interface.ts'
import type { ClientIdentitySummary } from '../../socket/protocol.ts'

export interface ToolBoxBlackboard extends ToolHandlingBlackboard {
  getStartScrollboardTB: () => number | undefined
  scrollboardTB: (x: number, y: number, reference: number) => void
  arrangeButtonPressed: () => void
  pictButtonPressed: () => void
  ipynbButtonPressed: () => void
}

export interface ToolBoxNotepad extends ToolHandlingNotepad {
  blackboard?: React.RefObject<ToolBoxBlackboard | null>
}

export interface ToolBoxMainState {
  blackbackground: boolean
  casttoscreens: boolean
  bgpdf?: boolean
  showscreennumber?: boolean
}

export interface ToolBoxUpdateSizesOptions {
  blackbackground?: boolean
  casttoscreens?: boolean
}

export interface ToolBoxProps extends ToolHandlingProps {
  bbheight: number
  notepad?: ToolBoxNotepad
  mainstate: ToolBoxMainState
  identobj: InformIdentitiesPayload
  startpoll: () => void | Promise<void>
  updateSizes: (options: ToolBoxUpdateSizesOptions) => void
  toggleFullscreen: (
    event: React.MouseEvent<HTMLButtonElement>
  ) => void | Promise<void>
  startUpAVBroadcast?: () => void
  sendChatMessage: (options: { chattext: string }) => void | Promise<boolean>
  experimental?: boolean
  dataProcessingAgreementURL?: string
  dataProcessingAgreementLabel?: string
  imprintURL?: string
  imprintLabel?: string
}

export interface ToolBoxState extends ToolHandlingState {
  posy: number
  tbkey: string
  scrollmodeactiv: boolean
  chattext: string
  sendingChat?: boolean
}

export class ToolBox extends ToolHandling<ToolBoxProps, ToolBoxState> {
  private readonly tbx: number = 0.8 // constant toolbox pos
  private scrollboardreference: number = 0
  private scrolltoolposref: number = 0
  private scrollid: number = 0
  private lastscrolltime: number = 0
  private mousescrolly: number = 0
  private ossinfo: OverlayPanel | null = null
  private identinfo: OverlayPanel | null = null
  private chatop: OverlayPanel | null = null

  public constructor(props: ToolBoxProps) {
    super(props)

    const initialState = {} as ToolBoxState
    initialState.posy = 0.1
    initialState.tbkey = 'tb0'
    initialState.scrollmodeactiv = false
    initialState.chattext = ''
    this.setStateDefaults(initialState)
    this.state = initialState

    this.divheight = 32
    this.divwidth = 32

    this.scrollPointerdown = this.scrollPointerdown.bind(this)
    this.scrollPointerup = this.scrollPointerup.bind(this)
    this.scrollPointermove = this.scrollPointermove.bind(this)
    this.sendChatMessage = this.sendChatMessage.bind(this)
  }

  protected blackboard(): ToolBoxBlackboard | undefined {
    if (this.props.notepad && this.props.notepad.blackboard)
      return this.props.notepad.blackboard.current ?? undefined
    return undefined
  }

  protected scrollheight(): number {
    return this.props.bbheight / this.props.bbwidth
  }

  private scrollboardSetReference(): void {
    const scrollref = this.blackboard()?.getStartScrollboardTB() ?? 0
    this.scrollboardreference = scrollref
    this.scrolltoolposref = this.state.posy
  }

  private scrollboard(scrollx: number, scrolly: number): void {
    const scrollheight = this.scrollheight()
    const marginbottom = this.marginbottom()
    const bottom = scrollheight - marginbottom
    let newposy = this.scrolltoolposref - scrolly / this.props.bbwidth // well we have to check if it will be relocated
    if (newposy > bottom || newposy < 0.1 * scrollheight)
      newposy = 0.5 * scrollheight
    this.setState({ posy: newposy })
    this.blackboard()?.scrollboardTB(
      scrollx / this.props.bbwidth,
      scrolly / this.props.bbwidth,
      this.scrollboardreference
    )
  }

  private marginbottom(): number {
    const scrollheight = this.scrollheight()
    return Math.max(
      this.divheight / this.props.bbwidth + 0.05 * scrollheight,
      0.1 * scrollheight
    )
  }

  public reportDrawPos(x?: number, y?: number): void {
    if (x && y) {
      if (
        this.lastrdpy !== undefined &&
        this.lastrdpx !== undefined &&
        Math.abs(this.lastrdpy - y) < 0.02 &&
        Math.abs(this.lastrdpx - x) < 0.02
      )
        return
    }

    if (x) this.lastrdpx = x
    else x = this.lastrdpx

    if (y) {
      this.lastrdpy = y
    } else y = this.lastrdpy

    if (!y) this.lastrdpy = y = this.state.posy
    if (!x) this.lastrdpx = x = 0

    // ok the idea as as follows, if drawing is close, the toolbox is in an circle around the drawing
    const circlerad = 0.1 // 0.2
    const circleradw = circlerad + (1.1 * this.divwidth) / this.props.bbwidth
    const circleradh = circlerad + (1.1 * this.divheight) / this.props.bbwidth

    // now we try to figure out if the circle and the line are intersecting
    const d = this.tbx - x

    const scrollheight = this.scrollheight()

    const marginbottom = this.marginbottom()

    const bottom = scrollheight - marginbottom

    this.setState((state) => {
      let finaly = 0
      let tbkey = state.tbkey
      if (d * d > circleradw * circleradw) {
        // no intersection
        finaly = Math.max(Math.min(bottom, y), 0.1 * scrollheight)
      } else {
        const finaly1 =
          y +
          (Math.sqrt(circleradw * circleradw - d * d) * circleradh) / circleradw
        const finaly2 =
          y -
          (Math.sqrt(circleradw * circleradw - d * d) * circleradh) / circleradw
        let ofinaly

        if (Math.abs(finaly1 - state.posy) < Math.abs(finaly2 - state.posy)) {
          finaly = finaly1
          ofinaly = finaly2
        } else {
          finaly = finaly2
          ofinaly = finaly1
        }

        if (finaly < 0.1 * scrollheight || finaly > bottom) {
          // in this case take the otherone

          // ok we move outside, jump
          finaly = ofinaly

          // ok we have to fix if still outside
          if (finaly < 0.1 * scrollheight || finaly > bottom) {
            finaly = Math.max(Math.min(bottom, finaly), 0.1 * scrollheight)
          }
        }
      }
      const beamborder = -0.6 * (this.divwidth / this.props.bbwidth) + this.tbx
      if (
        ((finaly < y && state.posy > y) || (finaly > y && state.posy < y)) &&
        x > beamborder
      ) {
        // Beam if you cross writing
        tbkey = 'tb' + (Number(tbkey.substring(2)) + 1)
      }
      return { posy: finaly, tbkey }
    })
  }

  private arrangeButtonPressed(): void {
    this.blackboard()?.arrangeButtonPressed()
    this.setState({ activated: false })
  }

  private pictButtonPressed(): void {
    this.addRemoveSecondToolGuardian(false)
    const blackboard = this.blackboard()
    if (blackboard) {
      blackboard.pictButtonPressed()
      this.setState({ activated: false })
    }
  }

  private ipynbButtonPressed(): void {
    this.blackboard()?.ipynbButtonPressed()
  }

  public reactivate(): void {
    console.log('reactivate toolbox')
    this.addRemoveSecondToolGuardian(true)
    this.setState({
      activated: true,
      selectedButtonid: this.lasttool,
      secondtoolstep: 0,
      thirdtoolstep: 0
    })
  }

  public deactivate(): void {
    console.log('deactivate toolbox')
    this.setState({ activated: false })
  }

  private scrollPointerdown(
    event: React.PointerEvent<HTMLButtonElement>
  ): void {
    // if (this.scrollmodeactiv && this.scrollid !== event.pointerId) return

    event.currentTarget.setPointerCapture(event.pointerId)
    this.setState({
      scrollmodeactiv: true
    })
    this.scrollboardSetReference()
    this.scrollmodeactiv = true
    this.scrollid = event.pointerId
    this.lastscrolltime = Date.now() - 50
    this.mousescrolly = event.clientY
  }

  private scrollPointermove(
    event: React.PointerEvent<HTMLButtonElement>
  ): void {
    // by pass for better smoothness
    const now = Date.now()
    if (
      this.scrollmodeactiv &&
      this.scrollid === event.pointerId &&
      now - this.lastscrolltime > 16
    ) {
      this.scrollboard(0, -event.clientY + this.mousescrolly)
      this.lastscrolltime = now
    }
  }

  private scrollPointerup(event: React.PointerEvent<HTMLButtonElement>): void {
    if (this.scrollmodeactiv && this.scrollid === event.pointerId) {
      if (event.clientY) this.scrollboard(0, -event.clientY + this.mousescrolly)
      this.setState({
        scrollmodeactiv: false
      })
      this.scrollmodeactiv = false
    }
  }

  private goAway(): void {
    const scrollheight = this.scrollheight()
    if (this.state.posy < scrollheight * 0.5) {
      this.setState({ posy: 0.8 * scrollheight })
    } else {
      this.setState({ posy: 0.2 * scrollheight })
    }
  }

  private identTemplate(element: ClientIdentitySummary): React.JSX.Element {
    let icon: React.ReactElement = <FontAwesomeIcon icon={faUser} />
    if (element.purpose === 'notes') icon = fiStudent({ newSize: '18px' })
    return (
      <span>
        {icon} {element.displayname} ({element.purpose})
      </span>
    )
  }

  private sendChatMessage(): void {
    if (this.state.sendingChat) return
    const chattext = this.state.chattext
    this.chatop?.hide()
    const result = this.props.sendChatMessage({ chattext })
    if (result && typeof result.then === 'function') {
      this.setState({ sendingChat: true })
      void result
        .then((sent) => {
          if (sent) {
            this.setState((state) =>
              state.chattext === chattext ? { chattext: '' } : null
            )
          }
        })
        .finally(() => {
          this.setState({ sendingChat: false })
        })
    } else {
      this.setState({ chattext: '' })
    }
  }

  public render(): React.JSX.Element {
    // browser info
    let browser = 'Unknown'
    let version = '?'
    let engine = 'Unknown'
    if (navigator.userAgentData) {
      const filteredBrands = navigator.userAgentData.brands.filter(
        (b) => b.brand !== 'Not(A:Brand'
      )
      const brands =
        filteredBrands.length > 0
          ? filteredBrands
          : navigator.userAgentData.brands
      browser = brands.map((el) => el.brand).join(' ')
      version = brands[0]?.version ?? '?'
      engine = 'Blink'
    } else {
      const ua = navigator.userAgent
      if (ua.includes('Firefox')) {
        browser = 'Firefox'
        version = ua.split('Firefox/')[1] ?? '?'
        engine = 'Gecko'
      } else if (ua.includes('Safari') && !ua.includes('Chrome')) {
        browser = 'Safari'
        version = ua.split('Version/')[1]?.split(' ')[0] ?? '?'
        engine = 'WebKit'
      }
    }
    const ttopts: NonNullable<ButtonProps['tooltipOptions']> = {
      className: 'teal-tooltip',
      position: 'top',
      showDelay: 1000
    }

    if (!this.state.cantooltip) ttopts.disabled = true

    const selbuttonclass = (cond: boolean | undefined): string =>
      cond
        ? 'p-button-primary p-button-raised p-button-rounded tbChild'
        : 'p-button-secondary p-button-raised p-button-rounded tbChild'

    const setclass =
      'p-button-secondary p-button-raised p-button-rounded tbChild'
    let maintools: React.JSX.Element[] = []

    const endbutton = (
      <Button
        icon={<FontAwesomeIcon icon={faBars} />}
        tooltip='Options'
        tooltipOptions={ttopts}
        key={1}
        onClick={() => this.selectTool(1)}
        className={selbuttonclass(this.state.selectedButtonid === 1)}
      />
    )

    const pictbutton = (
      <Button
        icon={fiAddPictIcon}
        tooltip='Add picture'
        tooltipOptions={ttopts}
        key={6}
        onClick={() => {
          this.pictButtonPressed()
        }}
        className={selbuttonclass(this.state.selectedButtonid === 6)}
      />
    )

    const addformpictbutton = (
      <Button
        icon={fiFormPictSubMenuIcon}
        tooltip='Add form or picture'
        tooltipOptions={ttopts}
        key={10}
        onClick={() => this.selectTool(10)}
        className={selbuttonclass(this.state.selectedButtonid === 10)}
      />
    )

    const startactivitybutton = (
      <Button
        icon={fiStartActivityIcon}
        tooltip='Start activity'
        tooltipOptions={ttopts}
        key={11}
        onClick={() => this.selectTool(11)}
        className={selbuttonclass(this.state.selectedButtonid === 11)}
      />
    )

    //   onPointerLeave={this.scrollPointerup}
    const scrollbutton = (
      <Button
        icon={<FontAwesomeIcon icon={faUpdown} />}
        style={{
          touchAction: 'none'
        }}
        key={2}
        onPointerDown={this.scrollPointerdown}
        onPointerMove={this.scrollPointermove}
        onPointerUp={this.scrollPointerup}
        onClick={() => {
          this.selectTool(2)
        }}
        className={selbuttonclass(this.state.scrollmodeactiv)}
      />
    )

    const laserbutton = (
      <Button
        icon={fiLaserpointer}
        tooltip='Laser pointer'
        tooltipOptions={ttopts}
        key={7}
        onClick={() => this.selectTool(7)}
        className={selbuttonclass(this.state.selectedButtonid === 7)}
      />
    )

    const magicbutton = (
      <Button
        icon={fiMagicwand}
        tooltip='Select magically'
        tooltipOptions={ttopts}
        key={8}
        onClick={() => this.selectTool(8)}
        className={selbuttonclass(this.state.selectedButtonid === 8)}
      />
    )

    const eraserbutton = (
      <Button
        icon={<FontAwesomeIcon icon={faEraser} />}
        tooltip='Erase'
        tooltipOptions={ttopts}
        key={3}
        onClick={() => this.selectTool(3)}
        className={selbuttonclass(this.state.selectedButtonid === 3)}
      />
    )

    const markerbutton = (
      <Button
        icon={<FontAwesomeIcon icon={faHighlighter} />}
        tooltip='Use marker'
        tooltipOptions={ttopts}
        key={4}
        onClick={() => {
          this.selectTool(4)
        }}
        className={selbuttonclass(this.state.selectedButtonid === 4)}
      />
    )

    const penbutton = (
      <Button
        icon={<FontAwesomeIcon icon={faPen} />}
        tooltip='Use pen, click twice for pen sizes'
        tooltipOptions={ttopts}
        key={5}
        onClick={() => {
          this.selectTool(5)
        }}
        className={selbuttonclass(this.state.selectedButtonid === 5)}
      />
    )
    const undobutton = (
      <Button
        icon={<FontAwesomeIcon icon={faUndoAlt} />}
        tooltip='Undo last command'
        tooltipOptions={ttopts}
        key={9}
        onClick={this.undo}
        className={setclass}
      />
    )
    const pollbutton = (
      <Button
        icon={fiPoll}
        tooltip='Start poll'
        tooltipOptions={ttopts}
        key={2}
        onClick={() => {
          this.props.startpoll()
        }}
        className={setclass}
      />
    )

    maintools.push(penbutton)
    maintools.push(markerbutton)
    maintools.push(eraserbutton)
    maintools.push(magicbutton)
    if (this.state.canundo) maintools.push(undobutton)
    maintools.push(addformpictbutton)
    maintools.push(laserbutton)
    maintools.push(startactivitybutton)
    maintools.push(endbutton)
    maintools.push(scrollbutton)

    maintools = maintools.map((ele, it) => (
      <div className='p-mr-2 p-mb-2' id={String(it)} key={it}>
        {ele}
      </div>
    ))

    // maintools.arrangeButtons();

    let cwheelcpos = false
    let bcwheelcpos = false
    let fcwheelcpos = false
    let pswheelcpos = false
    if (this.state.selectedButtonid === 5) {
      if (this.state.secondtoolstep === 1) {
        cwheelcpos = true
      } else if (this.state.secondtoolstep === 2) {
        pswheelcpos = true
      }
    }
    let tmcwheelpcpos = false
    if (this.state.selectedButtonid === 4) {
      if (this.state.secondtoolstep === 1) {
        tmcwheelpcpos = true
      }
    }

    let settingswheel: React.JSX.Element[] = []
    let settingswheel2: React.JSX.Element[] = []
    let settingswheel3: React.JSX.Element[] = []

    const fsbutton = (
      <Button
        icon='pi pi-window-maximize'
        tooltip='Toggle fullscreen'
        tooltipOptions={ttopts}
        key={1}
        onClick={(e) => {
          this.props.toggleFullscreen(e)
        }}
        className={setclass}
      />
    )

    const mainstate = this.props.mainstate

    const backbwbutton = (
      <Button
        icon={<FontAwesomeIcon icon={faAdjust} />}
        tooltip='Toggle white background'
        tooltipOptions={ttopts}
        key={2}
        onClick={() => {
          this.props.updateSizes({
            blackbackground: !mainstate.blackbackground
          })
        }}
        className={selbuttonclass(mainstate.blackbackground)}
      />
    )

    const casttoscreenbutton = (
      <Button
        icon={mainstate.casttoscreens ? fiEyeOn : fiEyeOff}
        tooltip='Show/hide lecture to screen and students'
        tooltipOptions={ttopts}
        key={3}
        onClick={() => {
          this.props.updateSizes({
            casttoscreens: !mainstate.casttoscreens
          })
        }}
        className={selbuttonclass(mainstate.casttoscreens)}
      />
    )

    const arrangebutton = (
      <Button
        icon={fiArrangeScreens}
        tooltip='Arrange notepads and screens'
        tooltipOptions={ttopts}
        key={4}
        onClick={() => {
          this.arrangeButtonPressed()
        }}
        className={setclass}
      />
    )

    const idents = this.props.identobj.idents
    const digest = this.props.identobj.masterdigest

    let avstartupbutton: React.JSX.Element | undefined
    if (this.props.startUpAVBroadcast)
      avstartupbutton = (
        <Button
          icon={fiBroadcastStart}
          tooltip='Startup audio/video broadcast'
          tooltipOptions={ttopts}
          key={17}
          onClick={() => {
            if (this.props.startUpAVBroadcast) this.props.startUpAVBroadcast()
          }}
          className={setclass}
        />
      )

    const identbutton = (
      <div className=' p-overlay-badge'>
        <Button
          icon={<FontAwesomeIcon icon={faUserGroup} />}
          tooltip='Participants'
          tooltipOptions={ttopts}
          key={16}
          onClick={(e) => {
            if (this.identinfo) this.identinfo.toggle(e)
          }}
          className={setclass}
        ></Button>
        <Badge value={idents.length}></Badge>
      </div>
    )

    const chatbutton = (
      <Button
        icon='pi pi-comment'
        onClick={(e) => this.chatop?.toggle(e)}
        tooltip='Send comment to students'
        tooltipOptions={ttopts}
        className={setclass}
        key={18}
        aria-haspopup
        aria-controls='overlay_panel'
      />
    )

    const infobutton = (
      <Button
        icon={fiFailsLogo}
        tooltip='Info about fails'
        tooltipOptions={ttopts}
        key={5}
        onClick={(e) => {
          if (this.ossinfo) this.ossinfo.toggle(e)
        }}
        className={setclass}
      />
    )

    const touchonbutton = (
      <Button
        icon={this.state.touchOn ? fiTouchOn : fiTouchOff}
        tooltip='Toggle touch'
        tooltipOptions={ttopts}
        key={6}
        onClick={() => {
          if (this.state.touchOn && !this.state.touchtool) {
            this.setState({ touchtool: true })
            this.addRemoveTouchToolGuardian(true)
          } else if (this.state.touchOn) {
            this.setState({ touchtool: null })
            this.addRemoveTouchToolGuardian(false)
            this.changeBBConfig('touchOn', false)
          } else {
            this.setState({ touchtool: true })
            this.addRemoveTouchToolGuardian(true)
            this.changeBBConfig('touchOn', true)
          }
        }}
        className={selbuttonclass(this.state.touchOn)}
      />
    )

    const touchpenpreventbutton = (
      <Button
        icon={fiPenBlocksTouch}
        tooltip='Toggle pen prevents pen'
        tooltipOptions={ttopts}
        key={7}
        onClick={() => {
          this.changeBBConfig('touchPenPrevent', !this.state.touchPenPrevent)
        }}
        className={selbuttonclass(this.state.touchPenPrevent)}
      />
    )

    const touchcontactareabutton = (
      <Button
        icon={fiPalmAreaDetection}
        tooltip='Toggle palm rejection using contact area'
        tooltipOptions={ttopts}
        key={8}
        onClick={() => {
          this.changeBBConfig('touchContactArea', !this.state.touchContactArea)
        }}
        className={selbuttonclass(this.state.touchContactArea)}
      />
    )

    const touchwristbutton = (
      <Button
        icon={fiWristPalmRejection}
        tooltip='Toggle palm rejection using wrist position'
        tooltipOptions={ttopts}
        key={9}
        onClick={() => {
          if (this.state.touchWrist && !this.state.wristtool) {
            this.setState({ wristtool: true })
            this.addRemoveWristToolGuardian(true)
          } else if (this.state.touchWrist) {
            this.setState({ wristtool: null })
            this.addRemoveWristToolGuardian(false)
            this.changeBBConfig('touchWrist', false)
          } else {
            this.setState({ wristtool: true })
            this.addRemoveWristToolGuardian(true)
            this.changeBBConfig('touchWrist', true)
          }
        }}
        className={selbuttonclass(this.state.touchWrist)}
      />
    )

    const touchposbrbutton = (
      <Button
        icon={fiWristBottomRight}
        tooltip='Wrist position bottom right'
        tooltipOptions={ttopts}
        key={10}
        onClick={() => {
          this.changeBBConfig('touchWristPos', 0)
        }}
        className={selbuttonclass(this.state.touchWristPos === 0)}
      />
    )

    const touchposmrbutton = (
      <Button
        icon={fiWristMiddleRight}
        tooltip='Wrist position middle right'
        tooltipOptions={ttopts}
        key={11}
        onClick={() => {
          this.changeBBConfig('touchWristPos', 1)
        }}
        className={selbuttonclass(this.state.touchWristPos === 1)}
      />
    )

    const touchpostrbutton = (
      <Button
        icon={fiWristTopRight}
        tooltip='Wrist position top right'
        tooltipOptions={ttopts}
        key={12}
        onClick={() => {
          this.changeBBConfig('touchWristPos', 2)
        }}
        className={selbuttonclass(this.state.touchWristPos === 2)}
      />
    )

    const touchpostlbutton = (
      <Button
        icon={fiWristTopLeft}
        tooltip='Wrist position top left'
        tooltipOptions={ttopts}
        key={13}
        onClick={() => {
          this.changeBBConfig('touchWristPos', 3)
        }}
        className={selbuttonclass(this.state.touchWristPos === 3)}
      />
    )

    const touchposmlbutton = (
      <Button
        icon={fiWristMiddleLeft}
        tooltip='Wrist position middle left'
        tooltipOptions={ttopts}
        key={14}
        onClick={() => {
          this.changeBBConfig('touchWristPos', 4)
        }}
        className={selbuttonclass(this.state.touchWristPos === 4)}
      />
    )

    const touchposblbutton = (
      <Button
        icon={fiWristBottomLeft}
        tooltip='Wrist position middle left'
        tooltipOptions={ttopts}
        key={15}
        onClick={() => {
          this.changeBBConfig('touchWristPos', 5)
        }}
        className={selbuttonclass(this.state.touchWristPos === 5)}
      />
    )

    const helpbutton = (
      <Button
        icon='pi pi-question'
        tooltip='Lock/unlock scrolling screencast switching to follow lecturer'
        tooltipOptions={ttopts}
        key={19}
        onClick={() => {
          window.open('/static/docs/docs/docents/intro/', '_blank')
        }}
        className={setclass}
      />
    )

    settingswheel.push(arrangebutton)
    settingswheel.push(fsbutton)
    settingswheel.push(casttoscreenbutton)
    if (!mainstate.bgpdf) settingswheel.push(backbwbutton)
    settingswheel.push(touchonbutton)
    if (this.state.touchtool) {
      // settingswheel2.push(touchonbutton)
      settingswheel2.push(touchpenpreventbutton)
      settingswheel2.push(touchcontactareabutton)
      settingswheel2.push(touchwristbutton)
      if (this.state.wristtool) {
        settingswheel3.push(touchposbrbutton)
        settingswheel3.push(touchposmrbutton)
        settingswheel3.push(touchpostrbutton)
        settingswheel3.push(touchpostlbutton)
        settingswheel3.push(touchposmlbutton)
        settingswheel3.push(touchposblbutton)
      }
    }
    if (idents.length > 0) settingswheel.push(identbutton)
    settingswheel.push(chatbutton)
    if (avstartupbutton) settingswheel.push(avstartupbutton)
    settingswheel.push(infobutton)
    settingswheel.push(helpbutton)

    let setwheelpcpos = false
    if (this.state.selectedButtonid === 1) {
      if (this.state.secondtoolstep === 1) {
        setwheelpcpos = true
      }
    }

    settingswheel = settingswheel.map((ele, it) => (
      <div className='p-mr-2 p-mb-2' id={String(it)} key={it}>
        {ele}
      </div>
    ))

    settingswheel2 = settingswheel2.map((ele, it) => (
      <div className='p-mr-2 p-mb-2' id={String(it)} key={it}>
        {ele}
      </div>
    ))
    settingswheel3 = settingswheel3.map((ele, it) => (
      <div className='p-mr-2 p-mb-2' id={String(it)} key={it}>
        {ele}
      </div>
    ))

    let formpictwheel: React.JSX.Element[] = []
    const linebutton = (
      <Button
        icon={fiAddLineIcon({
          borderColor: this.state.bordercolor,
          fillColor: this.state.fillcolor
        })}
        tooltip='Add a line, press twice for linewidth'
        tooltipOptions={ttopts}
        key={'F1'}
        onClick={() => this.selectForm(1)}
        className={selbuttonclass(this.state.selectedFormid === 1)}
      />
    )
    const rectbutton = (
      <Button
        icon={fiAddRectangleIcon({
          borderColor: this.state.bordercolor,
          fillColor: this.state.fillcolor
        })}
        tooltip='Add a rectangle, press twice for linewidth, press three times for fill color'
        tooltipOptions={ttopts}
        key={'F2'}
        onClick={() => this.selectForm(2)}
        className={selbuttonclass(this.state.selectedFormid === 2)}
      />
    )
    const circlebutton = (
      <Button
        icon={fiAddCircleIcon({
          borderColor: this.state.bordercolor,
          fillColor: this.state.fillcolor
        })}
        tooltip='Add a circle, press twice for linewidth, press three times for fill color'
        tooltipOptions={ttopts}
        key={'F3'}
        onClick={() => this.selectForm(3)}
        className={selbuttonclass(this.state.selectedFormid === 3)}
      />
    )
    const ellipsebutton = (
      <Button
        icon={fiAddEllipseIcon({
          borderColor: this.state.bordercolor,
          fillColor: this.state.fillcolor
        })}
        tooltip='Add an ellipse, press twice for linewidth, press three times for fill color'
        tooltipOptions={ttopts}
        key={'F4'}
        onClick={() => this.selectForm(4)}
        className={selbuttonclass(this.state.selectedFormid === 4)}
      />
    )

    formpictwheel.push(linebutton)
    formpictwheel.push(rectbutton)
    formpictwheel.push(circlebutton)
    formpictwheel.push(ellipsebutton)
    formpictwheel.push(pictbutton)

    let formpictwheelcpos = false
    if (this.state.selectedButtonid === 10) {
      if (this.state.secondtoolstep === 1) {
        formpictwheelcpos = true
      }
      if (this.state.thirdtoolstep === 1) {
        fcwheelcpos = true
      } else if (this.state.thirdtoolstep === 2) {
        bcwheelcpos = true
      } else if (this.state.thirdtoolstep === 3) {
        pswheelcpos = true
      }
    }

    formpictwheel = formpictwheel.map((ele, it) => (
      <div className='p-mr-2 p-mb-2' id={String(it)} key={it}>
        {ele}
      </div>
    ))

    const ipynbbutton = (
      <Button
        icon={fiJupyterLiteIcon}
        tooltip='Jupyter lite base apps and more'
        tooltipOptions={ttopts}
        key={11}
        onClick={() => {
          this.ipynbButtonPressed()
        }}
        className='p-button-secondary p-button-raised p-button-rounded tbChild'
      />
    )

    let activitywheel: React.JSX.Element[] = []
    activitywheel.push(pollbutton)
    activitywheel.push(ipynbbutton)

    let activitywheelcpos = false
    if (this.state.selectedButtonid === 11) {
      if (this.state.secondtoolstep === 1) {
        activitywheelcpos = true
      }
    }

    activitywheel = activitywheel.map((ele, it) => (
      <div className='p-mr-2 p-mb-2' id={String(it)} key={it}>
        {ele}
      </div>
    ))

    const { colorwheel, pensizewheel, tmcolorwheel, bcolorwheel, fcolorwheel } =
      this.getColorButtons({
        addclass: 'p-mr-2 p-mb-2',
        notransparent: this.state.selectedFormid === 1
      })
    let tbposabove = false
    if (this.state.posy < this.scrollheight() * 0.5) tbposabove = true

    let tbclass = 'toolboxMove'
    if (this.state.scrollmodeactiv) tbclass = 'toolboxStatic'
    return (
      <div
        className={tbclass}
        key={this.state.tbkey}
        style={{
          position: 'absolute',
          top: this.state.posy * this.props.bbwidth + 'px',
          left: this.tbx * this.props.bbwidth + 'px',
          zIndex: 200
        }}
        ref={(divref) => {
          this.divref = divref
        }}
      >
        <OverlayPanel
          className='tbChild'
          ref={(el) => {
            this.ossinfo = el
          }}
          showCloseIcon
        >
          <div className='p-grid'>
            <div className='p-col-3'>
              <img
                src={this.props.experimental ? failsLogoExp : failsLogo}
                alt='FAILS logo'
              />
            </div>
            <div className='p-col-9'>
              <h4>
                <b>FAILS</b> - components <br />
                (Fancy automated internet lecture system)
              </h4>
              Copyright (C) 2015-2017 (original FAILS), <br />
              2021- (FAILS Components) Marten Richter
            </div>
          </div>
          FAILS logo by chadkills <br />
          Custom icons by icon_xpert786 and petedesignworks <br /> <br />
          Released under GNU Affero General Public License Version 3. <br />{' '}
          <br />
          Download the source code from{' '}
          <a href='https://github.com/fails-components'>
            https://github.com/fails-components
          </a>{' '}
          <br /> <br />
          Build upon the shoulders of giants, see{' '}
          <a href='/static/oss'> OSS attribution and licensing.</a>
          <br /> <br />
          Lectureapp version {import.meta.env.REACT_APP_VERSION}{' '}
          {this.props.experimental && <b>(Experimental version)</b>}
          <br /> Browser: {browser} (Version: {version}) with Engine: {engine}
          {engine !== 'Blink' && (
            <React.Fragment>
              <br /> <br />
              FAILS is developed for browsers with Blink engine such as Chrome,
              Chromium, Edge, etc. consider using another browser.
            </React.Fragment>
          )}{' '}
          {(this.props.dataProcessingAgreementURL || this.props.imprintURL) && (
            <React.Fragment>
              <br />
              <br />
              Legal Notes for This Instance of FAILS:
              <br />
            </React.Fragment>
          )}
          {this.props.dataProcessingAgreementURL && (
            <React.Fragment>
              <a
                href={this.props.dataProcessingAgreementURL}
                target='_blank'
                rel='noopener noreferrer'
              >
                {this.props.dataProcessingAgreementLabel ||
                  'Data Processing Agreement'}
              </a>
              &nbsp;
            </React.Fragment>
          )}
          {this.props.imprintURL && (
            <React.Fragment>
              <a
                href={this.props.imprintURL}
                target='_blank'
                rel='noopener noreferrer'
              >
                {this.props.imprintLabel || 'Imprint'}
              </a>
            </React.Fragment>
          )}
        </OverlayPanel>
        <OverlayPanel
          className='tbChild'
          ref={(el) => {
            this.identinfo = el
          }}
          style={{ maxWidth: '20vw', maxHeight: '50vh' }}
          showCloseIcon
        >
          <h4> Participants:</h4>
          <ListBox
            optionLabel='displayname'
            optionValue='id'
            options={idents}
            style={{ maxHeight: '20vh', overflowY: 'auto' }}
            itemTemplate={this.identTemplate}
          />
          {digest && (
            <React.Fragment>
              <h4> Masterkey:</h4>
              <span
                style={{
                  fontFamily: 'monospace',
                  fontVariantNumeric: 'slashed-zero'
                }}
              >
                {digest}
              </span>
              <br></br>
              <br></br>
              Compare these numbers to verify E2E encryption.
            </React.Fragment>
          )}
        </OverlayPanel>
        <OverlayPanel
          ref={(el) => {
            this.chatop = el
          }}
        >
          <div className='p-grid p-align-end'>
            <div className='p-col'>
              {detectLatex(this.state.chattext) && (
                <React.Fragment>
                  <h4>Preview: </h4>
                  {convertToLatex(this.state.chattext)}
                  <br></br>
                </React.Fragment>
              )}
              <h4>Message ($...$ for math):</h4>
              <InputTextarea
                rows={5}
                cols={30}
                value={this.state.chattext}
                onChange={(e) => this.setState({ chattext: e.target.value })}
                autoResize
              />
            </div>
            <div className='p-col'>
              <div className='p-d-flex p-flex-column p-jc-center'>
                <div className='p-m-1' key='sendmessage'>
                  <Button
                    icon={'pi pi-send'}
                    className={
                      this.state.chattext !== ''
                        ? 'p-button-raised p-button-rounded p-m-2'
                        : 'p-button-raised p-button-rounded p-m-2 hiddenElement'
                    }
                    disabled={Boolean(this.state.sendingChat)}
                    onClick={this.sendChatMessage}
                    tooltip='Send chat message to notes'
                  />
                </div>
              </div>
            </div>
          </div>
        </OverlayPanel>
        {this.state.activated && (
          <Fragment>
            <div className='p-d-flex p-flex-wrap p-jc-center fadeMenu'>
              {maintools}
              <div
                className='p-d-flex p-ai-center p-mr-2 p-mb-2'
                id='poarrow'
                key='poarrow'
              >
                <FontAwesomeIcon
                  icon={tbposabove ? faArrowDownLong : faArrowUpLong}
                  inverse
                  className='poIcon p-ai-center tbChild'
                  size='lg'
                  onClick={() => this.goAway()}
                />
              </div>
            </div>
            {formpictwheelcpos && (
              <div className='p-d-flex p-flex-wrap p-jc-center fadeMenu'>
                {formpictwheel}
              </div>
            )}
            {activitywheelcpos && (
              <div className='p-d-flex p-flex-wrap p-jc-center fadeMenu'>
                {activitywheel}
              </div>
            )}
            {cwheelcpos && (
              <div className='p-d-flex p-flex-wrap p-jc-center fadeMenu'>
                {colorwheel}
              </div>
            )}
            {bcwheelcpos && (
              <div className='p-d-flex p-flex-wrap p-jc-center fadeMenu'>
                {bcolorwheel}
              </div>
            )}
            {fcwheelcpos && (
              <div className='p-d-flex p-flex-wrap p-jc-center fadeMenu'>
                {fcolorwheel}
              </div>
            )}
            {pswheelcpos && (
              <div className='p-d-flex p-flex-wrap p-jc-center fadeMenu'>
                {pensizewheel}
              </div>
            )}
            {tmcwheelpcpos && (
              <div className='p-d-flex p-flex-wrap p-jc-center fadeMenu'>
                {tmcolorwheel}
              </div>
            )}

            {setwheelpcpos && (
              <React.Fragment>
                <div className='p-d-flex p-flex-wrap p-jc-center fadeMenu'>
                  {settingswheel}
                </div>
                {settingswheel2.length > 0 && (
                  <div className='p-d-flex p-flex-wrap p-jc-center fadeMenu'>
                    {settingswheel2}
                  </div>
                )}
                {settingswheel3.length > 0 && (
                  <div className='p-d-flex p-flex-wrap p-jc-center fadeMenu'>
                    {settingswheel3}
                  </div>
                )}
              </React.Fragment>
            )}
          </Fragment>
        )}
      </div>
    )
  }
}
