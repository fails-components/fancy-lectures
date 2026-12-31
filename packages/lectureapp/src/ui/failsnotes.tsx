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

import { faFilePen } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
// eslint-disable-next-line import/extensions
import { Button } from 'primereact/button'
// eslint-disable-next-line import/extensions
import { Chart } from 'primereact/chart'
// eslint-disable-next-line import/extensions
import { Checkbox, type CheckboxProps } from 'primereact/checkbox'
// eslint-disable-next-line import/extensions
import { confirmDialog } from 'primereact/confirmdialog'
// eslint-disable-next-line import/extensions
import { Dialog } from 'primereact/dialog'
// eslint-disable-next-line import/extensions
import { InputText } from 'primereact/inputtext'
// eslint-disable-next-line import/extensions
import { InputTextarea } from 'primereact/inputtextarea'
// eslint-disable-next-line import/extensions
import { OverlayPanel } from 'primereact/overlaypanel'
// eslint-disable-next-line import/extensions
import { Toast, type ToastMessageContentProps } from 'primereact/toast'
import type TooltipOptions from 'primereact/tooltip/tooltipoptions'
import React from 'react'
import {
  FloatingVideo,
  AVVideoRender,
  VideoControl
} from '@fails-components/avreactwidgets'
import type {
  PollResultEntry,
  StartPollIncomingPayload
} from '@fails-components/data/socket-api-types'
import type { SocketInterface } from '../socket/interface.ts'
import {
  FailsBasis,
  type FailsBasisProps,
  type FailsBasisState
} from './failsbasis.tsx'
import {
  fiScreenCast,
  fiNotes,
  fiReceiveStart,
  fiFailsLogo,
  fiVideoQuestionOn,
  fiVideoQuestionOff
} from './icons/icons.tsx'
import failsLogo from './logo/logo2.svg'
import failsLogoExp from './logo/logo2exp.svg'
import { maybeUseLatex, convertToLatex, detectLatex } from './misc/latex.tsx'
import type { StoredLecture } from './notepad/dbmanager.ts'
import { NoteScreenBase } from './notepad/notepad.tsx'
import { NoteTools } from './toolbox/index.ts'
import { ChatMessage } from './widgets/chatmessage.tsx'
import { VideoChatSender } from './widgets/videochat.tsx'

export type FailsNotesPresActivity = 'draw' | 'screen'

export type FailsNotesPollTask = 1 | 2

type CheckboxChangeEvent = Parameters<NonNullable<CheckboxProps['onChange']>>[0]

interface NotesmodeEnterDialogOptions {
  persist?: boolean
  tryPersist?: boolean
  persistGranted?: boolean
}

interface PollChartDataset {
  data: PollResultEntry['data'][]
  label: string
  type: 'bar'
  backgroundColor: string
  borderColor: string
  borderDash: number[]
  fill: boolean
}

interface PollChartData {
  labels: string[]
  datasets: PollChartDataset[]
}

export interface FailsNotesState extends FailsBasisState {
  lectdetail: StoredLecture | null
  pageoffset: number
  scrollunlock: boolean
  notesmode: boolean
  notesmodeEDiaShown?: boolean
  chattext: string
  sendingChat?: boolean
  videoquestion: boolean
  presActivity: FailsNotesPresActivity
  unlockPresActivity?: FailsNotesPresActivity
  screenshareScreenAVId?: string
  polltask?: FailsNotesPollTask
  curpoll?: StartPollIncomingPayload
  votesel?: string | string[]
  pollCanVote?: boolean
  polldata?: PollResultEntry[]
  pollballotid?: string
  pollerror?: string
}

export class FailsNotes extends FailsBasis<FailsBasisProps, FailsNotesState> {
  private readonly notetools: React.RefObject<NoteTools | null>
  private chatop: OverlayPanel | null = null
  private ossinfo: OverlayPanel | null = null

  public constructor(props: FailsBasisProps) {
    super(props)
    // this.state = {} move to parent
    this.state = {
      ...this.state,
      casttoscreens: false, // may be move to base class
      blackbackground: true,
      lectdetail: null,
      pageoffset: 0,
      scrollunlock: false,
      notesmode: false,
      chattext: '',
      videoquestion: false,
      presActivity: 'draw'
    }

    this.notetools = React.createRef<NoteTools | null>()

    this.toggleScrollUnlock = this.toggleScrollUnlock.bind(this)
    this.sendChatMessage = this.sendChatMessage.bind(this)
    this.onVoteSel = this.onVoteSel.bind(this)
    this.onCastvote = this.onCastvote.bind(this)
    this.informDraw = this.informDraw.bind(this)

    this.drawActivityMonitor = this.drawActivityMonitor.bind(this)
    this.screenShareActivity = this.screenShareActivity.bind(this)
  }

  public componentDidMount(): void {
    console.log('Component mount FailsNotes')
    this.socket.connectNotes()
    this.initializeNotesSocket(this.socket)
    this.commonMount()
  }

  public componentDidUpdate(
    prevProps: FailsBasisProps,
    prevState: FailsNotesState,
    snapshot?: unknown
  ): void {
    this.commonDidUpdate(prevProps, prevState, snapshot)
  }

  public componentWillUnmount(): void {
    console.log('Component unmount FailsNotes')
    this.socket.disconnect()
    this.commonUnmount()
  }

  private initializeNotesSocket(notessocket: SocketInterface): void {
    this.initializeCommonSocket(notessocket)
    // TODO convert to react
    notessocket.on('lecturedetail', (data) => {
      console.log('got lecture detail', data)
      const lectureuuid = this.decodedToken()?.lectureuuid
      if (!lectureuuid) {
        console.error(
          'FailsNotes.initializeNotesSocket: missing lectureuuid in token for lecturedetail'
        )
        return
      }
      this.setState({
        lectdetail: { ...data, uuid: lectureuuid }
      })
    })

    notessocket.on('connect', (data) => {
      // todo imform size
      this.setState({ id: this.socket.id })
      console.log('notessocket connect', data)
    })

    notessocket.on('disconnect', () => {
      console.log('notessocket disconnect')
      // clear polling
      this.setState({
        polltask: undefined,
        curpoll: undefined,
        votesel: [],
        polldata: undefined,
        pollballotid: undefined,
        pollerror: undefined
      })
      if (this.activeVideoQuestion) {
        this.activeVideoQuestion.closeChat()
        delete this.activeVideoQuestion
      }
    })

    notessocket.on('startPoll', (data) => {
      console.log('startpoll incoming', data)
      let canVote = true
      if (typeof data.canVote !== 'undefined') {
        canVote = data.canVote
      }
      if (typeof data.participants !== 'undefined') {
        const userHash = this.socket.getNetworkUserHash()
        canVote &&=
          userHash !== undefined && data.participants.includes(userHash)
      }

      this.setState({
        polltask: canVote ? 1 : 2,
        curpoll: data,
        votesel: canVote ? [] : undefined,
        pollCanVote: canVote,
        polldata: undefined,
        pollballotid: undefined,
        pollerror: undefined
      })
    })

    notessocket.on('finishPoll', (data) => {
      console.log('finishpoll incoming', data)

      this.setState({
        polltask: 2,
        votesel: undefined,
        polldata: data.result
      })
    })

    notessocket.on('chatquestion', async (data) => {
      console.log('Incoming chat', data)
      let { text } = data
      const {
        encData,
        iv,
        keyindex,
        resend = false,
        showSendername = false
      } = data
      let isEncrypted = false
      try {
        if (text === 'Encrypted' && encData && iv && keyindex !== undefined) {
          isEncrypted = true
          const decoder = new TextDecoder()
          const key = await this.keystore.getKey(
            keyindex,
            FailsBasis.CHAT_KEY_TIMEOUT_MS
          )
          const decdata = await globalThis.crypto.subtle.decrypt(
            {
              name: 'AES-GCM',
              iv: new Uint8Array(iv)
            },
            key.e2e,
            encData
          )
          text = decoder.decode(decdata)
        }
      } catch (error) {
        console.log('Error in chatquestion', error)
        text = 'Error: receiving/decrypting chat: ' + error
      }
      let senderName: string | undefined
      if (resend) {
        const splitind = text.indexOf(':\n')
        if (splitind !== -1) {
          senderName = text.substring(0, splitind)
          text = text.substring(splitind + 2)
        }
      }
      const retobj = (
        <ChatMessage
          data={data}
          latex={convertToLatex(text)}
          resend={!!resend}
          showSendername={!!showSendername}
          senderName={senderName}
          isEncrypted={isEncrypted}
          noHideName
          noBlockUser
          noForensicReport
        />
      )
      if (this.toast) {
        this.toast.show({ severity: 'info', content: retobj, sticky: true })
      } else {
        console.error(
          'FailsNotes.initializeNotesSocket: toast ref is not available for chatquestion'
        )
      }
    })
  }

  private informDraw(): void {
    if (!this.state.scrollunlock) {
      if (!this.noteref) {
        console.error('FailsNotes.informDraw: noteref is not available')
        return
      }
      const curoffset = this.noteref.calcCurpos()
      this.setState((state) => {
        if (!state.scrollunlock) {
          return {
            scrollunlock: !state.scrollunlock,
            pageoffset: curoffset,
            unlockPresActivity: state.presActivity
          }
        }
        return null
      })
    }
  }

  private drawActivityMonitor(): void {
    if (this.state.presActivity !== 'draw') {
      this.setState({ presActivity: 'draw' })
    }
  }

  protected override screenShareActivity(sid: string): void {
    if (!this.state.avinterfaceStarted || !this.state.supportedMedia.videoin)
      return
    // screen should only work, if audio/video screen sharing is activated
    if (this.state.presActivity !== 'screen') {
      this.setState({ presActivity: 'screen', screenshareScreenAVId: sid })
    } else {
      if (this.state.screenshareScreenAVId !== sid)
        this.setState({ screenshareScreenAVId: sid })
    }
  }

  private toggleScrollUnlock(): void {
    if (!this.noteref) {
      console.error('FailsNotes.toggleScrollUnlock: noteref is not available')
      return
    }
    const curoffset = this.noteref.calcCurpos()

    this.setState((state) => {
      if (state.scrollunlock) {
        return {
          scrollunlock: !state.scrollunlock,
          pageoffset: 0,
          unlockPresActivity: state.unlockPresActivity
        }
      } else {
        return {
          scrollunlock: !state.scrollunlock,
          pageoffset: curoffset,
          unlockPresActivity: state.presActivity
        }
      }
    })
  }

  protected override startVideoQuestion(): void {
    // First we should not do this several times
    if (!this.activeVideoQuestion) {
      const retobj = (args: ToastMessageContentProps) => {
        return (
          <VideoChatSender
            ref={(el2) => {
              this.activeVideoQuestion = el2
            }}
            onClose={args.onClose}
            id={this.state.id}
            closeHook={() => {
              if (this.activeVideoQuestion) {
                this.activeVideoQuestion.closeChat()
                delete this.activeVideoQuestion
              }
              this.sendCloseVideoQuestionSender()
            }}
          />
        )
      }

      if (this.toast) {
        this.toast.show({
          severity: 'info',
          content: retobj,
          sticky: true,
          closable: false
        })
      } else {
        console.error(
          'FailsNotes.startVideoQuestion: toast ref is not available'
        )
      }
    }
  }

  private sendCloseVideoQuestionSender(): void {
    this.netSendSocket('closevideoquestion') // no data the handler know me
  }

  private sendChatMessage(): void {
    if (this.state.sendingChat) return
    const chattext = this.state.chattext
    const videoquestion = this.state.videoquestion ? true : undefined
    this.setState({ sendingChat: true })
    this.chatop?.hide()
    void this.sendChatMessageInt({ chattext, videoquestion })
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
  }

  private onVoteSel(e: CheckboxChangeEvent): void {
    console.log('onVoteSel', e, this.state.votesel)
    if (!this.state.curpoll || typeof e.value !== 'string') return
    const value = e.value
    if (this.state.curpoll.multi) {
      if (e.checked) {
        this.setState((state) => {
          const prev = Array.isArray(state.votesel) ? state.votesel : []
          return { votesel: [...prev, value] }
        })
      } else
        this.setState((state) => {
          const prev = Array.isArray(state.votesel) ? state.votesel : []
          return { votesel: prev.filter((item) => item !== value) }
        })
    } else {
      if (e.checked) this.setState({ votesel: value })
    }
  }

  private async onCastvote(): Promise<void> {
    const { votesel, curpoll } = this.state
    if (!curpoll || votesel === undefined) {
      console.error(
        'FailsNotes.onCastvote: missing current poll or vote selection',
        curpoll,
        votesel
      )
      return
    }
    this.setState({ polltask: 2, votesel: undefined })
    const ret = await this.socket.castVote({
      selection: votesel,
      pollid: curpoll.id
    })

    console.log('cast vote incl ballot id', ret)
    this.setState({ pollballotid: ret.ballot, pollerror: ret.error })
  }

  private onNotesmodeEnterDialog({
    persist,
    tryPersist,
    persistGranted
  }: NotesmodeEnterDialogOptions): void {
    if (this.state.notesmodeEDiaShown) {
      this.setState({ notesmode: true })
      return
    }

    if (tryPersist || persistGranted) {
      confirmDialog({
        message:
          "Fails stores student notes in your device's browser and not in the Cloud.\n" +
          (!persistGranted
            ? 'Fails will ask the browser to allow data persistance, please confirm, if the browsers asks.'
            : ''),
        header: 'Ask browser for data persistance',
        icon: 'pi pi-question-circle',
        accept: () => {
          navigator.storage
            .persist()
            .then((persisted) => {
              if (persisted) {
                this.setState({ notesmode: true, notesmodeEDiaShown: true })
              } else {
                this.onNotesmodeEnterDialog({ persist: false })
              }
            })
            .catch((error) => {
              console.log('Error on persistance', error)
            })
        },
        acceptLabel: 'Ok',
        rejectClassName: 'hiddenButton'
      })
    } else {
      if (persist) {
        confirmDialog({
          message:
            "Fails stores student's notes in your device's browser and not in the Cloud.\n The browser confirmed, that data is marked persistent,\n i.e it will not be deleted randomly by the browser.",
          header: 'Storage information',
          icon: 'pi pi-info-circle',
          acceptLabel: 'Ok',
          rejectClassName: 'hiddenButton'
        })
        this.setState({ notesmode: true, notesmodeEDiaShown: true })
      } else {
        confirmDialog({
          message:
            "Fails stores student's notes in your device's browser and not in the Cloud.\n The browser denied data persistence, the browser can delete your notes anytime. \n Try to install Fails as a browser app or bookmark this page and reload!",
          header: 'Storage information',
          icon: 'pi pi-exclamation-triangle',
          acceptLabel: 'Ok',
          rejectClassName: 'hiddenButton'
        })
        this.setState({ notesmode: true, notesmodeEDiaShown: true })
      }
    }
  }

  private onNotesmodeToggle(): void {
    if (this.state.notesmode) {
      this.setState({ notesmode: false })
    } else {
      // First we need to figure out, if we have permissions for persistance
      if (navigator.storage?.persisted) {
        navigator.storage
          .persisted()
          .then((isPersisted) => {
            console.log('ispersisted', isPersisted)
            if (isPersisted) {
              this.onNotesmodeEnterDialog({ persist: true })
            } else {
              if (navigator.permissions)
                navigator.permissions
                  .query({ name: 'persistent-storage' })
                  .then((result) => {
                    console.log('perm query result', result)
                    if (result.state === 'granted')
                      this.onNotesmodeEnterDialog({ persistGranted: true })
                    else if (result.state === 'prompt') {
                      this.onNotesmodeEnterDialog({ tryPersist: true })
                    } else this.onNotesmodeEnterDialog({ persist: false })
                  })
                  .catch((error) => {
                    console.log(
                      'Problem in persistent check or unsupported permissions:',
                      error
                    )
                    this.onNotesmodeEnterDialog({ tryPersist: true })
                  })
              else this.onNotesmodeEnterDialog({ tryPersist: true })
            }
          })
          .catch((error) => {
            console.log('Problem in persitentcheck', error)
          })
      } else {
        this.onNotesmodeEnterDialog({ persist: false })
      }
    }
  }

  private getButtons(): React.ReactElement {
    const ttopts: TooltipOptions = {
      className: 'teal-tooltip',
      position: 'top',
      showDelay: 1000
    }
    const drawmode =
      (!this.state.scrollunlock && this.state.presActivity === 'draw') ||
      (this.state.scrollunlock && this.state.unlockPresActivity === 'draw')

    const notesmode =
      this.state.notesmode && drawmode && this.state.casttoscreens
    return (
      <div>
        <Button
          icon={this.state.scrollunlock ? 'pi pi-lock-open' : 'pi pi-lock'}
          className='p-button-raised p-button-rounded p-m-2'
          tooltip='Lock/unlock scrolling screencast switching to follow lecturer'
          tooltipOptions={ttopts}
          onClick={this.toggleScrollUnlock}
        />
        {drawmode && (
          <React.Fragment>
            <Button
              icon='pi pi-arrow-up'
              className='p-button-raised p-button-rounded p-m-2'
              tooltip='Scroll up'
              tooltipOptions={ttopts}
              onClick={() =>
                this.setState((state) => ({
                  pageoffset: state.scrollunlock
                    ? Math.max(0, state.pageoffset - 0.5)
                    : state.pageoffset - 0.5
                }))
              }
            />
            <InputText
              value={this.state.pageoffset}
              disabled
              style={{ width: '40px' }}
              className='p-inputtext-sm p-m-2'
            />

            <Button
              icon='pi pi-arrow-down'
              className='p-button-raised p-button-rounded p-m-2'
              tooltip='Scroll down'
              tooltipOptions={ttopts}
              onClick={() =>
                this.setState((state) => ({
                  pageoffset: state.pageoffset + 0.5
                }))
              }
            />
          </React.Fragment>
        )}
        {this.state.scrollunlock &&
          (this.state.unlockPresActivity !== 'draw' ||
            this.state.screenshareScreenAVId) && (
            <Button
              icon={
                this.state.unlockPresActivity !== 'screen'
                  ? fiScreenCast
                  : fiNotes
              }
              className='p-button-raised p-button-rounded p-m-2'
              tooltip='Switch between notes and screenshare'
              tooltipOptions={ttopts}
              key={18}
              onClick={() => {
                this.setState({
                  unlockPresActivity:
                    this.state.unlockPresActivity === 'screen'
                      ? 'draw'
                      : 'screen'
                })
              }}
            />
          )}
        <Button
          icon='pi pi-comment'
          className='p-button-raised p-button-rounded p-m-2'
          onClick={(e) => this.chatop?.toggle(e)}
          tooltip='Send comment to lecturer'
          tooltipOptions={ttopts}
          aria-haspopup
          aria-controls='overlay_panel'
        />
        {!(this.state.avinterfaceStarted && !this.state.avinterfaceHidden) &&
          this.state.gotavstuff &&
          this.state.casttoscreens && (
            <Button
              icon={fiReceiveStart}
              tooltip='Startup audio/video receiving'
              key={17}
              tooltipOptions={ttopts}
              onClick={() => {
                this.startUpAVinterface()
              }}
              className='p-button-raised p-button-rounded p-m-2'
            />
          )}
        {drawmode && (
          <Button
            icon={<FontAwesomeIcon icon={faFilePen} />}
            className={
              this.state.notesmode
                ? 'p-button-raised p-button-rounded p-m-2'
                : 'p-button-secondary p-button-raised p-button-rounded p-m-2'
            }
            tooltip='Annotate the lecture'
            tooltipOptions={ttopts}
            key={5}
            onClick={() => this.onNotesmodeToggle()}
          />
        )}
        <Button
          icon={fiFailsLogo}
          key={4}
          tooltip='Info about Fails'
          tooltipOptions={ttopts}
          onClick={(e) => {
            if (this.ossinfo) this.ossinfo.toggle(e)
          }}
          className='p-button-raised p-button-rounded p-m-2'
        />
        {notesmode && (
          <NoteTools
            ref={this.notetools}
            getnotepad={() => this.noteref}
            addclass='p-m-2 fadeMenu'
            bbwidth={window.innerWidth}
            devicePixelRatio={window.devicePixelRatio}
            updateSizes={this.updateSizes}
          />
        )}
        <Button
          icon='pi pi-question'
          className='p-button-raised p-button-rounded p-m-2'
          tooltip='Open student documentation'
          tooltipOptions={ttopts}
          onClick={() => {
            window.open('/static/docs/docs/students/intro/', '_blank')
          }}
        />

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
              <h4>Question ($...$ for math):</h4>
              <InputTextarea
                rows={5}
                cols={30}
                value={this.state.chattext}
                onChange={(e) => this.setState({ chattext: e.target.value })}
                autoResize
              />
              {this.state.videoquestion && (
                <div>Request Audio/Video question.</div>
              )}
            </div>
            <div className='p-col'>
              <div className='p-d-flex p-flex-column p-jc-center'>
                {this.state.avinterfaceStarted &&
                  !this.state.avinterfaceHidden && (
                    <div className='p-m-1' key='audiovideo'>
                      <Button
                        icon={
                          this.state.videoquestion
                            ? fiVideoQuestionOn
                            : fiVideoQuestionOff
                        }
                        id='bt-broadcast'
                        className={
                          this.state.videoquestion
                            ? 'p-button-raised p-button-rounded p-m-2'
                            : 'p-button-secondary p-button-raised p-button-rounded p-m-2'
                        }
                        onClick={() => {
                          this.setState({
                            videoquestion: !this.state.videoquestion
                          })
                        }}
                      ></Button>
                    </div>
                  )}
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
                  />
                </div>
              </div>
            </div>
          </div>
        </OverlayPanel>
      </div>
    )
  }

  public render(): React.ReactElement {
    // console.log("current states", this.state);
    let pollsels: React.ReactElement[] = []

    let polldata: PollChartData | null = null
    let pollanswers: React.ReactElement[] | null = null

    if (this.state.polltask === 2 && this.state.polldata) {
      const pd = this.state.polldata

      polldata = {
        labels: pd.map((_el, ind) => 'A ' + (ind + 1)),
        datasets: [
          {
            data: pd.map((el) => el.data),
            label: 'number of votes',
            type: 'bar',
            backgroundColor: '#CAFEB8',
            borderColor: '#D3D3D3',
            borderDash: [5, 5],
            fill: true
          }
        ]
      }
      pollanswers = pd.map((el, ind) => (
        <div key={ind + 'anw'}>
          {' '}
          <b>{'A ' + (ind + 1) + ': '} </b> {maybeUseLatex(el.name)}{' '}
        </div>
      ))
    }

    if (this.state.polltask === 1 && this.state.curpoll) {
      const curpoll = this.state.curpoll
      pollsels =
        curpoll.children?.map((el, ind) => (
          <div className='p-col-12' key={'pt' + ind}>
            <Checkbox
              inputId={'cb2-' + ind}
              value={el.id}
              onChange={this.onVoteSel}
              checked={
                curpoll.multi
                  ? Array.isArray(this.state.votesel) &&
                    this.state.votesel.includes(el.id)
                  : this.state.votesel === el.id
              }
            ></Checkbox>
            <label htmlFor={'cb2-' + ind} className='p-checkbox-label p-m-2'>
              {maybeUseLatex(el.name)}
            </label>
          </div>
        )) ?? []
    }

    const screenmode =
      (!this.state.scrollunlock && this.state.presActivity === 'screen') ||
      (this.state.scrollunlock && this.state.unlockPresActivity === 'screen')

    const drawmode =
      (!this.state.scrollunlock && this.state.presActivity === 'draw') ||
      (this.state.scrollunlock && this.state.unlockPresActivity === 'draw') ||
      !screenmode

    return (
      <div>
        <Toast
          ref={(el) => {
            this.toast = el
          }}
          position='bottom-left'
        />
        {!this.state.tokenexpired && this.loadDataDialog()}
        {this.expiredTokenDialog()}
        <OverlayPanel
          ref={(el) => {
            this.ossinfo = el
          }}
          showCloseIcon
        >
          <div className='p-grid'>
            <div className='p-col-3'>
              <img
                src={this.experimental() ? failsLogoExp : failsLogo}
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
          Lectureapp version {import.meta.env.REACT_APP_VERSION} <br /> <br />
          FAILS logo by chadkills <br />
          Custom icons by icon_xpert786 and petedesignworks
          <br /> <br />
          Released under GNU Affero General Public License Version 3. <br />{' '}
          <br />
          Download the source code from{' '}
          <a href='https://github.com/fails-components'>
            https://github.com/fails-components
          </a>{' '}
          <br /> <br />
          Build upon the shoulders of giants, see{' '}
          <a href='/static/oss'> OSS attribution and licensing.</a> <br />
          {(this.state.dataProcessingAgreementURL || this.state.imprintURL) && (
            <React.Fragment>
              <br />
              Legal Notes for This Instance of FAILS:
              <br />
            </React.Fragment>
          )}
          {this.state.dataProcessingAgreementURL && (
            <React.Fragment>
              <a
                href={this.state.dataProcessingAgreementURL}
                target='_blank'
                rel='noopener noreferrer'
              >
                {this.state.dataProcessingAgreementLabel ||
                  'Data Processing Agreement'}
              </a>
              &nbsp;
            </React.Fragment>
          )}
          {this.state.imprintURL && (
            <React.Fragment>
              <a
                href={this.state.imprintURL}
                target='_blank'
                rel='noopener noreferrer'
              >
                {this.state.imprintLabel || 'Imprint'}
              </a>
            </React.Fragment>
          )}
          {this.state.identobj?.masterdigest && (
            <React.Fragment>
              <h4> Masterkey for E2E encryption:</h4>
              <span
                style={{
                  fontFamily: 'monospace',
                  fontVariantNumeric: 'slashed-zero',

                  maxWidth: '20vw',
                  display: 'block'
                }}
              >
                {this.state.identobj?.masterdigest}
              </span>
              <br />
              Compare the Masterkey to verify E2E encryption.
            </React.Fragment>
          )}
        </OverlayPanel>
        {this.state.avinterfaceStarted && !this.state.avinterfaceHidden && (
          <FloatingVideo ref={this.floatvideo}>
            <VideoControl
              videoid={this.state.dispvideo}
              id={this.state.id}
              speakerset={this.speakerset}
              receiveOnly={true}
              avStateHook={(navstate) => {
                const avstate = { ...this.state.avstate }
                avstate.playback = navstate.playback
                this.setState({ avstate })
              }}
            ></VideoControl>
          </FloatingVideo>
        )}
        <NoteScreenBase
          isnotepad={false}
          notesmode={this.state.notesmode}
          notetools={this.notetools}
          pageoffset={this.state.pageoffset}
          pageoffsetabsolute={this.state.scrollunlock}
          bbchannel={this.bbchannel}
          lectdetail={this.state.lectdetail}
          backgroundcolor={
            this.state.bgpdf
              ? '#FFFFFF'
              : this.state.blackbackground
                ? '#505050'
                : '#efefef'
          }
          backclass={
            this.state.bgpdf
              ? ''
              : this.state.blackbackground
                ? 'blackboardBlack'
                : 'blackboardWhite'
          }
          screennumbercolor={
            this.state.blackbackground && this.state.casttoscreens
              ? '#FFFFFF'
              : '#000000'
          }
          width={this.props.width}
          height={this.props.height}
          noteref={this.getNoteRef}
          updateSizes={this.updateSizes}
          hidden={!this.state.casttoscreens || !drawmode}
          informDraw={this.informDraw}
          experimental={this.experimental()}
          drawActivityMonitor={this.drawActivityMonitor}
          reportScroll={(change) => {
            this.setState((state) => ({
              pageoffset: state.scrollunlock
                ? Math.max(0, state.pageoffset + change)
                : state.pageoffset + change
            }))
          }}
        ></NoteScreenBase>
        <div
          style={{
            display: !this.state.casttoscreens || !screenmode ? 'none' : 'grid',
            placeItems: 'center',
            backgroundColor: 'black',
            height: '100vh'
          }}
        >
          {(!this.state.supportedMedia.videoin ||
            !this.state.avinterfaceStarted) && (
            <h3>
              Your browser does not support receiving screencasts! <br />
              Here should appear a screencast {
                this.state.screenshareScreenAVId
              }{' '}
              .
            </h3>
          )}
          {this.state.supportedMedia.videoin &&
            this.state.avinterfaceStarted && (
              <AVVideoRender
                screenshareid={
                  screenmode ? this.state.screenshareScreenAVId : undefined
                }
                screenshare={true}
                width={100}
              ></AVVideoRender>
            )}
        </div>
        {!this.state.casttoscreens && (
          <div
            className='p-d-flex p-jc-center p-ai-center'
            style={{ height: '100vh', width: '100vw' }}
          >
            <div className='p-mr-2'>
              {this.state.reloading && <h1>Loading...</h1>}
              {!this.state.reloading && (
                <React.Fragment>
                  <h1 key='screendeact1'>
                    The screencast is currently deactivated!
                  </h1>
                  <h2 key='screendeact2'>
                    Ask the docent for activation, when ready!
                  </h2>
                </React.Fragment>
              )}
            </div>
          </div>
        )}
        <div
          style={{ position: 'absolute', top: '2vh', left: '1vw', zIndex: 150 }}
        >
          {this.getButtons()}
        </div>
        <Dialog
          header='Poll'
          visible={typeof this.state.polltask !== 'undefined'}
          closable={this.state.polltask === 2}
          style={{ maxWidth: '80vw', maxHeight: '80vh' }}
          onHide={() => {
            this.setState({
              polltask: undefined,
              votesel: undefined,
              polldata: undefined
            })
          }}
        >
          {this.state.polltask === 1 && (
            <React.Fragment>
              <h3>
                {' '}
                {this.state.curpoll
                  ? maybeUseLatex(
                      this.state.curpoll.name +
                        (this.state.curpoll.multi ? ' (multi)' : ' (single)')
                    )
                  : 'Current poll'}
              </h3>
              {pollsels}
              {this.state.curpoll &&
                (this.state.curpoll.multi
                  ? Array.isArray(this.state.votesel) &&
                    this.state.votesel.length > 0
                  : Boolean(this.state.votesel)) && (
                  <Button
                    label='Cast vote'
                    icon='pi pi-chart-bar'
                    className='p-m-2'
                    onClick={this.onCastvote}
                  />
                )}
            </React.Fragment>
          )}
          {this.state.polltask === 2 && (
            <React.Fragment>
              <h3>
                {' '}
                {this.state.curpoll
                  ? maybeUseLatex(
                      this.state.curpoll.name +
                        (this.state.curpoll.multi ? ' (multi)' : ' (single)')
                    )
                  : 'Current poll'}
              </h3>
              {polldata && (
                <React.Fragment>
                  <Chart
                    type='bar'
                    key='chart'
                    data={polldata}
                    options={{
                      indexAxis: 'x',
                      responsive: true,
                      maintainAspectRatio: true
                    }}
                  />
                  {pollanswers}
                  <h4 key='voteover'> Voting is over!</h4>
                </React.Fragment>
              )}
              {!polldata && <h4> Votes are still casted! </h4>}
              {!this.state.pollCanVote && <h4> Not eligible for voting. </h4>}
              {this.state.pollballotid && (
                <h4>My ballot id: {this.state.pollballotid}</h4>
              )}
              {this.state.pollerror && (
                <h4>Error while casting ballot: {this.state.pollerror}</h4>
              )}
            </React.Fragment>
          )}
        </Dialog>
      </div>
    )
  }
}
