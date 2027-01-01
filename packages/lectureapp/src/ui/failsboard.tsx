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
  ActionIcon,
  Button,
  Modal,
  Stepper,
  Switch,
  Tooltip
} from '@mantine/core'
import {
  FailsTree,
  PictureSelect,
  showFailsToast,
  type FailsTreeNode,
  type PictureSelectItem
} from '@fails-components/uicommon'
import React, { Fragment } from 'react'
import { v4 as uuidv4 } from 'uuid'
import { BarChart } from './widgets/barchart.tsx'
import { FailsIconButton, renderFailsIcon } from './widgets/failsiconbutton.tsx'
import { SelectableListBox } from './widgets/selectablelistbox.tsx'
import { VideoControl, FloatingVideo } from '@fails-components/avreactwidgets'
import type { LecturePollInfo } from '@fails-components/data/app-api-types'
import type {
  CastVoteIncomingPayload,
  NoteScreenInfo,
  PollResultEntry,
  StartPollIncomingPayload,
  VideoQuestionPayload
} from '@fails-components/data/socket-api-types'
import type { SocketInterface } from '../socket/interface.ts'
import type { ClientIdentitySummary } from '../socket/protocol.ts'
import type {
  BlackboardScreenShotOptions,
  BlackboardScreenShotResult
} from './blackboard/index.ts'
import { ChannelEdit, type ChannelEditApp } from './widgets/channeledit.tsx'
import { ChatMessage } from './widgets/chatmessage.tsx'
import {
  FailsBasis,
  type FailsBasisProps,
  type FailsBasisState
} from './failsbasis.tsx'
import { fiEyeOn, fiEyeOff } from './icons/icons.tsx'
import { NoteScreenBase } from './notepad/notepad.tsx'
import {
  ShortcutsMessage,
  type ShortcutsMessageParent,
  type WristPosition
} from './widgets/shortcutsmessage.tsx'
import { notebookEditPseudoAppid } from './blackboard/jupyterhublet.tsx'
// eslint-disable-next-line import/extensions
import { maybeUseLatex, convertToLatex } from '@fails-components/uicommon/latex'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faUser } from '@fortawesome/free-solid-svg-icons'
import {
  IconChartBar,
  IconCopy,
  IconFile,
  IconId,
  IconPlus,
  IconSend
} from '@tabler/icons-react'

export type FailsBoardPollTask = 0 | 0.5 | 1 | 2

export interface IpynbTreeNode extends FailsTreeNode {
  id?: string
  sha?: string
  appid?: string
  alt?: string
  children?: IpynbTreeNode[]
}

export interface PollBallotRecord {
  data: CastVoteIncomingPayload
}

interface StartAppletOptions {
  appid?: string
  id?: string
  sha?: string
}

interface PollResultsSummary {
  data: Record<string, number>
  numballots: number
}

interface PollChartDataset {
  data: number[]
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

type PollPotentialParticipant = Pick<
  ClientIdentitySummary,
  'displayname' | 'userhash' | 'purpose'
>

export interface FailsBoardState extends FailsBasisState {
  arrangebuttondialog: boolean
  pictbuttondialog: boolean
  ipynbbuttondialog: boolean
  pictures: PictureSelectItem[] | null
  ipynbs: IpynbTreeNode[] | null
  pictIndex: number
  availscreens: NoteScreenInfo[]
  pollLimitedGroup: boolean
  polltask?: FailsBoardPollTask
  curpoll?: StartPollIncomingPayload
  pollsel?: string
  pollshowres?: boolean
  pollvotes?: Record<string, string | string[]>
  pollballots?: PollBallotRecord[]
  pollparticipantsServer?: string[]
  pollcoll?: LecturePollInfo[]
  pollparticipants?: string[]
}

async function calcThumbnail(pictureBlob: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(pictureBlob, {
    resizeWidth: 100,
    resizeQuality: 'high'
  })

  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
  const ctx = canvas.getContext('bitmaprenderer')
  if (!ctx) {
    bitmap.close()
    throw new Error('Failed to acquire bitmaprenderer context')
  }

  ctx.transferFromImageBitmap(bitmap)

  return await canvas.convertToBlob({
    type: 'image/jpeg',
    quality: 0.8
  })
}

export class FailsBoard
  extends FailsBasis<FailsBasisProps, FailsBoardState>
  implements ShortcutsMessageParent, ChannelEditApp
{
  private readonly blockchathash: Set<string> = new Set()
  private welcomeMessageSend: boolean = false

  public constructor(props: FailsBasisProps) {
    super(props)
    // this.state = {} move to parent
    this.state = {
      ...this.state,
      arrangebuttondialog: false,
      pictbuttondialog: false,
      ipynbbuttondialog: false,
      // casttoscreens: false // no initial definition, wait for network
      // showscreennumber: false // no initial definition, wait for network
      blackbackground: true,
      pictures: null,
      ipynbs: null,
      pictIndex: 0,
      availscreens: [],
      pollLimitedGroup: false
    }

    // this.notepaduuid=uuidv4(); // may be get it later from server together with token?, yes that is how it is handled
    this.netSendSocket = this.netSendSocket.bind(this)

    this.reportDrawPos = this.reportDrawPos.bind(this)

    this.onHideArrangeDialog = this.onHideArrangeDialog.bind(this)
    this.onHidePictDialog = this.onHidePictDialog.bind(this)
    this.onHideIpynbDialog = this.onHideIpynbDialog.bind(this)
    this.onAddPicture = this.onAddPicture.bind(this)
    this.onOpenNewScreen = this.onOpenNewScreen.bind(this)
    this.onOpenNewNotepad = this.onOpenNewNotepad.bind(this)
    this.onNewWriting = this.onNewWriting.bind(this)
    this.arrangebuttonCallback = this.arrangebuttonCallback.bind(this)
    this.pictbuttonCallback = this.pictbuttonCallback.bind(this)
    this.ipynbbuttonCallback = this.ipynbbuttonCallback.bind(this)
    this.screenShotSaver = this.screenShotSaver.bind(this)
    this.pollTemplate = this.pollTemplate.bind(this)
    this.blockChat = this.blockChat.bind(this)
    this.allowVideoquestion = this.allowVideoquestion.bind(this)
    this.onStartPoll = this.onStartPoll.bind(this)
    this.onSelParticipantsPoll = this.onSelParticipantsPoll.bind(this)
    this.onStartSelPoll = this.onStartSelPoll.bind(this)
    this.onFinishSelPoll = this.onFinishSelPoll.bind(this)
    this.ipynbTemplate = this.ipynbTemplate.bind(this)
  }

  public componentDidMount(): void {
    console.log('Component mount Failsboard')
    // call connect socket?
    this.socket.connectNotepad()
    this.initializeNotepadSocket(this.socket)
    // this.updateSizes() // no argument no effect
    this.commonMount()
    if (!this.welcomeMessageSend) {
      showFailsToast({
        severity: 'info',
        sticky: true,
        translucent: true,
        className: 'fails-toast-lecture',
        detail: <ShortcutsMessage parent={this} hasMedia={this.hasMedia} />
      })
      this.welcomeMessageSend = true
    }
  }

  public componentDidUpdate(
    prevProps: FailsBasisProps,
    prevState: FailsBoardState,
    snapshot?: unknown
  ): void {
    this.commonDidUpdate(prevProps, prevState, snapshot)
  }

  public componentWillUnmount(): void {
    console.log('Component unmount Failsboard')
    this.socket.disconnect()
    this.commonUnmount()
  }

  private initializeNotepadSocket(notepadsocket: SocketInterface): void {
    this.initializeCommonSocket(notepadsocket)

    notepadsocket.on('connect', () => {
      this.setState({ id: this.socket.id })
      this.updateSizes() // inform sizes
    })

    notepadsocket.on('chatquestion', async (data) => {
      console.log('Incoming chat', data)
      let { text } = data
      const { userhash, encData, iv, keyindex } = data
      let isEncrypted = false
      if (userhash !== undefined && this.blockchathash.has(userhash)) {
        console.log('chat had been blocked')
        return
      }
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
      const retobj = (
        <ChatMessage
          data={data}
          blockChat={
            userhash !== undefined ? () => this.blockChat(userhash) : undefined
          }
          latex={convertToLatex(text)}
          text={text}
          isEncrypted={isEncrypted}
          allowVideoquestion={this.allowVideoquestion}
          videoQuestion={
            this.state.avinterfaceStarted &&
            !this.state.avinterfaceHidden &&
            Boolean(data?.videoquestion) &&
            this.hasMediaSend
          }
          sendMessageHandler={({ resend, sender, text: msgText }) => {
            this.sendChatMessageInt({
              chattext: msgText,
              resendSender: resend && sender,
              showSendername: true
            })
          }}
        />
      )
      showFailsToast({
        severity: 'info',
        sticky: true,
        translucent: true,
        className: 'fails-toast-lecture',
        detail: retobj
      })
    })

    notepadsocket.on('startPoll', (data) => {
      console.log('startpoll incoming', data)

      this.setState({
        polltask: 1,
        curpoll: data,
        pollsel: undefined,
        pollshowres: false,
        pollvotes: {},
        pollballots: [],
        pollparticipantsServer: undefined
      })
    })

    notepadsocket.on('finishPoll', (data) => {
      console.log('finishpoll incoming', data)

      this.setState({
        polltask: 2,
        pollsel: undefined,
        pollparticipantsServer: data.participants
      })
    })

    notepadsocket.on('castvote', (data) => {
      console.log('castvote incoming', data)
      if (
        data.ballotid &&
        data.vote &&
        data.pollid &&
        this.state.curpoll &&
        data.pollid === this.state.curpoll.id
      ) {
        this.setState((state) => ({
          pollballots: [...(state.pollballots ?? []), { data }],
          pollvotes: {
            ...(state.pollvotes ?? {}),
            [data.ballotid]: data.vote
          }
        }))
      }

      // this.setState({ polltask: 2,  pollsel: undefined} );
    })
  }

  protected override blockChat(userhash: string): void {
    this.blockchathash.add(userhash)
  }

  private allowVideoquestion(data: VideoQuestionPayload): void {
    this.netSendSocket('allowvideoquestion', data)
  }

  protected override sendCloseVideoQuestion(data: { id: string }): void {
    this.netSendSocket('closevideoquestion', data)
  }

  private arrangebuttonCallback(): void {
    // End button was pressed
    this.setState({ arrangebuttondialog: true })
  }

  private reportDrawPos(x: number, y: number): void {
    if (this.floatvideo.current) {
      this.floatvideo.current.reportDrawPos(x, y)
    }
  }

  public async onOpenNewScreen(
    _event?: React.MouseEvent<HTMLButtonElement>
  ): Promise<void> {
    try {
      const fullscreenopts = '' // for now the feature is obsolete, and another alternative is pursued,

      // the existing code is deactivated and will be rewritten once the alternative is implemented.
      const ret = await this.socket.createScreen()
      const authtoken = sessionStorage.getItem('failstoken')
      sessionStorage.removeItem('failspurpose') // workaround for cloning
      sessionStorage.removeItem('failstoken')

      const targeturl =
        window.location.protocol +
        '//' +
        window.location.hostname +
        (window.location.port !== '' ? ':' + window.location.port : '') +
        window.location.pathname
      console.log('debug target url', targeturl)

      const newscreen = window.open(
        targeturl,
        uuidv4(),
        fullscreenopts
          ? 'modal=yes,alwaysRaised=yes,menubar=yes,toolbar=yes' +
              fullscreenopts
          : 'height=600,width=1000,modal=yes,alwaysRaised=yes,menubar=yes,toolbar=yes'
      )
      if (authtoken) sessionStorage.setItem('failstoken', authtoken)
      sessionStorage.setItem('failspurpose', 'lecture')

      if (!newscreen) console.log('Opening window failed')
      else {
        let postcount = 0
        const intervalId = setInterval(() => {
          newscreen.postMessage(
            { token: ret.token, purpose: 'screen' },
            targeturl
          )
          if (postcount === 50) window.clearInterval(intervalId) // if it was not loaded after 10 seconds forget about it
          postcount++
        }, 200)
        const messageHandle = (event: MessageEvent) => {
          if (event && event.data && event.data.failsTokenOk) {
            window.clearInterval(intervalId)
            window.removeEventListener('message', messageHandle)
          }
        }
        window.addEventListener('message', messageHandle)
      }
    } catch (error) {
      console.log('createScreen failed', error)
    }
  }

  public async onOpenNewNotepad(
    _event?: React.MouseEvent<HTMLButtonElement>
  ): Promise<void> {
    try {
      const fullscreenopts = '' // for now the feature is obsolete, and another alternative is pursued,

      // the existing code is deactivated and will be rewritten once the alternative is implemented.
      const authtoken = sessionStorage.getItem('failstoken')
      const ret = await this.socket.createNotepad()
      sessionStorage.removeItem('failspurpose') // workaround for cloning
      sessionStorage.removeItem('failstoken')

      let targeturl = ret.notepadurl
      if (!targeturl) {
        if (authtoken) sessionStorage.setItem('failstoken', authtoken)
        sessionStorage.setItem('failspurpose', 'lecture')
        throw new Error('Server did not return notepadurl')
      }
      if (targeturl[0] === '/')
        targeturl =
          window.location.protocol +
          '//' +
          window.location.hostname +
          (window.location.port !== '' ? ':' + window.location.port : '') +
          targeturl
      console.log('debug target url', targeturl)

      const newnotepad = window.open(
        targeturl,
        uuidv4(),
        fullscreenopts
          ? 'modal=yes,alwaysRaised=yes,menubar=yes,toolbar=yes' +
              fullscreenopts
          : 'height=600,width=1000,modal=yes,alwaysRaised=yes,menubar=yes,toolbar=yes'
      )
      if (authtoken) sessionStorage.setItem('failstoken', authtoken)
      sessionStorage.setItem('failspurpose', 'lecture')

      if (!newnotepad) console.log('Opening window failed')
      else {
        let postcount = 0
        const intervalId = setInterval(() => {
          newnotepad.postMessage(
            { token: ret.token, purpose: 'lecture' },
            targeturl
          )
          if (postcount === 50) window.clearInterval(intervalId) // if it was not loaded after 10 seconds forget about it
          postcount++
        }, 200)
        const messageHandle = (event: MessageEvent) => {
          if (event && event.data && event.data.failsTokenOk) {
            window.clearInterval(intervalId)
            window.removeEventListener('message', messageHandle)
          }
        }
        window.addEventListener('message', messageHandle)
      }
    } catch (error) {
      console.log('createNotepad failed', error)
    }
  }

  public onNewWriting(): void {
    console.log('onnewwriting!')
    this.socket.simpleEmit('createchannel')
  }

  /* onRemoveScreen()
  {
    console.log("Remove screen",this.state.selscreen);
    this.socket.emit('removescreen',{screenuuid: this.state.selscreen.uuid});
  } */
  public onRemoveChannel(channeluuid: string): void {
    console.log('Remove channel', channeluuid)
    this.socket.simpleEmit('removechannel', { channeluuid })
  }

  private async pictbuttonCallback(): Promise<void> {
    try {
      // Picture button was pressed
      const ret = await this.socket.getAvailablePicts()

      console.log('getAvailablePicts', ret)
      const picts: PictureSelectItem[] = (ret ?? []).map((el) => ({
        itemImageSrc: el.url,
        thumbnailImageSrc: el.urlthumb,
        id: el.sha,
        alt: el.name
      }))
      this.setState({ pictbuttondialog: true, pictures: picts })
    } catch (error) {
      console.log('getAvailablePicts failed', error)
    }
  }

  private async ipynbbuttonCallback(): Promise<void> {
    try {
      // Picture button was pressed
      const ret = await this.socket.getAvailableIpynbs()

      const ipynbs: IpynbTreeNode[] = (ret ?? [])
        .map((el): IpynbTreeNode => ({
          label: el.name + (el.note ? ' (' + el.note + ') ' : ''),
          key: el.id + 'key',
          id: el.id,
          sha: el.sha,
          alt: el.name,
          selectable: false,
          children: el.applets?.map?.((applet) => ({
            appid: applet.appid,
            sha: el.sha,
            id: el.id,
            label: applet.appname,
            selectable: true,
            key: el.id + ':' + el.sha + ':' + applet.appid
          }))
        }))
        .filter((el) => (el.children?.length ?? 0) > 0)
      this.setState({ ipynbbuttondialog: true, ipynbs })
    } catch (error) {
      console.log('getAvailableIpynbs failed', error)
    }
  }

  private async screenShotSaver({
    data,
    type
  }: BlackboardScreenShotOptions): Promise<BlackboardScreenShotResult> {
    let picture = new Blob([data], { type })
    if (picture.size > 950_000) {
      // there is a 1 mbyte limit for message sizes, compress differently if necessary
      // first attempt switch to jpeg
      const origImage = await createImageBitmap(picture)
      const canvas = new OffscreenCanvas(origImage.width, origImage.height)
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        origImage.close()
        throw new Error('Failed to acquire 2d context for screenshot')
      }
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(origImage, 0, 0)
      const qualities = [0.95, 0.9, 0.8, 0.7, 0.6, 0.5]
      for (const quality of qualities) {
        picture = await canvas.convertToBlob({
          type: 'image/jpeg',
          quality
        })
        if (picture.size < 950_000) break
      }
      if (picture.size > 950_000) {
        throw new Error('Picture size of screenshot exceeds limit')
      }
    }

    const thumbnail = await calcThumbnail(picture)
    console.log('thumbnail result', thumbnail)

    const result = await this.socket.uploadPicture(
      'screenshot_' +
        new Date().toISOString().replace(/[:.]/g, '-').replace('T', '_') +
        '.png',
      picture,
      thumbnail
    )
    console.log('Peek result')
    const { sha, tsha } = result
    if (!sha || !tsha) {
      throw new Error('Upload picture did not return sha/tsha')
    }
    return { sha, tsha }
  }

  public selectWrist(pos: WristPosition): void {
    if (this.noteref) this.noteref.selectWrist(pos)
  }

  private onHideArrangeDialog(): void {
    this.setState({ arrangebuttondialog: false })
    if (this.noteref) {
      this.noteref.setHasControl(true)
      this.noteref.reactivateToolBox()
    }
  }

  private onHidePictDialog(): void {
    this.setState({ pictbuttondialog: false })
    if (this.noteref) {
      this.noteref.setHasControl(true)
      this.noteref.reactivateToolBox()
    }
  }

  private onHideIpynbDialog(): void {
    console.log('inHideIpynbDialog')
    this.setState({ ipynbbuttondialog: false })
    /* if (this.noteref) {
      this.noteref.setHasControl(true)
      this.noteref.reactivateToolBox()
    } */
  }

  private onAddPicture(): void {
    this.setState({ pictbuttondialog: false })
    if (this.noteref) {
      const pict = this.state.pictures?.[this.state.pictIndex]
      if (!pict || !pict.id) {
        console.error(
          'FailsBoard.onAddPicture: selected picture is missing or has no id',
          this.state.pictIndex
        )
        return
      }
      this.noteref.receivePictInfo({
        uuid: pict.id,
        url: pict.itemImageSrc,
        urlthumb: pict.thumbnailImageSrc
      })
      this.noteref.enterAddPictureMode(
        pict.id,
        pict.itemImageSrc /* URL */,
        pict.thumbnailImageSrc
      )
    }
  }

  private onStartApplet({
    appid = undefined,
    id = undefined,
    sha = undefined
  }: StartAppletOptions = {}): void {
    if (this.noteref && appid && id && sha) {
      this.noteref.onAppStart(id, sha, appid)
    }
    this.setState({
      ipynbs: null,
      ipynbbuttondialog: false
    })
  }

  private async onStartPoll(): Promise<void> {
    try {
      this.setState({ polltask: 0 })
      this.onHideArrangeDialog()

      const ret = await this.socket.getPolls()

      console.log('getPolls', ret)
      this.setState({ pollcoll: ret })
    } catch (error) {
      console.log('getPolls failed', error)
    }
  }

  private onSelParticipantsPoll(): void {
    // if there are no participants set, we set some
    if (!this.state.pollparticipants) {
      let pollparticipants: string[] = []
      if (this.state.identobj?.idents) {
        pollparticipants = this.state.identobj?.idents
          .filter((el) => el.purpose === 'notes')
          .map(({ userhash }) => userhash)
      }
      this.setState({ polltask: 0.5, pollparticipants })
      return
    } else {
      // we should filter out unavailable userhashes
      let pollparticipants: string[] = []
      if (this.state.identobj?.idents) {
        const hashes = this.state.identobj?.idents
          .filter((el) => el.purpose === 'notes')
          .map(({ userhash }) => userhash)

        pollparticipants = this.state.pollparticipants.filter((el) =>
          hashes.includes(el)
        )
        this.setState({ polltask: 0.5, pollparticipants })
        return
      }
    }
    this.setState({ polltask: 0.5 })
  }

  private onStartSelPoll(): void {
    if (!this.state.pollcoll) return
    const polfind = this.state.pollcoll.find(
      (el) => el.id === this.state.pollsel
    )
    if (!polfind) {
      console.error(
        'FailsBoard.onStartSelPoll: selected poll not found',
        this.state.pollsel
      )
      return
    }
    this.socket.simpleEmit('startPoll', {
      poll: polfind,
      limited: this.state.pollLimitedGroup,
      participants: this.state.pollLimitedGroup
        ? this.state.pollparticipants
        : undefined
    })
  }

  private onFinishSelPoll(): void {
    if (!this.state.curpoll) return
    const result = this.calcPollresults().data
    const tresult: PollResultEntry[] = []
    for (const res in result) {
      const mine = this.state.curpoll.children?.find((el) => el.id === res)
      tresult.push({
        id: res,
        data: result[res],
        name: mine?.name ?? 'Unknown'
      })
    }
    this.socket.simpleEmit('finishPoll', {
      pollid: this.state.curpoll.id,
      result: tresult
    })
  }

  public addNotescreenToChannel(channeluuid: string, uuid: string): void {
    console.log('Add screen with uuid')
    this.socket.simpleEmit('addnotescreentochannel', {
      channeluuid,
      notescreenuuid: uuid
    })
  }

  private pollTemplate(item: LecturePollInfo): React.JSX.Element {
    console.log('itemlog', item)
    let childlist: React.JSX.Element[] = []
    if (item.children)
      childlist = item.children.map((el, ind) => (
        <li key={item.id + ind}>{maybeUseLatex(el.name)}</li>
      ))
    return (
      <div key={item.id}>
        <h3>
          {' '}
          {maybeUseLatex(item.name + (item.multi ? ' (multi)' : ' (single)'))}
          {item.note ? <small> {' ' + item.note} </small> : ''}
        </h3>
        <ol>{childlist}</ol>
      </div>
    )
  }

  private calcPollresults(): PollResultsSummary {
    const tpolldata: Record<string, number> = {}
    const curpoll = this.state.curpoll
    if (!curpoll) return { data: tpolldata, numballots: 0 }
    curpoll.children?.forEach((el) => {
      tpolldata[el.id] = 0
    })
    const helper = (el2: string) => {
      if (el2) {
        if (el2 in tpolldata) tpolldata[el2]++
      }
    }
    let numballots = 0
    const pollvotes = this.state.pollvotes
    if (pollvotes) {
      for (const el in pollvotes) {
        // the element
        const cur = pollvotes[el]

        if (curpoll.multi) {
          if (Array.isArray(cur)) cur.forEach(helper)
        } else if (typeof cur === 'string') {
          helper(cur)
        }
        numballots++
      }
    }
    return { data: tpolldata, numballots }
  }

  private ipynbTemplate(node: IpynbTreeNode): React.JSX.Element {
    if (node.appid) {
      const { appid, id, sha } = node
      // it is a app
      return (
        <React.Fragment>
          <b>{node.label}</b>{' '}
          <Tooltip
            label='Start applet'
            color='#009688'
            position='top'
            openDelay={1000}
            zIndex={1400}
            withArrow
          >
            <ActionIcon
              variant='subtle'
              size='sm'
              color='failsPrimary'
              aria-label='Start applet'
              onClick={(e) => {
                e.stopPropagation()
                this.onStartApplet({
                  appid,
                  id,
                  sha
                })
              }}
              onKeyDown={(e) => e.stopPropagation()}
            >
              <IconSend size={18} stroke={1.5} aria-hidden='true' />
            </ActionIcon>
          </Tooltip>{' '}
        </React.Fragment>
      )
    }
    return (
      <React.Fragment>
        <b>{node.label}</b>{' '}
        <Tooltip
          label='Work individually at the notebook'
          color='#009688'
          position='top'
          openDelay={1000}
          zIndex={1400}
          withArrow
        >
          <ActionIcon
            variant='subtle'
            size='sm'
            color='failsPrimary'
            aria-label='Work individually at the notebook'
            onClick={(e) => {
              e.stopPropagation()
              this.onStartApplet({
                appid: notebookEditPseudoAppid,
                id: node.id,
                sha: node.sha
              })
            }}
            onKeyDown={(e) => e.stopPropagation()}
          >
            <IconFile size={18} stroke={1.5} aria-hidden='true' />
          </ActionIcon>
        </Tooltip>{' '}
      </React.Fragment>
    )
  }

  public render(): React.JSX.Element {
    let polldata: PollChartData | undefined
    const pollanswers: React.JSX.Element[] = []
    let numballots = 0

    let pollpotparticipants: PollPotentialParticipant[] = []
    if (this.state.polltask === 0.5) {
      if (this.state.identobj?.idents) {
        pollpotparticipants = this.state.identobj?.idents
          .filter((el) => el.purpose === 'notes')
          .map(({ displayname, userhash, purpose }) => ({
            displayname,
            userhash,
            purpose
          }))
        pollpotparticipants = pollpotparticipants.filter(
          (el, index) =>
            pollpotparticipants.findIndex(
              (el2) => el2.userhash === el.userhash
            ) === index
        )
      }
    }

    if (this.state.polltask === 1 || this.state.polltask === 2) {
      const tpollres = this.calcPollresults()
      const tpolldata = tpollres.data
      numballots = tpollres.numballots

      polldata = {
        labels: [],
        datasets: [
          {
            data: [],
            label: 'number of votes',
            type: 'bar',
            backgroundColor: '#CAFEB8',
            borderColor: '#D3D3D3',
            borderDash: [5, 5],
            fill: true
          }
        ]
      }
      let ind = 0
      for (const choice in tpolldata) {
        const mine = this.state.curpoll?.children?.find(
          (el) => el.id === choice
        )
        polldata.labels.push('A ' + (ind + 1))
        pollanswers.push(
          <div key={ind + 'anw'}>
            {' '}
            <b>{'A ' + (ind + 1) + ': '} </b>{' '}
            {maybeUseLatex(mine?.name ?? 'Unknown')}{' '}
          </div>
        )
        polldata.datasets[0].data.push(tpolldata[choice])
        ind++
      }
      console.log('polldata', polldata)
    }

    // if (this.decodedToken()) console.log("decoded token",this.decodedToken(), this.decodedToken().notepadhandler);
    const pollitems: { label: string }[] = [
      { label: 'Choose' },
      { label: 'Poll' },
      { label: 'Results' }
    ]
    let pollActiveIndex: number | undefined = this.state.polltask
    if (this.state.pollLimitedGroup) {
      pollitems.splice(1, 0, { label: 'Select' })
      if (pollActiveIndex !== undefined) {
        if (pollActiveIndex > 0.5) {
          pollActiveIndex++
        }
        if (pollActiveIndex === 0.5) pollActiveIndex = 1
      }
    }
    const blackbackground =
      typeof this.state.blackbackground === 'undefined'
        ? true
        : this.state.blackbackground
    return (
      <div>
        {this.screenOverlay()}
        {this.openNotepadScreenOverlay()}
        {!this.state.tokenexpired && this.loadDataDialog()}
        {this.expiredTokenDialog()}
        <NoteScreenBase
          arrangebuttoncallback={this.arrangebuttonCallback}
          isnotepad={true}
          bbchannel={this.bbchannel}
          pictbuttoncallback={this.pictbuttonCallback}
          ipynbbuttoncallback={this.ipynbbuttonCallback}
          reportDrawPosCB={this.reportDrawPos}
          makeAppletMaster={() => {
            this.netSendSocket('switchAppMaster')
          }}
          screenShotSaver={this.screenShotSaver}
          mainstate={{
            blackbackground,
            bgpdf: this.state.bgpdf,
            showscreennumber: this.state.showscreennumber,
            casttoscreens: this.state.casttoscreens ?? false
          }}
          backgroundcolor={
            this.state.bgpdf
              ? '#FFFFFF'
              : blackbackground
                ? '#505050'
                : '#efefef'
          }
          backclass={
            this.state.bgpdf
              ? ''
              : blackbackground
                ? 'blackboardBlackNote'
                : 'blackboardWhiteNote'
          }
          screennumbercolor={blackbackground ? '#FFFFFF' : '#000000'}
          screennumber={this.state.notescreenid}
          startpoll={this.onStartPoll}
          width={this.props.width}
          height={this.props.height}
          noteref={this.getNoteRef}
          updateSizes={this.updateSizes}
          toggleFullscreen={this.toggleFullscreen}
          showscreennumber={this.state.showscreennumber}
          identobj={this.state.identobj}
          experimental={this.experimental()}
          features={this.features()}
          startUpAVBroadcast={
            (this.state.avinterfaceStarted && !this.state.avinterfaceHidden) ||
            !this.hasMedia
              ? undefined
              : () => {
                  this.startUpAVinterface()
                }
          }
          sendChatMessage={({ chattext }) =>
            this.sendChatMessageInt({
              chattext,
              showSendername: true
            })
          }
          dataProcessingAgreementURL={this.state.dataProcessingAgreementURL}
          dataProcessingAgreementLabel={this.state.dataProcessingAgreementLabel}
          imprintURL={this.state.imprintURL}
          imprintLabel={this.state.imprintLabel}
        ></NoteScreenBase>
        {!this.state.casttoscreens && (
          <div
            style={{
              position: 'absolute',
              bottom: '2vh',
              right: '1vw',
              zIndex: 151
            }}
          >
            <Button
              color='failsPrimary'
              radius='xl'
              leftSection={renderFailsIcon(fiEyeOn)}
              key={'casttoscreen'}
              onClick={() => {
                this.updateSizes({
                  casttoscreens: true
                })
              }}
              className='fails-btn-raised'
            >
              Start casting
            </Button>
          </div>
        )}
        {this.state.avinterfaceStarted && !this.state.avinterfaceHidden && (
          <FloatingVideo ref={this.floatvideo}>
            <VideoControl
              videoid={this.state.dispvideo}
              id={this.state.id}
              speakerset={this.speakerset}
              avStateHook={(avstate) => {
                this.setState({ avstate })
              }}
              numUsers={this.state.identobj?.idents?.length}
            ></VideoControl>
          </FloatingVideo>
        )}

        <Modal
          title='Select picture'
          opened={this.state.pictbuttondialog}
          size='min(50vw, 48rem)'
          centered
          zIndex={1100}
          overlayProps={{ backgroundOpacity: 0.4 }}
          shadow='xl'
          onClose={this.onHidePictDialog}
        >
          {this.state.pictures && this.state.pictures.length !== 0 && (
            <div className='p-grid'>
              <div className='p-col-12'>
                <PictureSelect
                  value={this.state.pictures}
                  activeIndex={this.state.pictIndex}
                  onItemChange={(e) => {
                    if (
                      !this.state.pictures ||
                      e.index >= this.state.pictures.length
                    )
                      return
                    this.setState({ pictIndex: e.index })
                  }}
                />
              </div>
              <div className='p-col-6'>
                <Button
                  color='failsPrimary'
                  leftSection={
                    <IconPlus size={18} stroke={1.5} aria-hidden='true' />
                  }
                  onClick={this.onAddPicture}
                >
                  Add to lecture
                </Button>
              </div>
            </div>
          )}
          {this.state.pictures && this.state.pictures.length === 0 && (
            <h3> No pictures uploaded! </h3>
          )}
        </Modal>

        <Modal
          title='Select jupyter notebook'
          opened={this.state.ipynbbuttondialog}
          size='lg'
          centered
          zIndex={1100}
          overlayProps={{ backgroundOpacity: 0.4 }}
          shadow='xl'
          onClose={this.onHideIpynbDialog}
        >
          {this.state.ipynbs && this.state.ipynbs.length !== 0 && (
            <div className='p-grid'>
              <div className='p-col-12'>
                <FailsTree
                  value={this.state.ipynbs}
                  defaultExpanded='top'
                  selectionMode='single'
                  nodeTemplate={this.ipynbTemplate}
                />
              </div>
            </div>
          )}
          {(!this.state.ipynbs || this.state.ipynbs.length === 0) && (
            <Fragment> No jupyter notebook uploaded!</Fragment>
          )}
        </Modal>

        <Modal
          title='Arrange elements'
          opened={this.state.arrangebuttondialog}
          size='auto'
          centered
          zIndex={1100}
          overlayProps={{ backgroundOpacity: 0.4 }}
          shadow='xl'
          onClose={this.onHideArrangeDialog}
        >
          <div className='p-grid'>
            <ChannelEdit
              channelinfo={this.state.channelinfo}
              availscreens={this.state.availscreens}
              availscreenchannels={this.availscreenchannels}
              app={this}
            ></ChannelEdit>
          </div>
        </Modal>
        <Modal
          title='Poll'
          opened={typeof this.state.polltask !== 'undefined'}
          size='lg'
          centered
          zIndex={1100}
          overlayProps={{ backgroundOpacity: 0.4 }}
          shadow='xl'
          withCloseButton={
            this.state.polltask === 2 ||
            this.state.polltask === 0 ||
            this.state.polltask === 0.5
          }
          closeOnClickOutside={
            this.state.polltask === 2 ||
            this.state.polltask === 0 ||
            this.state.polltask === 0.5
          }
          closeOnEscape={
            this.state.polltask === 2 ||
            this.state.polltask === 0 ||
            this.state.polltask === 0.5
          }
          onClose={() => {
            this.setState({ polltask: undefined, pollsel: undefined })
          }}
        >
          <Stepper active={pollActiveIndex ?? 0} mb='md'>
            {pollitems.map((item) => (
              <Stepper.Step key={item.label} label={item.label} />
            ))}
          </Stepper>
          {this.state.polltask === 0 && (
            <React.Fragment>
              <SelectableListBox
                value={this.state.pollsel}
                className='p-m-2'
                options={
                  this.state.pollcoll &&
                  this.state.pollcoll.filter(
                    (el) => el.children && el.children.length > 1
                  )
                }
                style={{
                  maxHeight: '60vh',
                  minWidth: '30vw'
                }}
                optionLabel='name'
                optionValue='id'
                itemTemplate={this.pollTemplate}
                onChange={(val) =>
                  this.setState({
                    pollsel: typeof val === 'string' ? val : undefined
                  })
                }
              />
              <div className='p-d-flex p-ai-center'>
                <Switch
                  id='switchPollLG'
                  size='md'
                  checked={this.state.pollLimitedGroup}
                  onChange={(e) =>
                    this.setState({
                      pollLimitedGroup: e.currentTarget.checked
                    })
                  }
                />
                <div className='p-ml-2'>
                  <label
                    htmlFor='switchPollLG'
                    className='p-d-block p-text-bold'
                  >
                    Limited Group Voting
                  </label>
                  {/* p-text-secondary uses the theme's standard muted color */}
                  <small className='p-text-secondary'>
                    {this.state.pollLimitedGroup
                      ? 'Only selected participants.'
                      : 'All participants.'}
                  </small>
                </div>
              </div>
              {this.state.pollsel && !this.state.pollLimitedGroup && (
                <Button
                  color='failsPrimary'
                  leftSection={
                    <IconChartBar size={18} stroke={1.5} aria-hidden='true' />
                  }
                  className='p-m-2'
                  onClick={this.onStartSelPoll}
                >
                  Start poll
                </Button>
              )}
              {this.state.pollsel && this.state.pollLimitedGroup && (
                <Button
                  color='failsPrimary'
                  leftSection={
                    <IconId size={18} stroke={1.5} aria-hidden='true' />
                  }
                  className='p-m-2'
                  onClick={this.onSelParticipantsPoll}
                >
                  Select participants
                </Button>
              )}
            </React.Fragment>
          )}
          {this.state.polltask === 0.5 && (
            <React.Fragment>
              <div className='p-d-flex p-ai-center'>
                <div className='p-mr-2'>
                  <h3>Select voters</h3>
                </div>
              </div>
              {pollpotparticipants.length === 0 && <b> No voters present!</b>}
              {pollpotparticipants.length > 0 && (
                <SelectableListBox
                  optionLabel='displayname'
                  optionValue='userhash'
                  options={pollpotparticipants}
                  style={{
                    maxHeight: '60vh',
                    minHeight: '10vh',
                    minWidth: '30vw'
                  }}
                  itemTemplate={(element: PollPotentialParticipant) => (
                    <span>
                      <FontAwesomeIcon icon={faUser} /> {element.displayname}
                    </span>
                  )}
                  multiple
                  value={this.state.pollparticipants}
                  onChange={(val) =>
                    this.setState({
                      pollparticipants: Array.isArray(val) ? val : []
                    })
                  }
                />
              )}
              {(this.state.pollparticipants?.length ?? 0) > 0 && (
                <Button
                  color='failsPrimary'
                  leftSection={
                    <IconChartBar size={18} stroke={1.5} aria-hidden='true' />
                  }
                  className='p-m-2'
                  onClick={this.onStartSelPoll}
                >
                  Start poll
                </Button>
              )}
            </React.Fragment>
          )}
          {(this.state.polltask === 1 || this.state.polltask === 2) && (
            <React.Fragment>
              <div className='p-d-flex p-ai-center'>
                <div className='p-mr-2'>
                  <h3>
                    {' '}
                    {this.state.curpoll
                      ? maybeUseLatex(
                          this.state.curpoll.name +
                            (this.state.curpoll.multi
                              ? ' (multi)'
                              : ' (single)')
                        )
                      : 'Current poll'}
                  </h3>
                </div>
                {this.state.polltask === 1 && (
                  <div className='p-mr-2'>
                    <FailsIconButton
                      icon={this.state.pollshowres ? fiEyeOn : fiEyeOff}
                      tooltip='Show/hide poll results'
                      openDelay={0}
                      variant='subtle'
                      raised={false}
                      onClick={() =>
                        this.setState({ pollshowres: !this.state.pollshowres })
                      }
                    />
                  </div>
                )}
              </div>
              <BarChart
                data={polldata}
                style={{
                  visibility:
                    this.state.pollshowres || this.state.polltask === 2
                      ? 'visible'
                      : 'hidden'
                }}
                options={{
                  indexAxis: 'x',
                  responsive: true,
                  maintainAspectRatio: true
                }}
              />
              {pollanswers}
              Number of ballots: {numballots} <br></br>
              {this.state.polltask === 1 && (
                <Button
                  color='failsPrimary'
                  leftSection={
                    <IconChartBar size={18} stroke={1.5} aria-hidden='true' />
                  }
                  className='p-m-2'
                  onClick={this.onFinishSelPoll}
                >
                  Finish poll
                </Button>
              )}
              {this.state.polltask === 2 && (
                <React.Fragment>
                  {' '}
                  <h4> Voting is over!</h4>
                  <Button
                    color='failsPrimary'
                    leftSection={
                      <IconCopy size={18} stroke={1.5} aria-hidden='true' />
                    }
                    className='p-m-2'
                    onClick={() =>
                      navigator.clipboard &&
                      navigator.clipboard.writeText(
                        JSON.stringify(
                          {
                            ballots: this.state.pollballots,
                            poll: this.state.curpoll,
                            votes: this.state.pollvotes,
                            eligibleVoters:
                              this.state.pollparticipantsServer ||
                              'unrestricted'
                          },
                          null,
                          2
                        )
                      )
                    }
                  >
                    Report to Clipboard
                  </Button>{' '}
                </React.Fragment>
              )}
            </React.Fragment>
          )}
        </Modal>
      </div>
    )
  }
}
