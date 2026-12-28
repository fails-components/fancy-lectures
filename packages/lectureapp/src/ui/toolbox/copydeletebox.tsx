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
import { Button, type ButtonProps } from 'primereact/button'
import React, { Component, Fragment } from 'react'

export interface CopyDeleteBoxPosition {
  x: number
  y: number
}

export interface CopyDeleteBoxBlackboard {
  deleteMagicButtonPressed: () => void
  copyMagicButtonPressed: () => void
}

export interface CopyDeleteBoxNotepad {
  getEditBlackboard?: () => CopyDeleteBoxBlackboard | null | undefined
}

export interface CopyDeleteBoxProps {
  bbwidth: number
  bbheight?: number
  notepad?: CopyDeleteBoxNotepad
}

export interface CopyDeleteBoxState {
  activated: boolean
  posx: number
  posy: number
  activationTime: number | null
}

export class CopyDeleteBox extends Component<
  CopyDeleteBoxProps,
  CopyDeleteBoxState
> {
  public constructor(props: CopyDeleteBoxProps) {
    super(props)

    this.state = {
      activated: false,
      posx: 0,
      posy: 0,
      activationTime: null
    }

    this.deleteButtonPressed = this.deleteButtonPressed.bind(this)
  }

  private blackboard(): CopyDeleteBoxBlackboard | undefined {
    if (this.props.notepad && this.props.notepad.getEditBlackboard)
      return this.props.notepad.getEditBlackboard() ?? undefined
    return undefined
  }

  public reactivate(position: CopyDeleteBoxPosition): void {
    this.setState({
      posx: position.x,
      posy: position.y,
      activated: true,
      activationTime: Date.now()
    })
  }

  public deactivate(): void {
    this.setState({
      activated: false,
      activationTime: null
    })
  }

  public setPosition(position: CopyDeleteBoxPosition): void {
    this.setState({
      posx: position.x,
      posy: position.y
    })
  }

  private deleteButtonPressed(): void {
    this.blackboard()?.deleteMagicButtonPressed()
    this.setState({ activated: false, activationTime: null })
  }

  private copyButtonPressed(): void {
    this.blackboard()?.copyMagicButtonPressed()
  }

  public render(): React.JSX.Element {
    let buttons: React.JSX.Element[] = []

    const ttopts: ButtonProps['tooltipOptions'] = {
      className: 'teal-tooltip',
      position: 'top',
      showDelay: 1000
    }

    const copybutton = (
      <Button
        icon='pi pi-copy'
        key={1}
        tooltip='Copy selected objects'
        tooltipOptions={ttopts}
        onClick={() => {
          if (
            this.state.activationTime !== null &&
            Date.now() - this.state.activationTime > 500
          )
            this.copyButtonPressed()
        }}
        className='p-button-raised p-button-rounded tbChild'
      />
    )

    buttons.push(copybutton)

    const deletebutton = (
      <Button
        icon='pi pi-trash'
        key={1}
        tooltip='Delete selected objects'
        tooltipOptions={ttopts}
        onClick={() => {
          if (
            this.state.activationTime !== null &&
            Date.now() - this.state.activationTime > 500
          )
            this.deleteButtonPressed()
        }}
        className='p-button-danger p-button-raised p-button-rounded tbChild'
      />
    )

    buttons.push(deletebutton)

    buttons = buttons.map((ele, it) => (
      <div className='p-mr-2 p-mb-2' id={String(it)} key={it}>
        {ele}
      </div>
    ))

    return (
      <div
        className='toolboxStatic'
        style={{
          position: 'absolute',
          top: this.state.posy * this.props.bbwidth + 'px',
          left: this.state.posx * this.props.bbwidth + 'px',
          zIndex: 200
        }}
      >
        {this.state.activated && (
          <Fragment>
            <div className='p-d-flex p-flex-wrap p-jc-center fadeMenu'>
              {buttons}
            </div>
          </Fragment>
        )}
      </div>
    )
  }
}
