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
import React, { Component } from 'react'
import { ColorPickerButton } from './colorpickerbutton.tsx'

export interface ToolHandlingBBConfig {
  touchOn?: boolean
  touchPenPrevent?: boolean
  touchContactArea?: boolean
  touchWrist?: boolean
  touchWristPos?: number
}

export type ToolHandlingBBConfigKey = keyof ToolHandlingBBConfig

export interface ToolHandlingFormToolOptions {
  type: number
  bColor: string
  lw: number
  fColor: string
  lastdrawx?: number
  lastdrawy?: number
}

export interface ToolHandlingUpdateToolPropsOptions {
  size?: number
  lw?: number
  color?: string
  bordercolor?: string
  fillcolor?: string
}

export interface ToolHandlingBlackboard {
  saveConfig: <ConfigKey extends ToolHandlingBBConfigKey>(
    prop: ConfigKey,
    val: ToolHandlingBBConfig[ConfigKey]
  ) => void
  pushTouchConfigToToolbox: () => void
  deactivateLaserPointer: () => void
  activateLaserPointer: () => void
  setEraserTool: (size: number) => void
  setMarkerTool: (color: string, size: number) => void
  setPenTool: (color: string, size: number) => void
  setMenuMode: () => void
  setMagicTool: () => void
  setFormTool: (options: ToolHandlingFormToolOptions) => void
  updateToolProps: (options: ToolHandlingUpdateToolPropsOptions) => void
  undo: () => void
}

export interface ToolHandlingNotepad {
  blackboard?: React.RefObject<ToolHandlingBlackboard | null>
}

export interface ToolHandlingProps {
  bbwidth: number
  bbheight?: number
  devicePixelRatio: number
  notepad?: ToolHandlingNotepad
}

export interface ToolHandlingState extends ToolHandlingBBConfig {
  activated: boolean
  pencolor: string
  markercolor: string
  pensize: number
  selectedButtonid: number
  secondtoolstep: number
  thirdtoolstep?: number
  selectedPickerid: number
  selectedFormid?: number
  canundo: boolean
  cantooltip: boolean
  bordercolor: string
  fillcolor: string
  bbwidth?: number
  devicePixelRatio?: number
  touchtool?: boolean | null
  wristtool?: boolean | null
}

export interface GetColorButtonsOptions {
  addclass?: string
  notransparent?: boolean
}

export interface ColorButtonWheels {
  colorwheel: React.JSX.Element[]
  pensizewheel: React.JSX.Element[]
  tmcolorwheel: React.JSX.Element[]
  bcolorwheel: React.JSX.Element[]
  fcolorwheel: React.JSX.Element[]
}

export class ToolHandling<
  Props extends ToolHandlingProps = ToolHandlingProps,
  State extends ToolHandlingState = ToolHandlingState
> extends Component<Props, State> {
  protected readonly svgscale: number
  protected lasttool: number
  protected readonly colorwheelcolors: string[]
  protected readonly pensizesizes: number[]
  protected readonly tmcolorwheelcolors: string[]
  protected divref: HTMLDivElement | null = null
  protected divheight: number = 0
  protected divwidth: number = 0
  protected scrollmodeactiv: boolean = false
  protected secondtoolnum: number | null = null
  protected thirdtoolnum: number | null = null
  protected touchtoolnum: number | null = null
  protected wristtoolnum: number | null = null
  protected lastrdpx?: number
  protected lastrdpy?: number

  public constructor(props: Props) {
    super(props)
    this.svgscale = 2000 // should be kept constant

    this.lasttool = 5

    this.colorwheelcolors = [
      '#FFFFFFFF',
      // '#844D18FF',
      '#BFBFBFFF',
      '#000000FF',
      '#FF7373FF',
      '#FFAC62FF',
      '#FFF284FF',
      '#CAFEB8FF',
      '#99C7FFFF',
      // '#2F74D0FF',
      '#AE70EDFF',
      '#FE8BF0FF',
      '#FFA8A8FF'
    ]
    this.pensizesizes = [0.25, 0.375, 0.5, 1, 1.5, 2, 3, 4, 6, 8, 11, 16]
    this.tmcolorwheelcolors = [
      '#FF0066',
      '#00FF00',
      '#FFFF00',
      '#FF3300',
      '#6600FF',
      '#FF9900',
      '#FF0000'
    ]

    this.changeBBConfig = this.changeBBConfig.bind(this)
    this.undo = this.undo.bind(this)
  }

  protected setStateDefaults(state: Partial<ToolHandlingState>): void {
    state.activated = true

    console.log('bbwidth in tb', this.props.bbwidth)
    state.pencolor = '#FFFFFF' // "#99FF99";
    state.markercolor = '#CCFF33'
    state.pensize = 1
    state.selectedButtonid = 5
    state.secondtoolstep = 0
    state.selectedPickerid = 1
    state.canundo = false
    state.cantooltip = true
    state.bordercolor = '#FFFFFFFF'
    state.fillcolor = '#00000000'
  }

  public setBBConfig<ConfigKey extends ToolHandlingBBConfigKey>(
    prop: ConfigKey,
    val: ToolHandlingBBConfig[ConfigKey]
  ): void {
    const forstate = { [prop]: val } as Pick<State, ConfigKey>
    this.setState(forstate)
  }

  protected changeBBConfig<ConfigKey extends ToolHandlingBBConfigKey>(
    prop: ConfigKey,
    val: ToolHandlingBBConfig[ConfigKey]
  ): void {
    const blackboard = this.blackboard()
    if (blackboard) {
      blackboard.saveConfig(prop, val)
    }
  }

  protected blackboard(): ToolHandlingBlackboard | null | undefined {
    if (this.props.notepad && this.props.notepad.blackboard)
      return this.props.notepad.blackboard.current
    return undefined
  }

  protected scrollheight(): number {
    return (this.props.bbheight ?? 0) / this.props.bbwidth
  }

  protected reportDrawPos(_x?: number, _y?: number): void {
    // Overridden by subclasses (e.g. ToolBox) that reposition on draw
  }

  public componentDidMount(): void {
    // select defaults after mount
    this.setDefaults()

    if (this.state.touchOn === undefined)
      this.blackboard()?.pushTouchConfigToToolbox()
  }

  public componentDidUpdate(): void {
    if (this.divref) {
      if (
        this.divref.offsetHeight !== this.divheight ||
        this.divref.offsetWidth !== this.divwidth
      ) {
        this.divheight = this.divref.offsetHeight
        this.divwidth = this.divref.offsetWidth
        // console.log('divheight changed', this.divheight)
        if (!this.scrollmodeactiv) this.reportDrawPos()
      }
    }
    if (this.state.touchOn === undefined)
      this.blackboard()?.pushTouchConfigToToolbox()
  }

  protected hasOpenOverlay(): boolean {
    return false
  }

  protected addRemoveSecondToolGuardian(
    newguard: boolean,
    oldbuttonid?: number
  ): void {
    if (this.secondtoolnum) window.clearTimeout(this.secondtoolnum)
    this.secondtoolnum = null
    if (newguard)
      this.secondtoolnum = window.setTimeout(() => {
        if (this.hasOpenOverlay()) return
        if (oldbuttonid) this.selectTool(oldbuttonid)
        this.setState({ secondtoolstep: 0 } as Pick<State, 'secondtoolstep'>)
      }, 8000)
  }

  protected addRemoveThirdToolGuardian(newguard: boolean): void {
    if (this.thirdtoolnum) window.clearTimeout(this.thirdtoolnum)
    this.thirdtoolnum = null
    if (newguard)
      this.thirdtoolnum = window.setTimeout(() => {
        this.setState({ thirdtoolstep: 0 } as Pick<State, 'thirdtoolstep'>)
      }, 5000)
  }

  protected addRemoveTouchToolGuardian(newguard: boolean): void {
    if (this.touchtoolnum) window.clearTimeout(this.touchtoolnum)
    this.touchtoolnum = null
    if (newguard) {
      this.addRemoveSecondToolGuardian(newguard)
      this.touchtoolnum = window.setTimeout(() => {
        this.setState({ touchtool: null } as Pick<State, 'touchtool'>)
      }, 5000)
    }
  }

  protected addRemoveWristToolGuardian(newguard: boolean): void {
    if (this.wristtoolnum) window.clearTimeout(this.wristtoolnum)
    this.wristtoolnum = null
    if (newguard) {
      this.addRemoveTouchToolGuardian(true)
      this.wristtoolnum = window.setTimeout(() => {
        this.setState({ wristtool: null } as Pick<State, 'wristtool'>)
      }, 5000)
    }
  }

  protected selectTool(buttonid: number): void {
    const blackboard = this.blackboard()
    if (buttonid !== 7) {
      blackboard?.deactivateLaserPointer()
    }
    switch (buttonid) {
      case 3:
        blackboard?.setEraserTool(12 * 0.001 * this.svgscale) // was 30
        this.addRemoveSecondToolGuardian(false)
        this.lasttool = 3
        break
      case 4:
        blackboard?.setMarkerTool(
          this.state.markercolor,
          12 * 0.001 * this.svgscale
        )
        this.addRemoveSecondToolGuardian(true)
        this.lasttool = 4
        break
      case 5:
        blackboard?.setPenTool(this.state.pencolor, this.state.pensize)
        this.addRemoveSecondToolGuardian(true)
        this.lasttool = 5
        break
      case 1:
        blackboard?.setMenuMode()
        this.addRemoveSecondToolGuardian(true, this.lasttool)
        break
      case 7:
        blackboard?.activateLaserPointer()
        this.addRemoveSecondToolGuardian(true)
        this.lasttool = 7
        break
      case 8:
        blackboard?.setMagicTool()
        this.addRemoveSecondToolGuardian(false)
        this.lasttool = 8
        break
      case 10: // addformpict menu
        blackboard?.setMenuMode()
        this.setState({ selectedFormid: undefined } as Pick<
          State,
          'selectedFormid'
        >)
        this.addRemoveSecondToolGuardian(false, this.lasttool)
        break
      case 11: // startActivityMenu menu
        blackboard?.setMenuMode()
        this.addRemoveSecondToolGuardian(true, this.lasttool)
        break
      default:
        break
    }

    this.setState((state) => {
      let secondtoolstep = 0
      let newbuttonid = state.selectedButtonid
      switch (buttonid) {
        case 8:
        case 7:
        case 3:
          newbuttonid = buttonid
          break
        case 1:
        case 4:
        case 10:
        case 11:
          secondtoolstep = 1
          newbuttonid = buttonid
          break
        case 5:
          newbuttonid = buttonid
          if (buttonid === state.selectedButtonid)
            secondtoolstep = (state.secondtoolstep % 2) + 1
          else secondtoolstep = 1
          break
        default:
          secondtoolstep = 0
          break
      }

      return { selectedButtonid: newbuttonid, secondtoolstep } as Pick<
        State,
        'selectedButtonid' | 'secondtoolstep'
      >
    })
  }

  protected selectForm(formid: number): void {
    const blackboard = this.blackboard()
    blackboard?.deactivateLaserPointer()

    blackboard?.setFormTool({
      type: formid,
      bColor: this.state.bordercolor,
      lw: this.state.pensize,
      fColor: this.state.fillcolor,
      lastdrawx: this.lastrdpx,
      lastdrawy: this.lastrdpy
    })
    // this.addRemoveSecondToolGuardian(false, this.lasttool)
    // this.lasttool = 10
    this.addRemoveThirdToolGuardian(true)

    this.setState((state) => {
      let secondtoolstep = 1
      let thirdtoolstep = 1
      const oldthirdtoolstep = state.thirdtoolstep || 0
      let newbuttonid = state.selectedButtonid
      let newformid = state.selectedFormid
      switch (formid) {
        case 1: // line
          newbuttonid = 10
          newformid = formid
          if (formid === state.selectedFormid)
            thirdtoolstep = (oldthirdtoolstep % 2) + 1
          break
        case 2:
        case 3:
        case 4:
          newbuttonid = 10
          newformid = formid
          if (formid === state.selectedFormid)
            thirdtoolstep = (oldthirdtoolstep % 3) + 1
          break
        default:
          secondtoolstep = 1
          thirdtoolstep = 0
          break
      }

      return {
        selectedButtonid: newbuttonid,
        secondtoolstep,
        thirdtoolstep,
        selectedFormid: newformid
      } as Pick<
        State,
        | 'selectedButtonid'
        | 'secondtoolstep'
        | 'thirdtoolstep'
        | 'selectedFormid'
      >
    })
  }

  protected setDefaults(): void {
    const bbwidth = this.state.bbwidth || this.props.bbwidth
    let penselect = 1
    for (penselect = 1; penselect < this.pensizesizes.length; penselect++) {
      if (
        this.pensizesizes[penselect] *
          0.001 *
          bbwidth *
          (this.state.devicePixelRatio || this.props.devicePixelRatio) >=
        0.75
      )
        break
    }

    this.selectColor(3, this.tmcolorwheelcolors[2], 20)
    this.selectColor(
      2,
      this.colorwheelcolors[0],
      this.pensizesizes[penselect] * 0.001 * bbwidth
    )
    this.selectColor(1, this.colorwheelcolors[0], 10)
    const blackboard = this.blackboard()
    blackboard?.setPenTool(
      this.colorwheelcolors[0],
      this.pensizesizes[penselect] * 0.001 * bbwidth
    )
    blackboard?.updateToolProps({
      fillcolor: '#00000000',
      bordercolor: '#ffffffff',
      lw: this.pensizesizes[penselect] * 0.001 * bbwidth
    })
  }

  public selectColor(pickerid: number, color: string, size?: number): void {
    this.addRemoveSecondToolGuardian(this.state.selectedButtonid !== 10)
    const blackboard = this.blackboard()
    switch (pickerid) {
      case 1:
        this.setState({
          pencolor: color,
          selectedPickerid: pickerid
        } as Pick<State, 'pencolor' | 'selectedPickerid'>)
        blackboard?.updateToolProps({ color })
        break
      case 2:
        if (size !== undefined) {
          this.setState({
            pensize: size,
            selectedPickerid: pickerid
          } as Pick<State, 'pensize' | 'selectedPickerid'>)

          if (blackboard) {
            if (this.state.selectedButtonid === 10)
              blackboard.updateToolProps({ lw: size })
            else blackboard.updateToolProps({ size })
          }
        }
        break
      case 3:
        this.setState({
          markercolor: color,
          selectedPickerid: pickerid
        } as Pick<State, 'markercolor' | 'selectedPickerid'>)
        blackboard?.setMarkerTool(color, 12 * 0.001 * this.svgscale)
        break
      case 4:
        this.setState({
          fillcolor: color,
          selectedPickerid: pickerid
        } as Pick<State, 'fillcolor' | 'selectedPickerid'>)
        blackboard?.updateToolProps({ fillcolor: color })
        break
      case 5:
        this.setState({
          bordercolor: color,
          selectedPickerid: pickerid
        } as Pick<State, 'bordercolor' | 'selectedPickerid'>)
        blackboard?.updateToolProps({ bordercolor: color })
        break
      default:
        break
    }
  }

  protected undo(): void {
    this.blackboard()?.undo()
  }

  public setCanUndo(canundo: boolean): void {
    if (this.state.canundo !== !!canundo)
      this.setState({ canundo: !!canundo } as Pick<State, 'canundo'>)
  }

  public setCanTooltip(cantooltip: boolean): void {
    if (this.state.cantooltip !== cantooltip)
      this.setState({ cantooltip: !!cantooltip } as Pick<State, 'cantooltip'>)
  }

  protected getColorButtons({
    addclass,
    notransparent
  }: GetColorButtonsOptions): ColorButtonWheels {
    const colorwheel: React.JSX.Element[] = []
    const bcolorwheel: React.JSX.Element[] = []
    const fcolorwheel: React.JSX.Element[] = []

    if (!notransparent) {
      bcolorwheel.push(
        <ColorPickerButton
          toolbox={this}
          color={'#00000000'}
          addclass={addclass}
          pickerid={5}
          size={20}
          sizefac={1}
          alpha={0}
          key={'trans_bcol'}
          selected={this.state.bordercolor === '#00000000'}
        />
      )
      fcolorwheel.push(
        <ColorPickerButton
          toolbox={this}
          color={'#00000000'}
          strokecolor={this.state.bordercolor}
          addclass={addclass}
          pickerid={4}
          sizefac={1}
          alpha={0}
          key={'trans_fcol'}
          selected={this.state.fillcolor === '#00000000'}
        />
      )
    }
    // this.addChild(this.colorwheel);
    let it = 0
    for (it = 0; it < this.colorwheelcolors.length; it++) {
      const newcolorbutton = (
        <ColorPickerButton
          toolbox={this}
          color={this.colorwheelcolors[it]}
          addclass={addclass}
          pickerid={1}
          size={20}
          sizefac={1}
          alpha={1}
          key={it + '_col'}
          selected={this.state.pencolor === this.colorwheelcolors[it]}
        />
      )
      colorwheel.push(newcolorbutton)
      const newfcolorbutton = (
        <ColorPickerButton
          toolbox={this}
          color={this.colorwheelcolors[it]}
          strokecolor={this.state.pencolor}
          addclass={addclass}
          pickerid={4}
          sizefac={1}
          alpha={1}
          key={it + '_fcol'}
          selected={this.state.fillcolor === this.colorwheelcolors[it]}
        />
      )
      fcolorwheel.push(newfcolorbutton)
      const newbcolorbutton = (
        <ColorPickerButton
          toolbox={this}
          color={this.colorwheelcolors[it]}
          addclass={addclass}
          pickerid={5}
          size={20}
          sizefac={1}
          alpha={1}
          key={it + '_bcol'}
          selected={this.state.bordercolor === this.colorwheelcolors[it]}
        />
      )
      bcolorwheel.push(newbcolorbutton)
    }

    // this.colorwheel.arrangeButtons();
    const pensizewheel: React.JSX.Element[] = []

    const bbwidth = this.state.bbwidth || this.props.bbwidth

    for (it = 0; it < this.pensizesizes.length; it++) {
      const newcolorbutton = (
        <ColorPickerButton
          toolbox={this}
          color={'#ffffff'}
          addclass={addclass}
          pickerid={2}
          selected={
            this.state.pensize === this.pensizesizes[it] * 0.001 * bbwidth
          }
          size={this.pensizesizes[it] * 0.001 * bbwidth}
          mysize={this.pensizesizes[it] * 0.001 * bbwidth}
          sizefac={/* this.props.devicePixelRatio */ 1.0}
          alpha={1}
          key={it + '_pensize'}
        />
      )

      if (
        this.pensizesizes[it] *
          0.001 *
          (this.state.devicePixelRatio || this.props.devicePixelRatio) *
          bbwidth <
        0.5
      )
        continue

      pensizewheel.push(newcolorbutton)
    }

    // this.pensizewheel.arrangeButtons();
    const tmcolorwheel: React.JSX.Element[] = []

    for (it = 0; it < this.tmcolorwheelcolors.length; it++) {
      const newcolorbutton = (
        <ColorPickerButton
          toolbox={this}
          color={this.tmcolorwheelcolors[it]}
          addclass={addclass}
          pickerid={3}
          size={20}
          sizefac={1}
          alpha={0.5}
          key={it + '_tm_col'}
          selected={this.state.markercolor === this.tmcolorwheelcolors[it]}
        />
      )
      tmcolorwheel.push(newcolorbutton)
      const newfcolorbutton = (
        <ColorPickerButton
          toolbox={this}
          color={this.tmcolorwheelcolors[it] + '4c'}
          strokecolor={this.state.pencolor}
          addclass={addclass}
          pickerid={4}
          sizefac={1}
          alpha={1.0}
          key={it + '_tmfcol'}
          selected={this.state.fillcolor === this.tmcolorwheelcolors[it]}
        />
      )
      fcolorwheel.push(newfcolorbutton)
      const newbcolorbutton = (
        <ColorPickerButton
          toolbox={this}
          color={this.tmcolorwheelcolors[it] + '4c'}
          addclass={addclass}
          pickerid={5}
          sizefac={1}
          size={20}
          alpha={1.0}
          key={it + '_tmbcol'}
          selected={this.state.bordercolor === this.tmcolorwheelcolors[it]}
        />
      )
      bcolorwheel.push(newbcolorbutton)
    }
    return { colorwheel, pensizewheel, tmcolorwheel, bcolorwheel, fcolorwheel }
  }
}
