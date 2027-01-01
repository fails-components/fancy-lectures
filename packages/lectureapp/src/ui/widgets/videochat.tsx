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
import { faTv, faVolumeXmark } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { IconBan, IconInfoCircle, IconX } from '@tabler/icons-react'
import React from 'react'
import {
  VideoControl,
  type AVState,
  type SpeakerSet
} from '@fails-components/avreactwidgets'
import { ConfirmPopoverButton } from './confirmpopoverbutton.tsx'
import { FailsIconButton } from './failsiconbutton.tsx'

export type VideoChatCloseCallback = () => void
export type VideoChatCloseHookCallback = () => void
export type VideoChatBlockChatCallback = () => void
export type VideoChatProcessAVCallback = () => void

export interface VideoChatProps {
  id: string
  displayName: string
  userhash: string
  onClose: VideoChatCloseCallback
  initialAvstate?: AVState
  speakerset?: SpeakerSet
  processAV?: VideoChatProcessAVCallback
  closeHook?: VideoChatCloseHookCallback
  blockChat?: VideoChatBlockChatCallback
}

export interface VideoChatState {
  avstate?: AVState
  videoid?: string
  audioids?: string[]
}

export class VideoChat extends React.Component<VideoChatProps, VideoChatState> {
  constructor(props: VideoChatProps) {
    super(props)
    this.state = {
      avstate: props.initialAvstate,
      videoid: undefined,
      audioids: undefined
    }
  }

  closeChat(): void {
    this.props.onClose()
  }

  informAvstate(avstate: AVState | undefined): void {
    this.setState({ avstate })
  }

  turnVideoOn(on: boolean): void {
    if (on && this.state.videoid !== this.props.id)
      this.setState({
        videoid: this.props.id
      })
  }

  turnAudioOn(on: boolean): void {
    if (on && this.state.audioids?.length !== 1)
      this.setState({
        audioids: [this.props.id]
      })
  }

  componentDidUpdate(
    _prevProps: VideoChatProps,
    prevState: VideoChatState
  ): void {
    const prevAudioids = prevState.audioids
    const audioids = this.state.audioids
    const audioidsChanged =
      prevAudioids !== audioids &&
      (!prevAudioids ||
        !audioids ||
        prevAudioids.length !== audioids.length ||
        prevAudioids.some((ele, ind) => ele !== audioids[ind]))
    if (audioidsChanged) {
      if (this.props.processAV) this.props.processAV()
    }
  }

  getListAudio(): string[] | undefined {
    return this.state.audioids
  }

  render(): React.ReactElement {
    const style: React.CSSProperties = {
      left: '0vw',
      top: '0vh',
      position: 'relative'
    }

    return (
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
        <IconInfoCircle
          size={24}
          stroke={1.5}
          style={{ marginTop: '4px', flexShrink: 0 }}
          aria-hidden='true'
        />
        <div style={{ flex: 1 }}>
          <div className='buttonheadinggroup' key='buttonheading'>
            <h3 style={{ margin: '0.25rem 0' }}>
              {'A/V from ' + this.props.displayName}{' '}
            </h3>
          </div>
          <div className='m-0 buttonbarparent' style={style}>
            <VideoControl
              id={this.props.id}
              videoid={this.state.videoid}
              receiveOnly={true}
              nobuttonbar={true}
              speakerset={this.props.speakerset}
              avstate={this.state?.avstate}
            ></VideoControl>
          </div>

          <div className='p-grid p-align-center' style={{ marginTop: '6px' }}>
            <div
              className='p-col-7'
              style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}
            >
              {this.props.closeHook && (
                <FailsIconButton
                  icon={<IconX size={18} stroke={1.5} aria-hidden='true' />}
                  key='closevideoquestion'
                  color='failsDanger'
                  variant='outline'
                  raised={false}
                  openDelay={0}
                  tooltip='Close Videoquestion for all users'
                  onClick={this.props.closeHook}
                />
              )}
              <ConfirmPopoverButton
                icon={<IconBan size={18} stroke={1.5} aria-hidden='true' />}
                key='blockchat'
                color='failsDanger'
                variant='outline'
                tooltip='Block user from future messages'
                message={
                  'Do you want to block ' +
                  this.props.displayName +
                  ' from sending messages for the remaining session!'
                }
                onAccept={this.props.blockChat}
              />
              <ConfirmPopoverButton
                icon={
                  <IconInfoCircle size={18} stroke={1.5} aria-hidden='true' />
                }
                key='forensic'
                color='failsDanger'
                variant='outline'
                tooltip='Forensic report about user'
                acceptLabel='Ok'
                alertOnly
                message={
                  <div style={{ width: '30vw' }}>
                    {'Forensic report: userhash: ' +
                      this.props.userhash +
                      ' Displayname: ' +
                      this.props.displayName +
                      '" You can copy and paste this and send it to your admin as evidence!'}
                  </div>
                }
              />
            </div>
            <div className='p-col'>
              {!this.state?.avstate?.playback?.video && (
                <React.Fragment>
                  {' '}
                  <FontAwesomeIcon icon={faTv} /> off.
                </React.Fragment>
              )}
              {!this.state?.avstate?.playback?.audio && (
                <React.Fragment>
                  {' '}
                  <FontAwesomeIcon icon={faVolumeXmark} /> off.
                </React.Fragment>
              )}
            </div>
          </div>
        </div>
      </div>
    )
  }
}

export interface VideoChatSenderProps {
  id?: string
  onClose: VideoChatCloseCallback
  closeHook?: VideoChatCloseHookCallback
}

export class VideoChatSender extends React.Component<VideoChatSenderProps> {
  closeChat(): void {
    this.props.onClose()
  }

  render(): React.ReactElement {
    const style: React.CSSProperties = {
      left: '0vw',
      top: '0vh',
      position: 'relative'
    }
    // props.id is for sending stuff
    return (
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
        <IconInfoCircle
          size={24}
          stroke={1.5}
          style={{ marginTop: '4px', flexShrink: 0 }}
          aria-hidden='true'
        />
        <div style={{ flex: 1 }}>
          <div className='buttonheadinggroup' key='buttonheading'>
            <h3 style={{ margin: '0.25rem 0' }}> A/V Question</h3>
          </div>
          <div className='m-0 buttonbarparent' style={style}>
            <VideoControl
              id={this.props.id}
              videoid={this.props.id}
              sendOnly={true}
              noScreencast={true}
            ></VideoControl>
          </div>
          <div className='p-grid p-align-center' style={{ marginTop: '6px' }}>
            <div className='p-col-7'>
              {this.props.closeHook && (
                <FailsIconButton
                  icon={<IconX size={18} stroke={1.5} aria-hidden='true' />}
                  key='closevideoquestion'
                  color='failsDanger'
                  variant='outline'
                  raised={false}
                  openDelay={0}
                  tooltip='Close Videoquestion'
                  onClick={this.props.closeHook}
                />
              )}
            </div>
          </div>
        </div>
      </div>
    )
  }
}
