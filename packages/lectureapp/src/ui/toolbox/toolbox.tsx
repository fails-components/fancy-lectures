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
import { CloseButton, Indicator, Popover, Textarea } from '@mantine/core'
import { FailsAboutPopover } from '@fails-components/uicommon'
import failsLogo from '../logo/logo2.svg'
import failsLogoExp from '../logo/logo2exp.svg'
import { FailsIconButton } from '../widgets/failsiconbutton.tsx'
import { SelectableListBox } from '../widgets/selectablelistbox.tsx'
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
  IconMessage,
  IconQuestionMark,
  IconSend,
  IconWindowMaximize
} from '@tabler/icons-react'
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
// eslint-disable-next-line import/extensions
import { detectLatex, convertToLatex } from '@fails-components/uicommon/latex'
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
  features?: string[]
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
  ossInfoOpen?: boolean
  identInfoOpen?: boolean
  chatOpOpen?: boolean
}

export class ToolBox extends ToolHandling<ToolBoxProps, ToolBoxState> {
  private readonly tbx: number = 0.8 // constant toolbox pos
  private scrollboardreference: number = 0
  private scrolltoolposref: number = 0
  private scrollid: number = 0
  private lastscrolltime: number = 0
  private mousescrolly: number = 0

  public constructor(props: ToolBoxProps) {
    super(props)

    const initialState = {} as ToolBoxState
    initialState.posy = 0.1
    initialState.tbkey = 'tb0'
    initialState.scrollmodeactiv = false
    initialState.chattext = ''
    initialState.identInfoOpen = false
    initialState.chatOpOpen = false
    initialState.ossInfoOpen = false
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

  protected override hasOpenOverlay(): boolean {
    return Boolean(
      this.state.identInfoOpen ||
      this.state.chatOpOpen ||
      this.state.ossInfoOpen
    )
  }

  private syncOverlayGuardian(): void {
    if (this.hasOpenOverlay()) {
      this.addRemoveSecondToolGuardian(false)
    } else if (
      this.state.selectedButtonid === 1 &&
      this.state.secondtoolstep === 1
    ) {
      this.addRemoveSecondToolGuardian(true, this.lasttool)
    }
  }

  private setOverlayOpen(
    key: 'identInfoOpen' | 'chatOpOpen' | 'ossInfoOpen',
    opened: boolean
  ): void {
    this.setState(
      { [key]: opened } as Pick<
        ToolBoxState,
        'identInfoOpen' | 'chatOpOpen' | 'ossInfoOpen'
      >,
      () => {
        this.syncOverlayGuardian()
      }
    )
  }

  private toggleOverlay(
    key: 'identInfoOpen' | 'chatOpOpen' | 'ossInfoOpen'
  ): void {
    this.setState(
      (state) =>
        ({ [key]: !state[key] }) as Pick<
          ToolBoxState,
          'identInfoOpen' | 'chatOpOpen' | 'ossInfoOpen'
        >,
      () => {
        this.syncOverlayGuardian()
      }
    )
  }

  private closeAllOverlays(): void {
    if (this.hasOpenOverlay()) {
      this.setState({
        identInfoOpen: false,
        chatOpOpen: false,
        ossInfoOpen: false
      })
    }
  }

  protected override selectTool(buttonid: number): void {
    this.closeAllOverlays()
    super.selectTool(buttonid)
  }

  private arrangeButtonPressed(): void {
    this.addRemoveSecondToolGuardian(false)
    this.blackboard()?.arrangeButtonPressed()
    this.setState({
      activated: false,
      identInfoOpen: false,
      chatOpOpen: false,
      ossInfoOpen: false
    })
  }

  private pictButtonPressed(): void {
    this.addRemoveSecondToolGuardian(false)
    const blackboard = this.blackboard()
    if (blackboard) {
      blackboard.pictButtonPressed()
      this.setState({
        activated: false,
        identInfoOpen: false,
        chatOpOpen: false,
        ossInfoOpen: false
      })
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
      thirdtoolstep: 0,
      identInfoOpen: false,
      chatOpOpen: false,
      ossInfoOpen: false
    })
  }

  public deactivate(): void {
    console.log('deactivate toolbox')
    this.addRemoveSecondToolGuardian(false)
    this.setState({
      activated: false,
      identInfoOpen: false,
      chatOpOpen: false,
      ossInfoOpen: false
    })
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
    this.setOverlayOpen('chatOpOpen', false)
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
    const tooltipDisabled = !this.state.cantooltip
    const selcolor = (cond: boolean | undefined) =>
      cond ? 'failsPrimary' : 'failsSecondary'
    let maintools: React.JSX.Element[] = []

    const endbutton = (
      <FailsIconButton
        icon={<FontAwesomeIcon icon={faBars} />}
        tooltip='Options'
        tooltipDisabled={tooltipDisabled}
        key={1}
        onClick={() => this.selectTool(1)}
        color={selcolor(this.state.selectedButtonid === 1)}
        className='tbChild'
      />
    )

    const pictbutton = (
      <FailsIconButton
        icon={fiAddPictIcon}
        tooltip='Add picture'
        tooltipDisabled={tooltipDisabled}
        key={6}
        onClick={() => {
          this.pictButtonPressed()
        }}
        color={selcolor(this.state.selectedButtonid === 6)}
        className='tbChild'
      />
    )

    const addformpictbutton = (
      <FailsIconButton
        icon={fiFormPictSubMenuIcon}
        tooltip='Add form or picture'
        tooltipDisabled={tooltipDisabled}
        key={10}
        onClick={() => this.selectTool(10)}
        color={selcolor(this.state.selectedButtonid === 10)}
        className='tbChild'
      />
    )

    const startactivitybutton = (
      <FailsIconButton
        icon={fiStartActivityIcon}
        tooltip='Start activity'
        tooltipDisabled={tooltipDisabled}
        key={11}
        onClick={() => this.selectTool(11)}
        color={selcolor(this.state.selectedButtonid === 11)}
        className='tbChild'
      />
    )

    //   onPointerLeave={this.scrollPointerup}
    const scrollbutton = (
      <FailsIconButton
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
        color={selcolor(this.state.scrollmodeactiv)}
        className='tbChild'
      />
    )

    const laserbutton = (
      <FailsIconButton
        icon={fiLaserpointer}
        tooltip='Laser pointer'
        tooltipDisabled={tooltipDisabled}
        key={7}
        onClick={() => this.selectTool(7)}
        color={selcolor(this.state.selectedButtonid === 7)}
        className='tbChild'
      />
    )

    const magicbutton = (
      <FailsIconButton
        icon={fiMagicwand}
        tooltip='Select magically'
        tooltipDisabled={tooltipDisabled}
        key={8}
        onClick={() => this.selectTool(8)}
        color={selcolor(this.state.selectedButtonid === 8)}
        className='tbChild'
      />
    )

    const eraserbutton = (
      <FailsIconButton
        icon={<FontAwesomeIcon icon={faEraser} />}
        tooltip='Erase'
        tooltipDisabled={tooltipDisabled}
        key={3}
        onClick={() => this.selectTool(3)}
        color={selcolor(this.state.selectedButtonid === 3)}
        className='tbChild'
      />
    )

    const markerbutton = (
      <FailsIconButton
        icon={<FontAwesomeIcon icon={faHighlighter} />}
        tooltip='Use marker'
        tooltipDisabled={tooltipDisabled}
        key={4}
        onClick={() => {
          this.selectTool(4)
        }}
        color={selcolor(this.state.selectedButtonid === 4)}
        className='tbChild'
      />
    )

    const penbutton = (
      <FailsIconButton
        icon={<FontAwesomeIcon icon={faPen} />}
        tooltip='Use pen, click twice for pen sizes'
        tooltipDisabled={tooltipDisabled}
        key={5}
        onClick={() => {
          this.selectTool(5)
        }}
        color={selcolor(this.state.selectedButtonid === 5)}
        className='tbChild'
      />
    )
    const undobutton = (
      <FailsIconButton
        icon={<FontAwesomeIcon icon={faUndoAlt} />}
        tooltip='Undo last command'
        tooltipDisabled={tooltipDisabled}
        key={9}
        onClick={this.undo}
        color='failsSecondary'
        className='tbChild'
      />
    )
    const pollbutton = (
      <FailsIconButton
        icon={fiPoll}
        tooltip='Start poll'
        tooltipDisabled={tooltipDisabled}
        key={2}
        onClick={() => {
          this.props.startpoll()
        }}
        color='failsSecondary'
        className='tbChild'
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
      <FailsIconButton
        icon={<IconWindowMaximize size={18} stroke={1.5} aria-hidden='true' />}
        tooltip='Toggle fullscreen'
        tooltipDisabled={tooltipDisabled}
        key={1}
        onClick={(e) => {
          this.props.toggleFullscreen(e)
        }}
        color='failsSecondary'
        className='tbChild'
      />
    )

    const mainstate = this.props.mainstate

    const backbwbutton = (
      <FailsIconButton
        icon={<FontAwesomeIcon icon={faAdjust} />}
        tooltip='Toggle white background'
        tooltipDisabled={tooltipDisabled}
        key={2}
        onClick={() => {
          this.props.updateSizes({
            blackbackground: !mainstate.blackbackground
          })
        }}
        color={selcolor(mainstate.blackbackground)}
        className='tbChild'
      />
    )

    const casttoscreenbutton = (
      <FailsIconButton
        icon={mainstate.casttoscreens ? fiEyeOn : fiEyeOff}
        tooltip='Show/hide lecture to screen and students'
        tooltipDisabled={tooltipDisabled}
        key={3}
        onClick={() => {
          this.props.updateSizes({
            casttoscreens: !mainstate.casttoscreens
          })
        }}
        color={selcolor(mainstate.casttoscreens)}
        className='tbChild'
      />
    )

    const arrangebutton = (
      <FailsIconButton
        icon={fiArrangeScreens}
        tooltip='Arrange notepads and screens'
        tooltipDisabled={tooltipDisabled}
        key={4}
        onClick={() => {
          this.arrangeButtonPressed()
        }}
        color='failsSecondary'
        className='tbChild'
      />
    )

    const idents = this.props.identobj.idents
    const digest = this.props.identobj.masterdigest

    let avstartupbutton: React.JSX.Element | undefined
    if (this.props.startUpAVBroadcast)
      avstartupbutton = (
        <FailsIconButton
          icon={fiBroadcastStart}
          tooltip='Startup audio/video broadcast'
          tooltipDisabled={tooltipDisabled}
          key={17}
          onClick={() => {
            if (this.props.startUpAVBroadcast) this.props.startUpAVBroadcast()
          }}
          color='failsSecondary'
          className='tbChild'
        />
      )

    const identbutton = (
      <Popover
        opened={Boolean(this.state.identInfoOpen)}
        onChange={(opened) => this.setOverlayOpen('identInfoOpen', opened)}
        withinPortal
        zIndex={500}
        shadow='md'
        withArrow
        key={16}
      >
        <Popover.Target>
          <span style={{ display: 'inline-flex' }}>
            <Indicator
              label={idents.length}
              size={18}
              color='failsPrimary'
              offset={4}
            >
              <FailsIconButton
                icon={<FontAwesomeIcon icon={faUserGroup} />}
                tooltip='Participants'
                tooltipDisabled={tooltipDisabled}
                onClick={() => {
                  this.toggleOverlay('identInfoOpen')
                }}
                color='failsSecondary'
                className='tbChild'
              />
            </Indicator>
          </span>
        </Popover.Target>
        <Popover.Dropdown
          className='tbChild'
          style={{
            maxWidth: 'min(24rem, 90vw)',
            maxHeight: '50vh',
            overflowY: 'auto'
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center'
            }}
          >
            <h4 style={{ margin: '0 0 8px 0' }}> Participants:</h4>
            <CloseButton
              size='sm'
              onClick={() => this.setOverlayOpen('identInfoOpen', false)}
            />
          </div>
          <SelectableListBox
            readOnly
            optionLabel='displayname'
            options={idents}
            style={{ maxHeight: '20vh' }}
            itemTemplate={this.identTemplate}
          />
          {digest && (
            <React.Fragment>
              <h4> Masterkey:</h4>
              <span
                style={{
                  fontFamily: 'monospace',
                  fontVariantNumeric: 'slashed-zero',
                  display: 'block',
                  maxWidth: '36ch'
                }}
              >
                {digest}
              </span>
              <br></br>
              <br></br>
              Compare these numbers to verify E2E encryption.
            </React.Fragment>
          )}
        </Popover.Dropdown>
      </Popover>
    )

    const chatbutton = (
      <Popover
        opened={Boolean(this.state.chatOpOpen)}
        onChange={(opened) => this.setOverlayOpen('chatOpOpen', opened)}
        withinPortal
        zIndex={500}
        shadow='md'
        withArrow
        key={18}
      >
        <Popover.Target>
          <span style={{ display: 'inline-flex' }}>
            <FailsIconButton
              icon={<IconMessage size={18} stroke={1.5} aria-hidden='true' />}
              onClick={() => this.toggleOverlay('chatOpOpen')}
              tooltip='Send comment to students'
              tooltipDisabled={tooltipDisabled}
              color='failsSecondary'
              className='tbChild'
              aria-haspopup
              aria-controls='overlay_panel'
            />
          </span>
        </Popover.Target>
        <Popover.Dropdown className='tbChild'>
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
              <Textarea
                minRows={5}
                autosize
                style={{ minWidth: '240px' }}
                styles={{ input: { fontFamily: 'monospace' } }}
                value={this.state.chattext}
                onChange={(e) => this.setState({ chattext: e.target.value })}
              />
            </div>
            <div className='p-col'>
              <div className='p-d-flex p-flex-column p-jc-center'>
                <div className='p-m-1' key='sendmessage'>
                  <FailsIconButton
                    icon={
                      <IconSend size={18} stroke={1.5} aria-hidden='true' />
                    }
                    color='failsPrimary'
                    className={
                      this.state.chattext !== ''
                        ? 'p-m-2'
                        : 'p-m-2 hiddenElement'
                    }
                    disabled={Boolean(this.state.sendingChat)}
                    onClick={this.sendChatMessage}
                    tooltip='Send chat message to notes'
                  />
                </div>
              </div>
            </div>
          </div>
        </Popover.Dropdown>
      </Popover>
    )

    const infobutton = (
      <FailsAboutPopover
        key={5}
        opened={Boolean(this.state.ossInfoOpen)}
        onChange={(opened) => this.setOverlayOpen('ossInfoOpen', opened)}
        withinPortal
        zIndex={500}
        withArrow
        showCloseButton
        onClose={() => this.setOverlayOpen('ossInfoOpen', false)}
        dropdownClassName='tbChild'
        logoSrc={this.props.experimental ? failsLogoExp : failsLogo}
        appLabel='Lectureapp'
        version={import.meta.env.REACT_APP_VERSION}
        experimental={this.props.experimental}
        ossUrl='/static/oss'
        target={
          <span style={{ display: 'inline-flex' }}>
            <FailsIconButton
              icon={fiFailsLogo}
              tooltip='Info about fails'
              tooltipDisabled={tooltipDisabled}
              onClick={() => {
                this.toggleOverlay('ossInfoOpen')
              }}
              color='failsSecondary'
              className='tbChild'
            />
          </span>
        }
        browserInfo={
          <React.Fragment>
            Browser: {browser} (Version: {version}) with Engine: {engine}
            {engine !== 'Blink' && (
              <React.Fragment>
                <br /> <br />
                FAILS is developed for browsers with Blink engine such as
                Chrome, Chromium, Edge, etc. consider using another browser.
              </React.Fragment>
            )}
          </React.Fragment>
        }
        legalLinks={
          (this.props.dataProcessingAgreementURL || this.props.imprintURL) && (
            <React.Fragment>
              <br />
              <br />
              Legal Notes for This Instance of FAILS:
              <br />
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
                <a
                  href={this.props.imprintURL}
                  target='_blank'
                  rel='noopener noreferrer'
                >
                  {this.props.imprintLabel || 'Imprint'}
                </a>
              )}
            </React.Fragment>
          )
        }
      />
    )

    const touchonbutton = (
      <FailsIconButton
        icon={this.state.touchOn ? fiTouchOn : fiTouchOff}
        tooltip='Toggle touch'
        tooltipDisabled={tooltipDisabled}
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
        color={selcolor(this.state.touchOn)}
        className='tbChild'
      />
    )

    const touchpenpreventbutton = (
      <FailsIconButton
        icon={fiPenBlocksTouch}
        tooltip='Toggle pen prevents pen'
        tooltipDisabled={tooltipDisabled}
        key={7}
        onClick={() => {
          this.changeBBConfig('touchPenPrevent', !this.state.touchPenPrevent)
        }}
        color={selcolor(this.state.touchPenPrevent)}
        className='tbChild'
      />
    )

    const touchcontactareabutton = (
      <FailsIconButton
        icon={fiPalmAreaDetection}
        tooltip='Toggle palm rejection using contact area'
        tooltipDisabled={tooltipDisabled}
        key={8}
        onClick={() => {
          this.changeBBConfig('touchContactArea', !this.state.touchContactArea)
        }}
        color={selcolor(this.state.touchContactArea)}
        className='tbChild'
      />
    )

    const touchwristbutton = (
      <FailsIconButton
        icon={fiWristPalmRejection}
        tooltip='Toggle palm rejection using wrist position'
        tooltipDisabled={tooltipDisabled}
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
        color={selcolor(this.state.touchWrist)}
        className='tbChild'
      />
    )

    const touchposbrbutton = (
      <FailsIconButton
        icon={fiWristBottomRight}
        tooltip='Wrist position bottom right'
        tooltipDisabled={tooltipDisabled}
        key={10}
        onClick={() => {
          this.changeBBConfig('touchWristPos', 0)
        }}
        color={selcolor(this.state.touchWristPos === 0)}
        className='tbChild'
      />
    )

    const touchposmrbutton = (
      <FailsIconButton
        icon={fiWristMiddleRight}
        tooltip='Wrist position middle right'
        tooltipDisabled={tooltipDisabled}
        key={11}
        onClick={() => {
          this.changeBBConfig('touchWristPos', 1)
        }}
        color={selcolor(this.state.touchWristPos === 1)}
        className='tbChild'
      />
    )

    const touchpostrbutton = (
      <FailsIconButton
        icon={fiWristTopRight}
        tooltip='Wrist position top right'
        tooltipDisabled={tooltipDisabled}
        key={12}
        onClick={() => {
          this.changeBBConfig('touchWristPos', 2)
        }}
        color={selcolor(this.state.touchWristPos === 2)}
        className='tbChild'
      />
    )

    const touchpostlbutton = (
      <FailsIconButton
        icon={fiWristTopLeft}
        tooltip='Wrist position top left'
        tooltipDisabled={tooltipDisabled}
        key={13}
        onClick={() => {
          this.changeBBConfig('touchWristPos', 3)
        }}
        color={selcolor(this.state.touchWristPos === 3)}
        className='tbChild'
      />
    )

    const touchposmlbutton = (
      <FailsIconButton
        icon={fiWristMiddleLeft}
        tooltip='Wrist position middle left'
        tooltipDisabled={tooltipDisabled}
        key={14}
        onClick={() => {
          this.changeBBConfig('touchWristPos', 4)
        }}
        color={selcolor(this.state.touchWristPos === 4)}
        className='tbChild'
      />
    )

    const touchposblbutton = (
      <FailsIconButton
        icon={fiWristBottomLeft}
        tooltip='Wrist position middle left'
        tooltipDisabled={tooltipDisabled}
        key={15}
        onClick={() => {
          this.changeBBConfig('touchWristPos', 5)
        }}
        color={selcolor(this.state.touchWristPos === 5)}
        className='tbChild'
      />
    )

    const helpbutton = (
      <FailsIconButton
        icon={<IconQuestionMark size={18} stroke={1.5} aria-hidden='true' />}
        tooltip='Lock/unlock scrolling screencast switching to follow lecturer'
        tooltipDisabled={tooltipDisabled}
        key={19}
        onClick={() => {
          window.open('/static/docs/docs/docents/intro/', '_blank')
        }}
        color='failsSecondary'
        className='tbChild'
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
      <FailsIconButton
        icon={fiAddLineIcon({
          borderColor: this.state.bordercolor,
          fillColor: this.state.fillcolor
        })}
        tooltip='Add a line, press twice for linewidth'
        tooltipDisabled={tooltipDisabled}
        key={'F1'}
        onClick={() => this.selectForm(1)}
        color={selcolor(this.state.selectedFormid === 1)}
        className='tbChild'
      />
    )
    const rectbutton = (
      <FailsIconButton
        icon={fiAddRectangleIcon({
          borderColor: this.state.bordercolor,
          fillColor: this.state.fillcolor
        })}
        tooltip='Add a rectangle, press twice for linewidth, press three times for fill color'
        tooltipDisabled={tooltipDisabled}
        key={'F2'}
        onClick={() => this.selectForm(2)}
        color={selcolor(this.state.selectedFormid === 2)}
        className='tbChild'
      />
    )
    const circlebutton = (
      <FailsIconButton
        icon={fiAddCircleIcon({
          borderColor: this.state.bordercolor,
          fillColor: this.state.fillcolor
        })}
        tooltip='Add a circle, press twice for linewidth, press three times for fill color'
        tooltipDisabled={tooltipDisabled}
        key={'F3'}
        onClick={() => this.selectForm(3)}
        color={selcolor(this.state.selectedFormid === 3)}
        className='tbChild'
      />
    )
    const ellipsebutton = (
      <FailsIconButton
        icon={fiAddEllipseIcon({
          borderColor: this.state.bordercolor,
          fillColor: this.state.fillcolor
        })}
        tooltip='Add an ellipse, press twice for linewidth, press three times for fill color'
        tooltipDisabled={tooltipDisabled}
        key={'F4'}
        onClick={() => this.selectForm(4)}
        color={selcolor(this.state.selectedFormid === 4)}
        className='tbChild'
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
      <FailsIconButton
        icon={fiJupyterLiteIcon}
        tooltip='Jupyter lite base apps and more'
        tooltipDisabled={tooltipDisabled}
        key={11}
        onClick={() => {
          this.ipynbButtonPressed()
        }}
        color='failsSecondary'
        className='tbChild'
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
