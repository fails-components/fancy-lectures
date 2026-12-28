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
import {
  faEraser,
  faHighlighter,
  faPen,
  faUndoAlt
} from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
// eslint-disable-next-line import/extensions
import { Button, type ButtonProps } from 'primereact/button'
import { fiMagicwand } from '../icons/icons.tsx'
import {
  ToolHandling,
  type ToolHandlingBlackboard,
  type ToolHandlingProps,
  type ToolHandlingState
} from './toolhandling.tsx'
import React from 'react'

export interface NoteToolsNotepad {
  blackboardnotes?: React.RefObject<ToolHandlingBlackboard | null>
}

export interface NoteToolsProps extends ToolHandlingProps {
  getnotepad?: () => NoteToolsNotepad | null | undefined
  addclass?: string
  updateSizes: (options: { scrollheight: number }) => void
}

export interface NoteToolsState extends ToolHandlingState {
  bbheight?: number
}

export class NoteTools extends ToolHandling<NoteToolsProps, NoteToolsState> {
  private resizeeventlistener?: () => void

  public constructor(props: NoteToolsProps) {
    super(props)
    const initialState = {} as NoteToolsState
    this.setStateDefaults(initialState)
    initialState.devicePixelRatio = window.devicePixelRatio || 1.0
    this.state = initialState
  }

  protected blackboard(): ToolHandlingBlackboard | undefined {
    if (!this.props.getnotepad) return undefined
    const notepad = this.props.getnotepad()
    if (!notepad) return undefined

    if (!notepad.blackboardnotes) return undefined
    return notepad.blackboardnotes.current ?? undefined
  }

  public componentDidMount(): void {
    this.setDefaults()
    // select defaults after mount
    this.resizeeventlistener = () => {
      const iwidth = window.innerWidth
      const iheight = window.innerHeight

      this.props.updateSizes({ scrollheight: iheight / iwidth })
      this.setState({
        bbwidth: iwidth,
        bbheight: iheight,
        devicePixelRatio: window.devicePixelRatio || 1
      })
    }

    window.addEventListener('resize', this.resizeeventlistener)

    if (
      this.state.bbwidth !== window.innerWidth ||
      this.state.bbheight !== window.innerHeight
    ) {
      this.setState({
        bbwidth: window.innerWidth,
        bbheight: window.innerHeight,
        devicePixelRatio: window.devicePixelRatio || 1
      })
    }
  }

  public componentWillUnmount(): void {
    if (this.resizeeventlistener) {
      window.removeEventListener('resize', this.resizeeventlistener)
    }
  }

  public render(): React.JSX.Element[] {
    const ttopts: NonNullable<ButtonProps['tooltipOptions']> = {
      className: 'teal-tooltip',
      position: 'top',
      showDelay: 1000
    }

    if (!this.state.cantooltip) ttopts.disabled = true

    const addclass = this.props.addclass ?? ''

    const setclass =
      'p-button-secondary p-button-raised p-button-rounded ' + addclass

    const selbuttonclass = (cond: boolean, add?: string): string =>
      cond
        ? (add || '') + 'p-button-raised p-button-rounded ' + addclass
        : 'p-button-secondary p-button-raised p-button-rounded ' + addclass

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

    const maintools: React.JSX.Element[] = []
    maintools.push(penbutton)
    maintools.push(markerbutton)
    maintools.push(eraserbutton)
    maintools.push(magicbutton)
    if (this.state.canundo) maintools.push(undobutton)

    const { colorwheel, pensizewheel, tmcolorwheel } = this.getColorButtons({
      addclass: this.props.addclass
    })

    if (this.state.selectedButtonid === 5) {
      if (this.state.secondtoolstep === 1) {
        maintools.push(<div key='colorwheel'>{colorwheel} </div>)
      } else if (this.state.secondtoolstep === 2) {
        maintools.push(<div key='pensizewheel'>{pensizewheel} </div>)
      }
    }
    if (this.state.selectedButtonid === 4) {
      if (this.state.secondtoolstep === 1) {
        maintools.push(<div key='tmcolorwheel'>{tmcolorwheel} </div>)
      }
    }

    return maintools
  }
}
