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
import type {
  ChatQuestionIncomingPayload,
  VideoQuestionPayload
} from '@fails-components/data/socket-api-types'
import { faLock, faRetweet } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { IconBan, IconInfoCircle } from '@tabler/icons-react'
import React from 'react'
import { fiEyeOn, fiEyeOff, fiVideoQuestionPermit } from '../icons/icons.tsx'
import { ConfirmPopoverButton } from './confirmpopoverbutton.tsx'
import { FailsIconButton } from './failsiconbutton.tsx'

export interface ChatMessageResendOptions {
  resend: boolean
  sender?: string
  text: string
}

export type AllowVideoQuestionCallback = (data: VideoQuestionPayload) => void
export type BlockChatCallback = () => void
export type SendMessageCallback = (options: ChatMessageResendOptions) => void

export interface ChatMessageProps {
  data: ChatQuestionIncomingPayload
  latex: React.ReactNode
  text?: string
  isEncrypted?: boolean
  resend?: boolean
  showSendername?: boolean
  senderName?: string
  noHideName?: boolean
  noBlockUser?: boolean
  noForensicReport?: boolean
  videoQuestion?: boolean
  allowVideoquestion?: AllowVideoQuestionCallback
  blockChat?: BlockChatCallback
  sendMessageHandler?: SendMessageCallback
}

export interface ChatMessageState {
  hideName: boolean
  videoQuestionSend: boolean
  messageResend: boolean
}

export class ChatMessage extends React.Component<
  ChatMessageProps,
  ChatMessageState
> {
  constructor(props: ChatMessageProps) {
    super(props)
    this.state = {
      hideName: true,
      videoQuestionSend: false,
      messageResend: false
    }
  }

  render(): React.ReactElement {
    let displayname: string | undefined
    const data = this.props.data
    if (data.displayname) {
      if (this.state.hideName && !this.props.noHideName) {
        displayname = data.displayname.replace(/[a-z]/g, '*')
      } else {
        displayname = data.displayname
      }
    }
    const isEncrypted = this.props.isEncrypted
    const sendMessageHandler = this.props.sendMessageHandler
    let topline: string = (displayname ?? '') + ':'
    if (this.props.resend) {
      let toadd = 'Shared by ' + displayname
      if (this.props.senderName && this.props.showSendername) {
        toadd += ' from ' + this.props.senderName
      }
      toadd += ':'
      topline = toadd
    }

    return (
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
        <IconInfoCircle
          size={24}
          stroke={1.5}
          style={{ marginTop: '4px', flexShrink: 0 }}
          key='messicon'
          aria-hidden='true'
        />
        <div style={{ flex: 1 }} key='messkey'>
          {displayname && (
            <div className='buttonheadinggroup'>
              <h3 style={{ margin: '0.25rem 0' }}>{topline} </h3>
              {!this.props.noHideName && (
                <FailsIconButton
                  icon={!this.state.hideName ? fiEyeOn : fiEyeOff}
                  color='failsPrimary'
                  variant='subtle'
                  raised={false}
                  className='p-m-1'
                  aria-label='Toggle sender name visibility'
                  onClick={() =>
                    this.setState({ hideName: !this.state.hideName })
                  }
                />
              )}
            </div>
          )}
          <div>{this.props.latex}</div>
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: '8px',
              marginTop: '6px'
            }}
          >
            {this.props.videoQuestion && !this.state.videoQuestionSend && (
              <FailsIconButton
                icon={fiVideoQuestionPermit}
                key='broadcast'
                color='failsSuccess'
                variant='outline'
                raised={false}
                openDelay={0}
                tooltip='Allow audio/video transmission.'
                onClick={() => {
                  if (
                    this.props.allowVideoquestion &&
                    data?.videoquestion?.id &&
                    data.userhash
                  ) {
                    this.props.allowVideoquestion({
                      id: data.videoquestion.id,
                      displayname: displayname ?? 'Unknown',
                      userhash: data.userhash
                    })
                    this.setState({ videoQuestionSend: true })
                  } else {
                    console.error(
                      'Cannot allow video question: missing handler, videoquestion id, or userhash',
                      data
                    )
                  }
                }}
              />
            )}
            {!this.props.noBlockUser && (
              <ConfirmPopoverButton
                icon={<IconBan size={18} stroke={1.5} aria-hidden='true' />}
                key='blockchat'
                color='failsDanger'
                variant='outline'
                tooltip='Block user from future messages'
                message={
                  'Do you want to block ' +
                  data.displayname +
                  ' from sending messages for the remaining session!'
                }
                onAccept={this.props.blockChat}
              />
            )}
            {!this.props.noForensicReport && (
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
                      data.userhash +
                      ' Displayname: ' +
                      data.displayname +
                      ' Message: "' +
                      data.text +
                      '" You can copy and paste this and send it to your admin as evidence!'}
                  </div>
                }
              />
            )}
            {sendMessageHandler && !this.state.messageResend && (
              <FailsIconButton
                icon={<FontAwesomeIcon icon={faRetweet} />}
                key='resend'
                color='failsPrimary'
                variant='outline'
                raised={false}
                openDelay={0}
                tooltip='Resend message to all notes'
                onClick={() => {
                  sendMessageHandler({
                    resend: true,
                    sender: displayname,
                    text: this.props.text ?? ''
                  })
                  this.setState({ messageResend: true })
                }}
              />
            )}
            {isEncrypted && (
              <FailsIconButton
                icon={<FontAwesomeIcon icon={faLock} />}
                key='e2e'
                color='failsPrimary'
                variant='outline'
                raised={false}
                openDelay={0}
                tooltip='Message was E2E encrypted!'
              />
            )}
          </div>
        </div>
      </div>
    )
  }
}
