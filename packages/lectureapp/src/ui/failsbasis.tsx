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

import { faDesktop, faWindowMaximize } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import 'katex/dist/katex.min.css'
// eslint-disable-next-line import/extensions
import { Button } from 'primereact/button'
// eslint-disable-next-line import/extensions
import { confirmDialog } from 'primereact/confirmdialog'
// eslint-disable-next-line import/extensions
import { Dialog } from 'primereact/dialog'
// eslint-disable-next-line import/extensions
import { OverlayPanel } from 'primereact/overlaypanel'
// eslint-disable-next-line import/extensions
import { ProgressBar } from 'primereact/progressbar'
import type { Toast, ToastMessageContentProps } from 'primereact/toast'
import React, { Component } from 'react'
import { AVInterface, type SupportedMedia } from '@fails-components/avcore'
import {
  SpeakerSet,
  type AVState,
  type FloatingVideo
} from '@fails-components/avreactwidgets'
import { KeyStore } from '@fails-components/avkeystore'
import type { PrivacyConfig } from '@fails-components/data/app-api-types'
import type {
  AVOfferType,
  ChannelInfoEntry,
  ClientToServerEvents,
  NoteScreenInfo,
  SocketTokenPayload,
  UpdateSizesPayload
} from '@fails-components/data/socket-api-types'
import {
  ScreenManager,
  type ScreenEntry,
  type ScreenToggleEntry
} from '../misc/screenmanager.ts'
import {
  SocketInterface,
  type InformIdentitiesPayload
} from '../socket/interface.ts'
import type { SimpleEmitEvent } from '../socket/protocol.ts'
import failsLogo from './logo/logo2.svg'
import failsLogoExp from './logo/logo2exp.svg'
import { VideoChat, type VideoChatSender } from './widgets/videochat.tsx'
import type {
  NoteScreenBase,
  NoteScreenBaseUpdateSizesOptions
} from './notepad/notepad.tsx'
import type { AvailScreenChannelEntry } from './widgets/channeledit.tsx'

export interface FailsBasisProps {
  width?: React.CSSProperties['width']
  height?: React.CSSProperties['height']
}

export type FailsChannelType = 'screenshare' | 'notebooks'

export interface FailsBasisState {
  screensToSel: (ScreenEntry | ScreenToggleEntry)[]
  reloading: boolean
  identobj: InformIdentitiesPayload
  avinterfaceStarted: boolean
  avinterfaceHidden: boolean
  supportedMedia: Partial<SupportedMedia>
  gotavstuff: boolean
  tokenexpired?: boolean
  id?: string
  availscreens?: NoteScreenInfo[]
  notescreenid?: number
  casttoscreens?: boolean
  blackbackground?: boolean
  showscreennumber?: boolean
  channelinfo?: ChannelInfoEntry[]
  channeltype?: FailsChannelType
  screenshareSourceId?: string
  screenshareSourceAVId?: string
  bgpdf?: boolean
  avstate?: AVState
  dispvideo?: string
  typeNoteScreenOpening?: string
  dataProcessingAgreementURL?: string
  dataProcessingAgreementLabel?: string
  imprintURL?: string
  imprintLabel?: string
  scrollheight?: number
}

export interface StartUpAVInterfaceOptions {
  hidden?: boolean
}

export interface SendChatMessageOptions {
  chattext: string
  videoquestion?: boolean
  resendSender?: string | false
  showSendername?: boolean
}

export interface WhereToOpenOptions {
  typename: string
  event: React.SyntheticEvent
}

export interface FailsBasisUpdateSizesOptions extends NoteScreenBaseUpdateSizesOptions {
  showscreennumber?: boolean
}

interface AVOfferEntry {
  time: number
  db?: number
  miScChg?: boolean
  channelid?: string
}

type AVOfferBuckets = Record<AVOfferType, Record<string, AVOfferEntry>>

interface AuthorizedVideoQuestion {
  displayname: string
  userhash: string
}

interface VideoQuestionsRegistry {
  authorized: Record<string, AuthorizedVideoQuestion>
  closed: Record<string, { closed: true }>
  panels: Record<string, VideoChat | null>
}

function isAVOfferType(type: string): type is AVOfferType {
  return type === 'video' || type === 'audio' || type === 'screen'
}

export class FailsBasis<
  Props extends FailsBasisProps = FailsBasisProps,
  State extends FailsBasisState = FailsBasisState
> extends Component<Props, State> {
  protected noteref: NoteScreenBase | null = null
  private readonly screenm: ScreenManager
  protected readonly floatvideo: React.RefObject<FloatingVideo | null>
  protected readonly speakerset: SpeakerSet
  protected readonly socket: SocketInterface
  protected readonly bbchannel: MessagePort
  private readonly avchannel: MessagePort
  private avinterf: AVInterface | null = null
  private avoffers: AVOfferBuckets
  private videoquestions: VideoQuestionsRegistry
  protected readonly keystore: KeyStore
  protected availscreenchannels: Record<string, AvailScreenChannelEntry>
  protected toast: Toast | null = null
  protected activeVideoQuestion?: VideoChatSender | null
  protected hasMedia: boolean = false
  protected hasMediaSend: boolean = false
  private opScreens: OverlayPanel | null = null
  private opNoteScreenOpen: OverlayPanel | null = null
  private whereToDeferred?: PromiseWithResolvers<string>

  protected get isscreen(): boolean {
    return false
  }

  protected startVideoQuestion?(): void
  protected blockChat?(userhash: string): void
  protected sendCloseVideoQuestion?(data: { id: string }): void
  protected screenShareActivity?(sid: string): void

  public constructor(props: Props) {
    super(props)

    this.noteref = null
    this.getNoteRef = this.getNoteRef.bind(this)
    this.updateSizes = this.updateSizes.bind(this)

    this.toggleFullscreen = this.toggleFullscreen.bind(this)
    this.servererrorhandler = this.servererrorhandler.bind(this)
    this.setReloading = this.setReloading.bind(this)
    this.setExpiredToken = this.setExpiredToken.bind(this)
    this.setIdentities = this.setIdentities.bind(this)
    this.processAVoffers = this.processAVoffers.bind(this)

    const initialState: FailsBasisState = {
      screensToSel: [],
      reloading: true,
      identobj: { idents: [], masterdigest: 'no masterdigest' },
      avinterfaceStarted: false,
      avinterfaceHidden: true,
      supportedMedia: {},
      gotavstuff: false
    }
    this.state = initialState as State

    this.screenm = new ScreenManager()

    this.floatvideo = React.createRef<FloatingVideo | null>()
    this.speakerset = new SpeakerSet()

    this.socket = SocketInterface.getInterface()
    this.socket.setServerErrorHandler(this.servererrorhandler)
    this.socket.setReloadingHandler(this.setReloading)
    this.socket.setExpiredTokenHandler(this.setExpiredToken)
    this.socket.setInformIdentsHandler(this.setIdentities)

    const bbchannel = new MessageChannel()
    this.socket.setBoardChannel(bbchannel.port1)
    this.bbchannel = bbchannel.port2

    const avchannel = new MessageChannel()
    this.socket.setAVChannel(avchannel.port1)
    this.avchannel = avchannel.port2

    this.avoffers = {
      video: {},
      audio: {},
      screen: {}
    }
    this.videoquestions = {
      authorized: {},
      closed: {},
      panels: {}
    }

    this.keystore = KeyStore.getKeyStore()

    this.availscreenchannels = {}

    // TODO add purpose stuff
  }

  protected setBaseState(update: Partial<FailsBasisState>): void {
    this.setState(update as Pick<State, keyof FailsBasisState>)
  }

  public startUpAVinterface({
    hidden = false
  }: StartUpAVInterfaceOptions = {}): void {
    const userhash = this.socket.getUserHash()
    if (!AVInterface.getInterface()) {
      AVInterface.createAVInterface({ userhash })
      this.avinterf = AVInterface.getInterface() // please hold a reference for the gargabe collector
      AVInterface.setNetworkControl(this.avchannel)
    }
    if (
      AVInterface.getInterface() &&
      (!this.state.avinterfaceStarted ||
        (this.state.avinterfaceHidden && !hidden))
    ) {
      this.setBaseState({
        avinterfaceStarted: true,
        avinterfaceHidden: hidden
      })
    }
  }

  private setReloading(reloading: boolean): void {
    this.setBaseState({ reloading })
  }

  private setExpiredToken(tokenexpired: boolean): void {
    this.setBaseState({ tokenexpired })
  }

  private setIdentities(identobj: InformIdentitiesPayload): void {
    this.setBaseState({ identobj })
  }

  protected decodedToken(): SocketTokenPayload | undefined {
    return this.socket.decodedToken()
  }

  protected expiredTokenDialog(): React.ReactElement {
    return (
      <Dialog
        footer=''
        style={{ width: '30vw' }}
        closeOnEscape={false}
        closable={false}
        showHeader={false}
        modal
        header='Session token time out'
        visible={this.state.tokenexpired}
        onHide={() => {}}
      >
        <div className='p-grid p-align-center'>
          <div className='p-col-3'>
            <img
              src={this.experimental() ? failsLogoExp : failsLogo}
              alt='FAILS logo'
            />
          </div>
          <div className='p-col-9'>
            <p>
              {' '}
              Your authentication token expired! <br /> <br /> You have to close
              the window or tab and reopen FAILS from your LMS!
            </p>
          </div>
        </div>
      </Dialog>
    )
  }

  protected netSendSocket<EventName extends SimpleEmitEvent>(
    command: EventName,
    ...args: Parameters<ClientToServerEvents[EventName]>
  ): void {
    if (this.socket) this.socket.simpleEmit(command, ...args)
  }

  protected initializeCommonSocket(commonsocket: SocketInterface): void {
    commonsocket.on('avoffer', (data) => {
      if (data.id && data.type && isAVOfferType(data.type)) {
        this.avoffers[data.type][data.id] = {
          time: Date.now(),
          db: data.db,
          miScChg: data.miScChg,
          channelid: data.channelid
        }
      }
      if (this.processAVoffers) this.processAVoffers()
      if (!this.state.gotavstuff) this.setBaseState({ gotavstuff: true })
    })

    commonsocket.on('avofferList', (data) => {
      const now = Date.now()
      if (data.offers) {
        const newoffers: AVOfferBuckets = {
          video: {},
          audio: {},
          screen: {}
        }
        data.offers.forEach((el) => {
          if (el.time && Number(el.time) > now - 60 * 1000) {
            if (el.id && el.type && isAVOfferType(el.type))
              newoffers[el.type][el.id] = {
                time: Number(el.time),
                db: el.db,
                miScChg: el.miScChg,
                channelid: el.channelid
              }
          }
        })
        this.avoffers = newoffers
        if (this.processAVoffers) this.processAVoffers()
        if (!this.state.gotavstuff && data.offers.length > 0)
          this.setBaseState({ gotavstuff: true })
      }
    })

    commonsocket.on('vqoffer', (data) => {
      if (data.id && data.type && this.videoquestions.panels[data.id]) {
        if (data.type === 'video')
          this.videoquestions.panels[data.id]?.turnVideoOn(true)
        else if (data.type === 'audio')
          this.videoquestions.panels[data.id]?.turnAudioOn(true)
      }
    })

    commonsocket.on('videoquestion', (data) => {
      if (data.id && data.displayname && data.userhash) {
        if (data.id !== this.state.id) {
          this.videoquestions.authorized[data.id] = {
            displayname: data.displayname,
            userhash: data.userhash
          }
          delete this.videoquestions.closed[data.id]
          this.updateVideoquestions()
        } else {
          // that's me..., I may ask
          if (this.startVideoQuestion) this.startVideoQuestion()
        }
      }
    })

    commonsocket.on('closevideoquestion', (data) => {
      if (data.id) {
        if (data.id !== this.state.id) {
          this.videoquestions.closed[data.id] = {
            closed: true
          }
          delete this.videoquestions.authorized[data.id]
        } else {
          if (this.activeVideoQuestion) {
            this.activeVideoQuestion.closeChat()
            delete this.activeVideoQuestion
          }
        }
      }
      this.updateVideoquestions()
    })

    commonsocket.on('videoquestionList', (data) => {
      if (data.vquestions) {
        const newauthorized: Record<string, AuthorizedVideoQuestion> = {}
        data.vquestions.forEach((el) => {
          if (el.displayname && el.userhash) {
            if (el.id && el.id !== this.state.id) {
              newauthorized[el.id] = {
                displayname: el.displayname,
                userhash: el.userhash
              }
              delete this.videoquestions.closed[el.id]
            }
          }
        })
        this.videoquestions.authorized = newauthorized
        this.updateVideoquestions()
      }
    })
    // commonsocket.removeAllListeners('availscreens')
    commonsocket.on('availscreens', (data) => {
      // we can also figure out a notescreen id
      // console.log('availscreens', data)
      if (data.screens) {
        const notescreenuuid = this.decodedToken()?.notescreenuuid

        const nsid = data.screens.findIndex((el) => el.uuid === notescreenuuid)

        this.setBaseState({ availscreens: data.screens, notescreenid: nsid })
        console.log('notescreenid', nsid)
      }
    })

    commonsocket.on('presinfo', (data) => {
      console.log('data presinfo', data)
      if (!data) return
      const setstate: Partial<FailsBasisState> = {}
      // #error TODO assure that notepads are always within positive range and make sure that changes are immediately
      setstate.casttoscreens = data.casttoscreens === 'true'
      setstate.blackbackground = data.backgroundbw === 'true'
      setstate.showscreennumber = data.showscreennumber === 'true'
      this.setBaseState(setstate)
    })

    commonsocket.on('channelinfo', (data) => {
      // console.log('data channelinfo', data)
      if (!data) return
      const setstate: Partial<FailsBasisState> = {}
      const notescreenuuid = this.decodedToken()?.notescreenuuid
      // #error TODO assure that notepads are always within positive range and make sure that changes are immediately
      setstate.casttoscreens = data.casttoscreens === 'true'
      if (data.backgroundbw)
        setstate.blackbackground = data.backgroundbw === 'true'
      setstate.showscreennumber = data.showscreennumber === 'true'
      if (data.channelinfo) {
        setstate.channelinfo = data.channelinfo
        const channel = data.channelinfo.find(
          (el) =>
            el.notescreens.findIndex((el2) => el2.uuid === notescreenuuid) !==
            -1
        )
        let scrolloffset = 0
        if (channel) {
          if (channel.type === 'screenshare') {
            setstate.channeltype = 'screenshare'
            setstate.screenshareSourceId = channel.channeluuid
            this.startUpAVinterface({ hidden: true })
          } else {
            setstate.channeltype = 'notebooks'
            setstate.screenshareSourceId = undefined
            let notepos = 0
            let curpos = 0
            for (let i = 0; i < channel.notescreens.length; i++) {
              const cur = channel.notescreens[i]
              curpos += cur.scrollheight ? parseFloat(cur.scrollheight) : 0
              if (cur.purpose === 'notepad') notepos = curpos
            }
            if (notepos === 0) {
              if (channel.notescreens.length > 0) {
                const firstHeight = channel.notescreens[0].scrollheight
                notepos = firstHeight ? parseFloat(firstHeight) : 0
              } else {
                notepos = curpos // if there is no notepad, then treat the lonely screen(s), all as a notepad
              }
            }
            for (let i = 0; i < channel.notescreens.length; i++) {
              const cur = channel.notescreens[i]
              // console.log('scrolloffsets', cur.scrollheight, cur.uuid)
              if (cur.scrollheight) scrolloffset -= parseFloat(cur.scrollheight)
              if (cur.uuid === notescreenuuid) break
            }
            scrolloffset += notepos
            // console.log('Final screen scrolloffset', scrolloffset, this.noteref)
            if (this.noteref) this.noteref.setScrollOffset(scrolloffset)
          }
        }
      }
      // console.log('monitor setstate', setstate, data)
      this.setBaseState(setstate)

      /*
      var scrolloffset = 0.;
      console.log("data notepad",data.notepadisscreen,data );
      if (data.notepadisscreen=="true") { //if notepad is a screen all additional screen start in negative area
        // if it is not a screen we have to correct the offset
        scrolloffset =  -parseFloat(data.notepadscrollheight);
      }
      //now we have to add all screenheight up to the current one
      var arr = data.screenheights;
      console.log("data notepad arr",arr);
      if (arr) {
        var length = arr.length;
        var i = 0;
        for (i = 0; i < length; i++) {
          if (!arr[i]) continue;
          var cur = arr[i];
          console.log("calccheck",cur.scrollheight,parseFloat(cur.scrollheight),cur,scrolloffset);
          
          if (cur.uuid == this.decodedToken().screenuuid) {
            break;
          }
          //console.log("screenif",this.decodedToken().screenuuid,cur.uuid );
          scrolloffset -= parseFloat(cur.scrollheight);
        }
        console.log("Final screen scrolloffset",scrolloffset,this.noteref);
        if (this.noteref) this.noteref.setScrollOffset(scrolloffset);
      }
      this.setState({casttoscreens: data.casttoscreens=="true",
              blackbackground: data.backgroundbw=="true"  } */
    })

    commonsocket.on('bgpdfinfo', (data) => {
      console.log('bgpdfinfo commonsocket', data)
      if (data.bgpdfurl) {
        this.updateSizes({ blackbackground: false })
        this.setBaseState({ bgpdf: true })
      }
      if (data.none) this.setBaseState({ bgpdf: false })
      if (this.noteref) {
        this.noteref.receiveBgpdfInfo({
          url: data.bgpdfurl,
          none: !!data.none
        })
      }
    })
  }

  private updateVideoquestions(): void {
    // ok we have an update, we only process it, if we are doing video stuff
    // TODO add test for video stuff
    if (
      this.state.avinterfaceStarted &&
      !this.state.avinterfaceHidden /* &&
        (this.state.avstate?.playback?.audio ||
          this.state.avstate?.playback?.video) */
    ) {
      Object.keys(this.videoquestions.authorized).forEach((id) => {
        if (!this.videoquestions.panels[id]) {
          // we do not have a panel, so plese add it
          const el = this.videoquestions.authorized[id]
          const blockChat = this.blockChat?.bind(this)
          const sendCloseVideoQuestion = this.sendCloseVideoQuestion?.bind(this)
          const retobj = (args: ToastMessageContentProps) => {
            return (
              <VideoChat
                id={id}
                ref={(el2) => {
                  if (el2) {
                    this.videoquestions.panels[id] = el2
                  } else {
                    delete this.videoquestions.panels[id]
                  }
                }}
                blockChat={blockChat ? () => blockChat(el.userhash) : undefined}
                displayName={el.displayname}
                userhash={el.userhash}
                onClose={args.onClose}
                initialAvstate={this.state.avstate}
                speakerset={this.speakerset}
                processAV={this.processAVoffers}
                closeHook={
                  sendCloseVideoQuestion
                    ? () => {
                        sendCloseVideoQuestion({ id })
                      }
                    : undefined
                }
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
              'FailsBasis.updateVideoquestions: toast ref is not available for video question',
              id
            )
          }
        }
      })
    }

    Object.keys(this.videoquestions.closed).forEach((id) => {
      // const el = this.videoquestions.authorized[id]
      if (this.videoquestions.panels[id]) {
        // we do not have a panel, so plese add it
        this.videoquestions.panels[id]?.closeChat()
        delete this.videoquestions.panels[id]
      }
    })
  }

  protected static readonly CHAT_KEY_TIMEOUT_MS = 10_000

  protected sendChatMessageInt({
    chattext,
    videoquestion,
    resendSender,
    showSendername
  }: SendChatMessageOptions): Promise<boolean> {
    const encoder = new TextEncoder()
    const afunc = async (): Promise<boolean> => {
      console.log('Send chat message', chattext, videoquestion)
      const iv = globalThis.crypto.getRandomValues(new Uint8Array(12))
      console.log('Send chat message 1')
      const keyindex = await this.keystore.getCurKeyId(
        FailsBasis.CHAT_KEY_TIMEOUT_MS
      )
      console.log('Send chat message 2')
      const key = await this.keystore.getKey(
        keyindex,
        FailsBasis.CHAT_KEY_TIMEOUT_MS
      )
      console.log('Send chat message 3')
      const message = resendSender ? resendSender + ':\n' + chattext : chattext
      const encData = await globalThis.crypto.subtle.encrypt(
        {
          name: 'AES-GCM',
          iv
        },
        key.e2e,
        encoder.encode(message)
      )
      console.log('Send chat message 4')
      this.netSendSocket('chatquestion', {
        text: 'Encrypted',
        encData,
        keyindex,
        iv,
        videoquestion,
        resend: !!resendSender,
        showSendername
      })
      return true
    }
    return afunc().catch((error) => {
      console.error('Problem in sendChatMessageInt', error)
      const detail = error instanceof Error ? error.message : String(error)
      this.servererrorhandler(
        null,
        'Failed to send chat message: ' + detail,
        null
      )
      return false
    })
  }

  private processAVoffers(): void {
    // avoffers have updated, now we may change everything
    const audio = this.avoffers.audio
    const video = this.avoffers.video
    const screen = this.avoffers.screen
    const selaudio = new Set<string>()

    let selaid: string | undefined
    let seldb = -70

    const la = this.speakerset.getListAudio() || new Set<string>()

    for (const aid in audio) {
      const el = audio[aid]
      if (
        el.db !== undefined &&
        el.time > Date.now() - 10 * 1000 &&
        aid !== this.state.id
      ) {
        if (el.db > -70 || (el.db > -75 && la.has(aid))) selaudio.add(aid)
      }
      if (
        el.db !== undefined &&
        el.db > seldb &&
        aid in video &&
        el.time > Date.now() - 10 * 1000
      ) {
        seldb = el.db
        selaid = aid
      }
    }
    // now we ask the video question folks
    Object.keys(this.videoquestions.authorized).forEach((id) => {
      if (this.videoquestions.panels[id]) {
        const vqla = this.videoquestions.panels[id]?.getListAudio()
        if (vqla) vqla.forEach((el) => selaudio.add(el))
      }
    })
    //
    const dp = this.state.dispvideo
    if (
      dp &&
      audio[dp] &&
      audio[dp].db !== undefined &&
      seldb - audio[dp].db < 10 &&
      audio[dp].time > Date.now() - 15 * 1000 // discard audio after 15 seconds, otherwise even if the other client is long gone we are stuck
    )
      selaid = dp

    if (!selaid) {
      // no audio
      let newvideo = false
      if (dp) {
        if (
          !this.avoffers.video[dp] ||
          this.avoffers.video[dp].time < Date.now() - 30 * 1000 ||
          dp === this.state.id
        ) {
          // we need a new one this
          newvideo = true
        }
      } else newvideo = true
      if (newvideo) {
        // select the most recent
        let curtime = 0
        let curid: string | null = null
        const video = this.avoffers.video
        for (const id in video) {
          if (
            video[id].time > Date.now() - 30 * 1000 &&
            (video[id].time > curtime ||
              (curid === this.state.id && video[id].time > curtime - 5 * 1000))
          ) {
            curtime = video[id].time
            curid = id
          }
        }
        if (curid) {
          selaid = curid
        }
      }
    }
    if (selaid && selaid !== dp) {
      console.log('change video to', selaid)
      this.setBaseState({ dispvideo: selaid })
    }
    // now figure out if the audio has changed
    if (selaudio.size !== la.size || [...selaudio].some((i) => !la.has(i))) {
      // console.log('set Audio IDS', la, selaudio)
      this.speakerset.setAudioIds(selaudio).catch((error) => {
        console.log('problem speakerset', error)
      })
    }
    const availscreenchannels: Record<string, AvailScreenChannelEntry> = {}
    // screentime
    // TODO
    for (const sid in screen) {
      const channelid = screen[sid].channelid
      if (screen[sid].time > Date.now() - 30 * 1000 && channelid) {
        availscreenchannels[channelid] = {
          id: sid
          // may be add other stuff later
        }
      }
      if (screen[sid].miScChg && screen[sid].time > Date.now() - 5 * 1000) {
        // ok, activity on the screen share...
        if (this.screenShareActivity) this.screenShareActivity(sid)
      }
    }
    let screenshareSourceAVId: string | undefined
    if (this.state.screenshareSourceId) {
      screenshareSourceAVId =
        availscreenchannels[this.state.screenshareSourceId]?.id
    }
    if (screenshareSourceAVId !== this.state.screenshareSourceAVId) {
      this.setBaseState({ screenshareSourceAVId })
    }
    this.availscreenchannels = availscreenchannels
  }

  protected servererrorhandler(
    code: number | string | null,
    message: string,
    type: string | null
  ): void {
    console.error('server error', code, message, type)
    if (this.toast) {
      this.toast.show({
        severity: 'error',
        summary: 'Error Message',
        detail: message,
        life: 20000
      })
    } else {
      console.error('FailsBasis.servererrorhandler: toast ref is not available')
    }
  }

  protected experimental(): boolean {
    const exp = window.location.pathname.includes('experimental')
    const token = this.decodedToken()
    // console.log('token', token)
    if (exp && token && token.appversion === 'stable') {
      console.log(
        'token app version and path does not match',
        window.location.pathname,
        token.appversion
      )
    }
    return exp
  }

  protected features(): string[] {
    const token = this.decodedToken()
    return token?.features || []
  }

  protected loadDataDialog(): React.ReactElement {
    return (
      <Dialog
        header='(Re-)loading data'
        footer=''
        visible={this.state.reloading}
        style={{ width: '30vw' }}
        closeOnEscape={false}
        closable={false}
        showHeader={false}
        modal
        onHide={() => {}}
      >
        <div className='p-grid p-align-center'>
          <div className='p-col-3'>
            <img
              src={this.experimental() ? failsLogoExp : failsLogo}
              alt='FAILS logo'
            />
          </div>
          <div className='p-col-9'>
            <div className='p-d-flex p-flex-column'>
              <div className='p-mb-2 p-p-2'>
                Board data is currently loaded or server is disconnected.
                <br />
                Please be patient. <br />
              </div>
              <div className='p-mb-2  p-p-2'>
                <ProgressBar style={{ height: '6px' }} mode='indeterminate' />
              </div>
            </div>
          </div>
        </div>
      </Dialog>
    )
  }

  public async toggleFullscreen(
    event: React.MouseEvent<HTMLButtonElement>
  ): Promise<void> {
    const ret = await this.screenm.toggleFullscreen()
    if (ret.status === 'selector' && this.opScreens) {
      this.setBaseState({ screensToSel: ret.screens })
      this.opScreens.toggle(event)
    }
  }

  protected screenOverlay(): React.ReactElement {
    const screenbuttons = this.state.screensToSel.map((el) => (
      <Button
        className={
          el.isCurrent
            ? 'p-button-primary  p-button-rounded p-m-2'
            : 'p-button-secondary p-button-rounded p-m-2'
        }
        key={el.number}
        icon={<FontAwesomeIcon icon={faDesktop} className='p-m-1' />}
        label={
          ' ' + (el.number + 1) + (el.isCurrent ? ' (current)' : ' (other)')
        }
        onClick={() => {
          this.opScreens?.hide()
          if ('toggle' in el) el.toggle()
        }}
      />
    ))

    return (
      <OverlayPanel
        ref={(el) => {
          this.opScreens = el
        }}
      >
        <h3> Fullscreen on </h3>
        {screenbuttons}
      </OverlayPanel>
    )
  }

  protected whereToOpen({
    typename,
    event
  }: WhereToOpenOptions): Promise<string> {
    if (this.whereToDeferred) {
      const deferred = this.whereToDeferred
      delete this.whereToDeferred
      deferred.reject()
    }
    const deferred = Promise.withResolvers<string>()
    this.whereToDeferred = deferred

    this.screenm
      .queryExtended()
      .then((ret) => {
        if (ret.status === 'selector' && this.opNoteScreenOpen) {
          this.setBaseState({ screensToSel: ret.screens })
          console.log('Notepadscreen event', event)
          this.setBaseState({ typeNoteScreenOpening: typename })
          const target = event.target as
            | (EventTarget & {
                offsetHeight?: number
              })
            | null
          if (target) {
            if (typeof target.offsetHeight === 'undefined') {
              target.offsetHeight = 0 // fixes isssue in prime react
            }
          }
          this.opNoteScreenOpen.toggle(event)
        } else {
          deferred.resolve('')
          delete this.whereToDeferred
        }
      })
      .catch((error) => {
        console.log('Problem in whereToOpen', error)
        delete this.whereToDeferred
        deferred.reject(error)
      })

    return deferred.promise
  }

  // Overlay to choose, if the notepad or screen should be opened
  // on another screen
  protected openNotepadScreenOverlay(): React.ReactElement {
    const selOption = (openoption: string) => {
      if (this.whereToDeferred) {
        const deferred = this.whereToDeferred
        delete this.whereToDeferred
        deferred.resolve(openoption)
      }
    }
    const screenbuttons = this.state.screensToSel.map((el) => (
      <Button
        className={
          !el.isCurrent
            ? 'p-button-primary  p-button-rounded p-m-2'
            : 'p-button-secondary p-button-rounded p-m-2'
        }
        key={el.number}
        icon={<FontAwesomeIcon icon={faDesktop} className='p-m-1' />}
        label={
          'Fullscreen ' +
          (el.number + 1) +
          (el.isCurrent ? ' (current)' : ' (other)')
        }
        onClick={() => {
          this.opNoteScreenOpen?.hide()
          // TODO get info
          const openoption = `,left=${el?.screen?.availLeft},top=${el?.screen?.availTop},width=${el?.screen?.availWidth},height=${el?.screen?.availHeight},fullscreen`
          this.setBaseState({ typeNoteScreenOpening: undefined })
          selOption(openoption)
        }}
      />
    ))
    screenbuttons.unshift(
      <Button
        className='p-button-secondary p-button-rounded p-m-2'
        key='Window'
        icon={<FontAwesomeIcon icon={faWindowMaximize} className='p-m-1' />}
        label='Window'
        onClick={() => {
          this.opNoteScreenOpen?.hide()
          const openoption = ''
          this.setBaseState({ typeNoteScreenOpening: undefined })
          selOption(openoption)
        }}
      />
    )

    return (
      <OverlayPanel
        ref={(el) => {
          this.opNoteScreenOpen = el
        }}
        onHide={() => {
          if (this.whereToDeferred) {
            const deferred = this.whereToDeferred
            delete this.whereToDeferred
            deferred.reject()
          }
        }}
      >
        <h3> Open {this.state.typeNoteScreenOpening} as</h3>
        {screenbuttons}
      </OverlayPanel>
    )
  }

  protected commonMount(): void {
    // check for features
    if (document.featurePolicy) {
      console.log(
        'allowed website features',
        document.featurePolicy.allowedFeatures()
      )
      console.log(
        'allowed origins for feature camera',
        document.featurePolicy.getAllowlistForFeature('camera')
      )
    }
    const isBlink =
      navigator.userAgentData?.brands?.some((b) => b.brand === 'Chromium') ||
      window.chrome !== undefined
    if (!isBlink) {
      confirmDialog({
        message:
          'Please use a Blink based browser such as Chrome, Chromium, Edge, etc..!',
        header: 'Unsupported browser warning',
        icon: 'pi pi-exclamation-triangle',
        acceptLabel: 'Ok',
        rejectClassName: 'hiddenButton'
      })
    }
    const expmedia = this.features().includes('avbroadcast')
    const supportedMedia = AVInterface.queryMediaSupported()
    this.setBaseState({ supportedMedia })
    this.hasMedia =
      (supportedMedia.videoin ||
        supportedMedia.videoout ||
        supportedMedia.audioin ||
        supportedMedia.audioout) &&
      expmedia
    this.hasMediaSend =
      (supportedMedia.videoout || supportedMedia.audioout) && expmedia

    fetch(new URL('/config/privacy.json', window.location.origin), {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json'
      }
    })
      .then(async (res) => {
        if (!res.ok) {
          throw new Error('HTTP error! status:' + res.status)
        }
        const config = (await res.json()) as PrivacyConfig | null
        console.log('We got a privacy config', config)
        if (config?.dataProcessingAgreementURL || config?.imprintURL) {
          const {
            dataProcessingAgreementURL,
            dataProcessingAgreementLabel,
            imprintURL,
            imprintLabel
          } = config
          this.setBaseState({
            dataProcessingAgreementURL,
            dataProcessingAgreementLabel,
            imprintURL,
            imprintLabel
          })
        }
      })
      .catch((error) => {
        console.log(
          'Get config/privacy.json problem/not found, this must not be an error',
          error
        )
      })
  }

  protected commonDidUpdate(
    _prevProps: Props,
    prevState: State,
    _snapshot?: unknown
  ): void {
    if (this.state.avstate !== prevState.avstate) {
      // we have to inform all video messages
      if (
        (this.state?.avstate?.playback?.audio ||
          this.state?.avstate?.playback?.video) !==
        (prevState?.avstate?.playback?.audio ||
          prevState?.avstate?.playback?.video)
      ) {
        this.updateVideoquestions()
      }
      Object.values(this.videoquestions.panels).forEach((panel) => {
        if (panel) panel.informAvstate(this.state.avstate)
        else console.log('WEIRD panel', this.videoquestions.panels, panel)
      })
    }
  }

  protected commonUnmount(): void {
    this.speakerset.close()
  }

  protected getNoteRef(ref: NoteScreenBase | null): void {
    // console.log('getNoteRef')
    this.noteref = ref
    /*  this.noteref.setHasControl(true);
    this.noteref.reactivateToolBox(); */
  }

  public updateSizes(args?: FailsBasisUpdateSizesOptions): void {
    if (this.noteref) {
      // console.log('checko us', this.noteref.blackboard.current)
      const data: UpdateSizesPayload = {
        scrollheight: this.noteref.blackboard.current?.scrollheight() ?? 1,
        // isscreen: this.isscreen,
        /*   backgroundbw: this.state.blackbackground, */
        showscreennumber: this.state.showscreennumber
      }
      // console.log('update sizes', data, args)
      if (args && args.scrollheight) data.scrollheight = args.scrollheight
      if (args && typeof args.blackbackground !== 'undefined')
        data.backgroundbw = args.blackbackground
      if (args && typeof args.showscreennumber !== 'undefined')
        data.showscreennumber = args.showscreennumber
      // console.log('update sizes2', data, args)
      if (!this.isscreen) {
        // data.isalsoscreen=this.state.notepadisscreen;
        if (this.state.casttoscreens)
          data.casttoscreens = this.state.casttoscreens
        // data.showscreennumber=this.state.showscreennumber;
        // if (args && typeof args.notepadisscreen!== 'undefined') data.isalsoscreen=args.notepadisscreen;
        if (args && typeof args.casttoscreens !== 'undefined')
          data.casttoscreens = args.casttoscreens
        // if (args && typeof args.showscreennumber!== 'undefined') data.showscreennumber=args.showscreennumber;
      }

      if (this.netSendSocket) this.netSendSocket('updatesizes', data)
    }
    if (args) this.setBaseState(args)
  }
}
