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
import { faBars } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { IconInfoCircle, IconWindowMaximize } from '@tabler/icons-react'
import React from 'react'
import {
  fiFailsLogo,
  fiAddScreen,
  fiAddNotepad,
  fiBroadcastStart,
  fiWristBottomRight,
  fiWristMiddleRight,
  fiWristTopRight,
  fiWristTopLeft,
  fiWristMiddleLeft,
  fiWristBottomLeft
} from '../icons/icons.tsx'
import { FailsIconButton } from './failsiconbutton.tsx'

export type WristPosition = 0 | 1 | 2 | 3 | 4 | 5

export interface ShortcutsMessageParentState {
  avinterfaceStarted?: boolean
  avinterfaceHidden?: boolean
}

export interface ShortcutsMessageParent {
  state?: ShortcutsMessageParentState
  toggleFullscreen: (
    event: React.MouseEvent<HTMLButtonElement>
  ) => void | Promise<void>
  onOpenNewScreen: (
    event: React.MouseEvent<HTMLButtonElement>
  ) => void | Promise<void>
  onOpenNewNotepad: (
    event: React.MouseEvent<HTMLButtonElement>
  ) => void | Promise<void>
  startUpAVinterface: () => void
  selectWrist: (pos: WristPosition) => void
}

export interface ShortcutsMessageProps {
  parent: ShortcutsMessageParent
  hasMedia?: boolean
}

export interface ShortcutsMessageState {
  avinterfaceStarted: boolean
}

export class ShortcutsMessage extends React.Component<
  ShortcutsMessageProps,
  ShortcutsMessageState
> {
  constructor(props: ShortcutsMessageProps) {
    super(props)
    this.state = { avinterfaceStarted: false }
  }

  render(): React.ReactElement {
    return (
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
        <IconInfoCircle
          size={24}
          stroke={1.5}
          style={{ marginTop: '4px', flexShrink: 0 }}
          aria-hidden='true'
        />
        <div style={{ flex: 1 }}>
          <h2 style={{ margin: '0.25rem 0' }}>
            <div className='p-d-flex'>
              <div className='p-mr-2'>{fiFailsLogo} </div>
              <div className='p-mr-2'>Welcome!</div>
            </div>
          </h2>
          <h3 style={{ margin: '0.5rem 0' }}> Common initial tasks</h3>
          <div className='p-grid p-align-center'>
            <div className='p-col-9'>Toggle fullscreen:</div>
            <div className='p-col-3'>
              <FailsIconButton
                icon={
                  <IconWindowMaximize
                    size={18}
                    stroke={1.5}
                    aria-hidden='true'
                  />
                }
                id='bt-fullscreen'
                color='failsPrimary'
                variant='outline'
                raised={false}
                className='p-m-1'
                aria-label='Toggle fullscreen'
                onClick={this.props.parent.toggleFullscreen}
              />
            </div>
          </div>
          <div className='p-grid p-align-center'>
            <div className='p-col-9'>Open screen (for showing):</div>
            <div className='p-col-3'>
              <FailsIconButton
                icon={fiAddScreen}
                id='bt-screen'
                color='failsPrimary'
                variant='outline'
                raised={false}
                className='p-m-1'
                aria-label='Open screen'
                onClick={this.props.parent.onOpenNewScreen}
              />
            </div>
          </div>
          <div className='p-grid p-align-center'>
            <div className='p-col-9'>Open notepad (for writing):</div>
            <div className='p-col-3'>
              <FailsIconButton
                icon={fiAddNotepad}
                id='bt-notepad'
                color='failsPrimary'
                variant='outline'
                raised={false}
                className='p-m-1'
                aria-label='Open notepad'
                onClick={this.props.parent.onOpenNewNotepad}
              />
            </div>
          </div>
          {!(
            (this.props.parent?.state?.avinterfaceStarted &&
              !this.props.parent?.state?.avinterfaceHidden) ||
            this.state.avinterfaceStarted
          ) &&
            this.props.hasMedia && (
              <div className='p-grid p-align-center'>
                <div className='p-col-9'>Start up Audio/Video broadcast:</div>
                <div className='p-col-3'>
                  <FailsIconButton
                    icon={fiBroadcastStart}
                    id='bt-broadcast'
                    color='failsPrimary'
                    variant='outline'
                    raised={false}
                    className='p-m-1'
                    aria-label='Start Audio/Video broadcast'
                    onClick={() => {
                      this.props.parent.startUpAVinterface()
                      this.setState({ avinterfaceStarted: true })
                    }}
                  />
                </div>
              </div>
            )}
          <div className='p-grid p-align-center'>
            <div className='p-col-12'>Select your wrist position:</div>
            <div
              className='p-col-12'
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: '6px',
                alignItems: 'center'
              }}
            >
              <FailsIconButton
                icon={fiWristBottomRight}
                id='bt-wrist-0'
                color='failsPrimary'
                variant='outline'
                raised={false}
                aria-label='Wrist bottom right'
                onClick={() => {
                  this.props.parent.selectWrist(0)
                }}
              />
              <FailsIconButton
                icon={fiWristMiddleRight}
                id='bt-wrist-1'
                color='failsPrimary'
                variant='outline'
                raised={false}
                aria-label='Wrist middle right'
                onClick={() => {
                  this.props.parent.selectWrist(1)
                }}
              />
              <FailsIconButton
                icon={fiWristTopRight}
                id='bt-wrist-2'
                color='failsPrimary'
                variant='outline'
                raised={false}
                aria-label='Wrist top right'
                onClick={() => {
                  this.props.parent.selectWrist(2)
                }}
              />
              <FailsIconButton
                icon={fiWristTopLeft}
                id='bt-wrist-3'
                color='failsPrimary'
                variant='outline'
                raised={false}
                aria-label='Wrist top left'
                onClick={() => {
                  this.props.parent.selectWrist(3)
                }}
              />
              <FailsIconButton
                icon={fiWristMiddleLeft}
                id='bt-wrist-4'
                color='failsPrimary'
                variant='outline'
                raised={false}
                aria-label='Wrist middle left'
                onClick={() => {
                  this.props.parent.selectWrist(4)
                }}
              />
              <FailsIconButton
                icon={fiWristBottomLeft}
                id='bt-wrist-5'
                color='failsPrimary'
                variant='outline'
                raised={false}
                aria-label='Wrist bottom left'
                onClick={() => {
                  this.props.parent.selectWrist(5)
                }}
              />
            </div>
          </div>
          see <FontAwesomeIcon icon={faBars} /> for more.
        </div>
      </div>
    )
  }
}
