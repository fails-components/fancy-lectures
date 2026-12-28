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
// eslint-disable-next-line import/extensions
import { Button, type ButtonProps } from 'primereact/button'
// eslint-disable-next-line import/extensions
import { confirmPopup } from 'primereact/confirmpopup'
import React from 'react'
import { fiEyeOn, fiEyeOff, fiVideoQuestionPermit } from '../icons/icons.tsx'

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
    const ttopts: ButtonProps['tooltipOptions'] = {
      className: 'teal-tooltip',
      position: 'top'
    }
    let topline: string = (displayname ?? '') + ':'
    if (this.props.resend) {
      let toadd = 'Shared by ' + displayname
      if (this.props.senderName && this.props.showSendername) {
        toadd += ' from ' + this.props.senderName
      }
      toadd += ':'
      topline = toadd
    }

    const retobj = (
      <React.Fragment>
        <span
          className='p-toast-message-icon pi pi-info-circle'
          key='messicon'
        ></span>
        <div className='p-toast-message-text' key='messkey'>
          {displayname && (
            <div className='buttonheadinggroup'>
              <h3>{topline} </h3>
              {!this.props.noHideName && (
                <Button
                  icon={!this.state.hideName ? fiEyeOn : fiEyeOff}
                  className='p-button-primary p-button-text p-button-rounded p-m-2'
                  onClick={() =>
                    this.setState({ hideName: !this.state.hideName })
                  }
                />
              )}
            </div>
          )}
          {this.props.latex}
          <br></br>
          {this.props.videoQuestion && !this.state.videoQuestionSend && (
            <Button
              icon={fiVideoQuestionPermit}
              key='broadcast'
              className='p-button-success p-button-outlined p-button-rounded p-m-2'
              tooltip='Allow audio/video transmission.'
              tooltipOptions={ttopts}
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
            <Button
              icon='pi pi-ban'
              key='blockchat'
              className='p-button-danger p-button-outlined p-button-rounded p-m-2'
              tooltip='Block user from future messages'
              tooltipOptions={ttopts}
              onClick={(event) => {
                confirmPopup({
                  target: event.currentTarget,
                  message:
                    'Do you want to block ' +
                    data.displayname +
                    ' from sending messages for the remaining session!',
                  icon: 'pi pi-exclamation-triangle',
                  accept: this.props.blockChat
                })
              }}
            />
          )}
          {!this.props.noForensicReport && (
            <Button
              icon='pi pi-info-circle'
              className='p-button-danger p-button-outlined p-button-rounded p-m-2'
              tooltip='Forensic report about user'
              key='forensic'
              tooltipOptions={ttopts}
              onClick={(event) => {
                confirmPopup({
                  target: event.currentTarget,
                  message: (
                    <div style={{ width: '30vw' }}>
                      {'Forensic report: userhash: ' +
                        data.userhash +
                        ' Displayname: ' +
                        data.displayname +
                        ' Message: "' +
                        data.text +
                        '" You can copy and paste this and send it to your admin as evidence!'}
                    </div>
                  ),
                  acceptLabel: 'Ok',
                  rejectClassName: 'hiddenButton',
                  icon: 'pi pi-exclamation-triangle'
                })
              }}
            />
          )}
          {sendMessageHandler && !this.state.messageResend && (
            <Button
              icon={<FontAwesomeIcon icon={faRetweet} />}
              key='resend'
              className='p-button-message p-button-outlined p-button-rounded p-m-2'
              tooltip='Resend message to all notes'
              onClick={() => {
                sendMessageHandler({
                  resend: true,
                  sender: displayname,
                  text: this.props.text ?? ''
                })
                this.setState({ messageResend: true })
              }}
              tooltipOptions={ttopts}
            />
          )}
          {isEncrypted && (
            <Button
              icon={<FontAwesomeIcon icon={faLock} />}
              key='e2e'
              className='p-button-message p-button-outlined p-button-rounded p-m-2'
              tooltip='Message was E2E encrypted!'
              tooltipOptions={ttopts}
            />
          )}
        </div>
      </React.Fragment>
    )
    return retobj
  }
}
