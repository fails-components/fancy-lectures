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
import { faMaximize, faArrowsAlt } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { IconCheck, IconX } from '@tabler/icons-react'
import React, { Component, Fragment } from 'react'
import { FailsIconButton } from '../widgets/failsiconbutton.tsx'

export type UtilBoxCorner = 'rightBottom' | 'leftTop'

export interface UtilBoxPosition {
  x: number
  y: number
}

export interface UtilBoxMovePosOptions {
  pos: UtilBoxPosition
  corner: UtilBoxCorner
}

export interface UtilBoxBlackboard {
  okButtonPressed: () => void
  cancelButtonPressed: () => void
  addFormPictureMovePos: (options: UtilBoxMovePosOptions) => void
}

export interface UtilBoxNotepad {
  blackboard?: React.RefObject<UtilBoxBlackboard | null>
}

export interface UtilBoxProps {
  bbwidth: number
  bbheight?: number
  notepad?: UtilBoxNotepad
  utilbox?: boolean
  corner: UtilBoxCorner
}

export interface UtilBoxState {
  activated: boolean
  posx: number
  posy: number
  activationTime: number | null
}

export class UtilBox extends Component<UtilBoxProps, UtilBoxState> {
  private movemodeactiv: boolean = false
  private moveid: number | undefined
  private lastmovetime: number = 0

  public constructor(props: UtilBoxProps) {
    super(props)

    this.state = {
      activated: false,
      posx: 0,
      posy: 0,
      activationTime: null
    }

    this.okButtonPressed = this.okButtonPressed.bind(this)
    this.cancelButtonPressed = this.cancelButtonPressed.bind(this)
    this.movePointerdown = this.movePointerdown.bind(this)
    this.movePointermove = this.movePointermove.bind(this)
    this.movePointerup = this.movePointerup.bind(this)
  }

  private blackboard(): UtilBoxBlackboard | undefined {
    if (this.props.notepad && this.props.notepad.blackboard)
      return this.props.notepad.blackboard.current ?? undefined
    return undefined
  }

  public reactivate(position: UtilBoxPosition): void {
    this.setState({
      posx: position.x,
      posy: position.y,
      activated: true,
      activationTime: Date.now()
    })
  }

  public setPosition(position: UtilBoxPosition): void {
    this.setState({
      posx: position.x,
      posy: position.y
    })
  }

  public deactivate(): void {
    this.setState({
      activated: false,
      activationTime: null
    })
  }

  private okButtonPressed(): void {
    this.blackboard()?.okButtonPressed()
    this.setState({ activated: false, activationTime: null })
  }

  private cancelButtonPressed(): void {
    this.blackboard()?.cancelButtonPressed()
    this.setState({ activated: false, activationTime: null })
  }

  private movePointerdown(event: React.PointerEvent<HTMLButtonElement>): void {
    // if (this.scrollmodeactiv && this.scrollid !== event.pointerId) return
    event.currentTarget.setPointerCapture(event.pointerId)
    this.movemodeactiv = true
    this.moveid = event.pointerId
    this.lastmovetime = Date.now() - 50
  }

  private movePointermove(event: React.PointerEvent<HTMLButtonElement>): void {
    // by pass for better smoothness
    const now = Date.now()
    if (
      this.movemodeactiv &&
      this.moveid === event.pointerId &&
      now - this.lastmovetime > 25
    ) {
      const pos: UtilBoxPosition = { x: event.clientX, y: event.clientY }
      this.blackboard()?.addFormPictureMovePos({
        pos,
        corner: this.props.corner
      })
      this.lastmovetime = now
    }
  }

  private movePointerup(event: React.PointerEvent<HTMLButtonElement>): void {
    if (this.movemodeactiv && this.moveid === event.pointerId) {
      // if (event.clientY) this.scrollboard(0, -event.clientY + this.mousescrolly)
      this.movemodeactiv = false
    }
  }

  public render(): React.JSX.Element {
    let okcancel: React.JSX.Element[] = []

    if (this.props.utilbox) {
      const okbutton = (
        <FailsIconButton
          icon={<IconCheck size={18} stroke={1.5} aria-hidden='true' />}
          key={1}
          color='failsSuccess'
          onClick={() => {
            if (
              this.state.activationTime !== null &&
              Date.now() - this.state.activationTime > 1000
            )
              this.okButtonPressed()
          }}
          className='tbChild'
        />
      )
      okcancel.push(okbutton)
    }

    const movebutton = (
      <FailsIconButton
        icon={
          <FontAwesomeIcon
            icon={this.props.utilbox ? faMaximize : faArrowsAlt}
          />
        }
        style={{
          touchAction: 'none'
        }}
        key={3}
        color='failsPrimary'
        onPointerDown={this.movePointerdown}
        onPointerMove={this.movePointermove}
        onPointerUp={this.movePointerup}
        className='tbChild moveButtonTransparent'
      />
    )
    okcancel.push(movebutton)

    if (this.props.utilbox) {
      const cancelbutton = (
        <FailsIconButton
          icon={<IconX size={18} stroke={1.5} aria-hidden='true' />}
          key={2}
          color='failsDanger'
          onClick={() => {
            if (
              this.state.activationTime !== null &&
              Date.now() - this.state.activationTime > 1000
            )
              this.cancelButtonPressed()
          }}
          className='tbChild'
        />
      )
      okcancel.push(cancelbutton)
    }

    okcancel = okcancel.map((ele, it) => (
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
              {okcancel}
            </div>
          </Fragment>
        )}
      </div>
    )
  }
}
