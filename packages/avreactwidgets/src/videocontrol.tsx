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

/* global PermissionState */

// eslint-disable-next-line import/extensions
import { Button } from 'primereact/button'
// eslint-disable-next-line import/extensions
import { OverlayPanel } from 'primereact/overlaypanel'
import React, { Component } from 'react'
import {
  AVInterface,
  setSetting,
  getSetting,
  type AVVideoInputStream,
  type AVMicrophoneStream,
  type AVTransportStatus,
  type SupportedMedia,
  type BackgroundRemoverType,
  type OpenScreenCastOptions
} from '@fails-components/avcore'
import { AVVideoRender } from './videorender.tsx'
// eslint-disable-next-line import/extensions
import { Dropdown } from 'primereact/dropdown'
// eslint-disable-next-line import/extensions
import { SelectButton } from 'primereact/selectbutton'
// eslint-disable-next-line import/extensions
import { ColorPicker } from 'primereact/colorpicker'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import {
  faTv,
  faMicrophoneAlt,
  faMicrophoneAltSlash,
  faVolumeXmark,
  faVolumeHigh,
  faVideo,
  faVideoSlash
} from '@fortawesome/free-solid-svg-icons'
import { fiScreenCast } from './icons.tsx'
import Color from 'color'
import { DbMeter } from './dbmeter.tsx'
import type { SpeakerSet } from './speakerset.ts'

export interface AVMediaDirectionState {
  audio?: boolean
  video?: boolean
}

export interface AVState {
  playback?: AVMediaDirectionState
  recording?: AVMediaDirectionState
}

export type AVStateHookCallback = (avstate: AVState) => void

export interface VideoControlProps {
  id?: string
  videoid?: string
  speakerset?: SpeakerSet
  avstate?: AVState
  avStateHook?: AVStateHookCallback
  numUsers?: number
  receiveOnly?: boolean
  sendOnly?: boolean
  nobuttonbar?: boolean
  noScreencast?: boolean
}

export interface VideoControlState {
  camera?: AVVideoInputStream
  microphone?: AVMicrophoneStream
  screencast?: AVVideoInputStream
  spkmuted: boolean
  micmuted: boolean
  cameramuted: boolean
  camBackgroundRemOff: boolean
  camBackgroundRemColor: string
  camBackgroundRemType: BackgroundRemoverType
  tvoff: boolean
  screencastMute: boolean
  supportedMedia: SupportedMedia
  transportstate?: AVTransportStatus
  avdevices?: MediaDeviceInfo[] | null
  videoid?: string
  audioid?: string
  audiooutid?: string
  screencastid?: string
  cameraPermit?: PermissionState
  microPermit?: PermissionState
}

interface BackgroundRemoveStoredProps {
  off?: boolean
  color?: string
  type?: BackgroundRemoverType
}

type BackgroundRemoveOptionValue = 'off' | BackgroundRemoverType

interface BackgroundRemoveOption {
  label: string
  value: BackgroundRemoveOptionValue
}

interface DeviceDropdownOption {
  label: string
  deviceId: string
}

export class VideoControl extends Component<
  VideoControlProps,
  VideoControlState
> {
  private avinterf: AVInterface | null = null
  private avstate?: AVState
  private vophid: boolean
  private aophid: boolean
  private aopohid: boolean
  private scophid: boolean
  private videoop: OverlayPanel | null = null
  private audioop: OverlayPanel | null = null
  private audiooutop: OverlayPanel | null = null
  private screencastop: OverlayPanel | null = null
  private videoopclean?: ReturnType<typeof setTimeout>
  private audioopclean?: ReturnType<typeof setTimeout>
  private audiooutopclean?: ReturnType<typeof setTimeout>
  private screencastopclean?: ReturnType<typeof setTimeout>

  constructor(props: VideoControlProps) {
    super(props)
    const initialState: VideoControlState = {
      camera: undefined,
      microphone: undefined,
      spkmuted: false,
      micmuted: true,
      cameramuted: true,
      camBackgroundRemOff: true,
      camBackgroundRemColor: '#caf0f8',
      camBackgroundRemType: 'blur', // can be 'blur' or color
      tvoff: true,
      screencastMute: true,
      supportedMedia: {
        videoin: false,
        videoout: false,
        audioin: false,
        audioout: false,
        screencastout: false,
        screencastin: false
      }
    }

    const bgPropsStr = getSetting('failsbackgroundremoveprops')
    if (bgPropsStr) {
      try {
        const {
          off = true,
          color = '#caf0f8',
          type = 'blur'
        } = JSON.parse(bgPropsStr) as BackgroundRemoveStoredProps

        initialState.camBackgroundRemOff = off
        initialState.camBackgroundRemColor = color
        initialState.camBackgroundRemType = type
      } catch {
        console.log(
          'localStorage failsbackgroundremoveprops broken:',
          bgPropsStr
        )
      }
    }

    this.state = initialState

    this.devicesChanged = this.devicesChanged.bind(this)
    this.transportStateUpdate = this.transportStateUpdate.bind(this)
    this.vophid = true
    this.aophid = true
    this.aopohid = true
    this.scophid = true
  }

  private transportStateUpdate(state: AVTransportStatus): void {
    this.setState({ transportstate: state })
  }

  private syncSpkMuted(): void {
    if (this.props.speakerset) {
      const spkmuted = this.props.speakerset.muted()
      if (spkmuted !== this.state.spkmuted) this.setState({ spkmuted })
    }
  }

  private syncMicMuted(): void {
    if (this.state.microphone) {
      const micmuted = this.state.microphone.muted()
      if (micmuted !== this.state.micmuted) this.setState({ micmuted })
    }
  }

  private backgroundRemSync(): void {
    if (this.state.camera) {
      const off = this.state.camBackgroundRemOff
      const color = this.state.camBackgroundRemColor
      const type = this.state.camBackgroundRemType
      this.state.camera.changeBackgroundRemover({ off, color, type }) // TODO maybe convert color
      setSetting(
        'failsbackgroundremoveprops',
        JSON.stringify({ off, color, type })
      )
    }
    // do nothing otherwise
  }

  private speakerToggle(): void {
    if (this.props.speakerset) {
      const spkmuted = this.state.spkmuted
      if (spkmuted) this.props.speakerset.muteOff()
      else this.props.speakerset.muteOn()
      const avinterf =
        this.avinterf || (this.avinterf = AVInterface.getInterface())
      if (!avinterf) return
      avinterf
        .getAVDevices()
        .then((avdevices) => this.setState({ avdevices }))
        .catch((error: unknown) => {
          console.log('Avdevices error:', error)
        })
      if (!avinterf.getSpeakerDeviceId()) {
        avinterf
          .getSpeakerDevice()
          .then(() => {
            this.setState({
              audiooutid: avinterf.getSpeakerDeviceId()
            })
          })
          .catch((error: unknown) => {
            console.log('getSpeakerDevice', error)
          })
      }

      this.setState({
        spkmuted: !spkmuted,
        audiooutid: avinterf.getSpeakerDeviceId()
      })
    }
  }

  private micToggle(): void {
    if (this.state.microphone) {
      const micmuted = this.state.micmuted
      if (micmuted) this.state.microphone.muteOff()
      else this.state.microphone.muteOn()
      this.setState({ micmuted: !micmuted })
    } else if (this.state.micmuted) {
      if (!this.props.receiveOnly) {
        this.microphoneStart()
          .then((mic) => {
            if (mic) {
              mic.muteOff()
              this.setState({ micmuted: false })
            }
          })
          .catch((error: unknown) =>
            console.log('Problem with microphone start', error)
          )
      } else {
        // no settings in receive only mode
        this.setState({ micmuted: false })
      }
    }
  }

  private camToggle(): void {
    if (this.state.camera) {
      const cammuted = this.state.cameramuted
      if (cammuted) this.state.camera.videoOn()
      else this.state.camera.videoOff()
      this.setState({ cameramuted: !cammuted })
    } else if (this.state.cameramuted) {
      if (!this.props.receiveOnly) {
        this.cameraStart()
          .then((camera) => {
            if (camera) {
              camera.videoOn()
              this.setState({ cameramuted: false })
            }
          })
          .catch((error: unknown) =>
            console.log('Problem with camera start', error)
          )
      } else {
        // no settings in receive only mode
        this.setState({ cameramuted: false })
      }
    }
  }

  private tvToggle(): void {
    const tvoff = this.state.tvoff
    this.setState({ tvoff: !tvoff })
  }

  componentDidMount(): void {
    navigator.mediaDevices.ondevicechange = this.devicesChanged
    this.syncSpkMuted()
    if (this.props.avstate) {
      if (
        this.props.avstate?.playback?.audio !== undefined &&
        !this.props.avstate?.playback?.audio !== this.state.spkmuted
      ) {
        this.speakerToggle()
      }
      if (
        this.props.avstate?.playback?.video !== undefined &&
        !this.props.avstate?.playback?.video !== this.state.tvoff
      ) {
        this.tvToggle()
      }
      if (
        this.props.avstate?.recording?.video !== undefined &&
        !this.props.avstate?.recording?.video !== this.state.cameramuted
      ) {
        this.camToggle()
      }
      if (
        this.props.avstate?.recording?.audio !== undefined &&
        !this.props.avstate?.recording?.audio !== this.state.micmuted
      ) {
        this.micToggle()
      }
    }
    this.setState({ supportedMedia: AVInterface.queryMediaSupported() })
    AVInterface.getInterface()?.addTransportStateListener(
      this.transportStateUpdate
    )
    if (navigator.permissions) {
      // We query the microphone and camera permissions, so that we can inform the user
      navigator.permissions
        .query({ name: 'camera' })
        .then((result) => {
          console.log('initial camera permissions', result.state)
          this.setState({ cameraPermit: result.state })

          result.addEventListener('change', () => {
            console.log('camera permissions changed', result.state)
            this.setState({ cameraPermit: result.state })
          })
        })
        .catch(() => {
          console.log('Problem querying camera permissions')
        })
      navigator.permissions
        .query({ name: 'microphone' })
        .then((result) => {
          console.log('initial microphone permissions', result.state)
          this.setState({ microPermit: result.state })

          result.addEventListener('change', () => {
            console.log('microphone permissions changed', result.state)
            this.setState({ microPermit: result.state })
          })
        })
        .catch(() => {
          console.log('Problem querying camera permissions')
        })
    }
  }

  componentWillUnmount(): void {
    navigator.mediaDevices.ondevicechange = null
    if (this.state.camera) {
      this.state.camera.close()
      this.setState({ camera: undefined })
    }
    if (this.state.microphone) {
      this.state.microphone.close()
      this.setState({ microphone: undefined })
    }
    AVInterface.getInterface()?.removeTransportStateListener(
      this.transportStateUpdate
    )
  }

  componentDidUpdate(
    prevProps: VideoControlProps,
    prevState: VideoControlState
  ): void {
    if (prevProps.id !== this.props.id && this.state.camera) {
      if (this.props.id) this.state.camera.setDestId(this.props.id)
    }
    if (prevProps.id !== this.props.id && this.state.microphone) {
      if (this.props.id) this.state.microphone.setDestId(this.props.id)
    }
    this.syncSpkMuted()
    if (
      this.props.avstate?.playback?.audio !==
        prevProps.avstate?.playback?.audio ||
      this.props.avstate?.playback?.video !==
        prevProps.avstate?.playback?.video ||
      this.props.avstate?.recording?.audio !==
        prevProps.avstate?.recording?.audio ||
      this.props.avstate?.recording?.video !==
        prevProps.avstate?.recording?.video
    ) {
      console.log('AV state change')
      if (
        this.props.avstate?.playback?.audio !== undefined &&
        !this.props.avstate?.playback?.audio !== this.state.spkmuted
      ) {
        console.log(
          'AV state change speaker toggle',
          !this.props.avstate?.playback?.audio,
          this.state.spkmuted
        )
        this.speakerToggle()
      }
      if (
        this.props.avstate?.playback?.video !== undefined &&
        !this.props.avstate?.playback?.video !== this.state.tvoff
      ) {
        console.log(
          'AV state change tv toggle',
          !this.props.avstate?.playback?.video,
          this.state.tvoff
        )
        this.tvToggle()
      }
      if (
        this.props.avstate?.recording?.video !== undefined &&
        !this.props.avstate?.recording?.video !== this.state.cameramuted
      ) {
        console.log('AV state change cam toggle')
        this.camToggle()
      }
      if (
        this.props.avstate?.recording?.audio !== undefined &&
        !this.props.avstate?.recording?.audio !== this.state.micmuted
      ) {
        console.log('AV state change mic toggle')
        this.micToggle()
      }
    }
    if (
      prevState.micmuted !== this.state.micmuted ||
      prevState.cameramuted !== this.state.cameramuted ||
      prevState.tvoff !== this.state.tvoff ||
      prevState.spkmuted !== this.state.spkmuted
    ) {
      if (this.props.avStateHook) {
        this.avstate = {
          playback: { audio: !this.state.spkmuted, video: !this.state.tvoff },
          recording: {
            audio: !this.state.micmuted,
            video: !this.state.cameramuted
          }
        }
        if (this.props.avStateHook) this.props.avStateHook(this.avstate)
      }
    }
    if (
      prevState.camBackgroundRemColor !== this.state.camBackgroundRemColor ||
      prevState.camBackgroundRemOff !== this.state.camBackgroundRemOff ||
      prevState.camBackgroundRemType !== this.state.camBackgroundRemType
    )
      this.backgroundRemSync()
  }

  private async devicesChanged(): Promise<void> {
    const avinterf =
      this.avinterf || (this.avinterf = AVInterface.getInterface())
    if (!avinterf) return
    console.log('devicechanged')
    try {
      const devices = await avinterf.getAVDevices()
      this.setState({ avdevices: devices })
      if (!devices) return
      // video
      const vidind = devices.findIndex(
        (el) => this.state.videoid === el.deviceId && el.kind === 'videoinput'
      )
      if (vidind === -1) {
        const viddev = devices.filter((el) => el.kind === 'videoinput')
        if (viddev.length > 0) {
          this.setVideoSrc(viddev[0].deviceId, true)
        }
      }
      // screenshare
      const scind = devices.findIndex(
        (el) =>
          this.state.screencastid === el.deviceId && el.kind === 'videoinput'
      )
      if (scind === -1) {
        this.setState({ screencastid: undefined })
      }
      // audio
      const audind = devices.findIndex(
        (el) => this.state.audioid === el.deviceId && el.kind === 'audioinput'
      )
      if (audind === -1) {
        const auddev = devices.filter((el) => el.kind === 'audioinput')
        if (auddev.length > 0) {
          this.setAudioSrc(auddev[0].deviceId, true)
        }
      }
      const audindout = devices.findIndex(
        (el) =>
          this.state.audiooutid === el.deviceId && el.kind === 'audiooutput'
      )
      if (audindout === -1) {
        const auddev = devices.filter((el) => el.kind === 'audiooutput')
        if (auddev.length > 0) {
          this.setAudioOut(auddev[0].deviceId, true)
        }
      }
    } catch (error) {
      console.log('devices change error', error)
    }
  }

  private async cameraStart(): Promise<AVVideoInputStream | null | undefined> {
    let cam: AVVideoInputStream | undefined
    try {
      const avinterf =
        this.avinterf || (this.avinterf = AVInterface.getInterface())
      if (!avinterf) return null
      console.log('before openVideoCamera')
      const supported = AVInterface.queryMediaSupported()
      if (!supported.videoin) {
        return null
      }
      const cameraobj = avinterf.openVideoCamera()

      cam = await cameraobj
      if (!cam) return null
      cam.buildOutgoingPipeline()

      if (this.props.id) cam.setDestId(this.props.id)

      // if (this.props.videoid) cam.setSrcId(this.props.videoid)
      this.setState({ camera: cam, videoid: cam.getDeviceId() })
      this.setState({ avdevices: await avinterf.getAVDevices() })
      this.backgroundRemSync()
    } catch (error) {
      console.log('cameraStart failed', error)
    }
    return cam
  }

  private startScreencast({
    desktopElement,
    videoDevice
  }: OpenScreenCastOptions): void {
    try {
      const avinterf =
        this.avinterf || (this.avinterf = AVInterface.getInterface())
      if (!avinterf) return
      const supported = AVInterface.queryMediaSupported()
      if (!supported.screencastin) {
        return
      }
      if (!this.state.screencast) {
        avinterf
          .openScreenCast({ desktopElement, videoDevice })
          .then((screencastobj) => {
            if (!screencastobj) return
            screencastobj.buildOutgoingPipeline()
            screencastobj.videoOn()
            if (this.props.id) screencastobj.setDestId(this.props.id)
            this.setState({ screencast: screencastobj, screencastMute: false })
          })
          .catch((error: unknown) => {
            console.log('Problem opening screencast', error)
          })
      } else {
        this.state.screencast.switchScreencast({ desktopElement, videoDevice })
        this.state.screencast.videoOn()
        this.setState({ screencastMute: false })
      }
    } catch (error) {
      console.log('startScreencast failed', error)
    }
  }

  private stopScreencast(): void {
    try {
      if (this.state.screencast) {
        this.state.screencast.videoOff()
        this.setState({ screencastMute: true })
      }
    } catch (error) {
      console.log('stopScreencast failed', error)
    }
  }

  private async microphoneStart(): Promise<
    AVMicrophoneStream | null | undefined
  > {
    let mic: AVMicrophoneStream | undefined
    try {
      const avinterf =
        this.avinterf || (this.avinterf = AVInterface.getInterface())
      if (!avinterf) return null
      console.log('before openAudioMicrophone')
      const supported = AVInterface.queryMediaSupported()
      if (!supported.audioin) {
        return null
      }
      const microphoneobj = avinterf.openAudioMicrophone()

      mic = await microphoneobj
      if (!mic) return null
      mic.buildOutgoingPipeline()

      if (this.props.id) mic.setDestId(this.props.id)

      // if (this.props.videoid) mic.setSrcId(this.props.videoid)
      this.setState({ microphone: mic, audioid: mic.getDeviceId() })
      this.setState({ avdevices: await avinterf.getAVDevices() })
    } catch (error) {
      console.log('microphoneStart failed', error)
    }
    return mic
  }

  private setVideoSrc(id: string, nosave?: boolean): void {
    console.log('setVideoSrc', id)
    if (this.videoop) this.videoop.hide()
    try {
      if (this.state.camera) this.state.camera.switchCamera(id, nosave)
    } catch (error) {
      console.log('switchCamera failed', error)
    }
    this.setState({ videoid: id })
  }

  private setAudioSrc(id: string, nosave?: boolean): void {
    console.log('setAudioSrc', id)
    if (this.audioop) this.audioop.hide()
    try {
      if (this.state.microphone)
        this.state.microphone.switchMicrophone(id, nosave)
    } catch (error) {
      console.log('switchMicrophone failed', error)
    }
    this.setState({ audioid: id })
  }

  private setAudioOut(id: string, nosave?: boolean): void {
    console.log('setAudioOut', id)
    if (this.audiooutop) this.audiooutop.hide()
    try {
      const avinterf =
        this.avinterf || (this.avinterf = AVInterface.getInterface())
      if (avinterf) avinterf.switchSpeaker(id, nosave)
    } catch (error) {
      console.log('setAudioOut failed', error)
    }
    this.setState({ audiooutid: id })
  }

  render(): React.ReactElement {
    const devices = this.state.avdevices || []
    const labelGenerator = (
      label: string,
      index: number,
      replTitle: string
    ): string => {
      if (typeof label === 'string' && label !== '') return label
      return replTitle + ' ' + index
    }
    const videosrc: DeviceDropdownOption[] = devices
      .filter((el) => el.kind === 'videoinput')
      .map((el, index) => ({
        label: labelGenerator(el.label, index, 'Video Input'),
        deviceId: el.deviceId
      }))
    console.log('videosrc', videosrc)
    console.log('videoid', this.state.videoid)
    const audiosrc: DeviceDropdownOption[] = devices
      .filter((el) => el.kind === 'audioinput')
      .map((el, index) => ({
        label: labelGenerator(el.label, index, 'Audio Input'),
        deviceId: el.deviceId
      }))
    console.log('audiosrc', audiosrc)
    console.log('audioid', this.state.audioid)
    const audioout: DeviceDropdownOption[] = devices
      .filter((el) => el.kind === 'audiooutput')
      .map((el, index) => ({
        label: labelGenerator(el.label, index, 'Audio Output'),
        deviceId: el.deviceId
      }))
    console.log('audioout', audioout, devices)
    console.log('audiooutid', this.state.audiooutid)

    const backgroundRemove: BackgroundRemoveOptionValue = this.state
      .camBackgroundRemOff
      ? 'off'
      : this.state.camBackgroundRemType
    const backRemOptions: BackgroundRemoveOption[] = [
      { label: 'Off', value: 'off' },
      { label: 'Blur', value: 'blur' },
      { label: 'Color', value: 'color' }
    ]

    const backgroundRemoveTemplate = (
      option: BackgroundRemoveOption
    ): React.ReactElement => {
      if (option.value === 'color')
        return (
          <ColorPicker
            className='p-m-r-2 bgColorPicker'
            value={Color(this.state.camBackgroundRemColor).object()}
            format='rgb'
            onChange={(e) =>
              this.setState({
                camBackgroundRemColor: Color(e.value).string()
              })
            }
          />
        )
      return <span className='p-button-label p-c'>{option.label} </span>
    }

    const removeBackgroundActivated = true // deactivate as long as upstrean MediaPipe is broken

    let coninfo: React.ReactElement | undefined
    if (this.state.transportstate || this.props.numUsers) {
      const ts = this.state.transportstate
      coninfo = (
        <React.Fragment>
          {(this.props.numUsers ?? 0) > 1 && (
            <React.Fragment>
              <i className='coninfoicon pi pi-user'></i>{' '}
              {this.props.numUsers}{' '}
            </React.Fragment>
          )}
          {ts?.status === 'connecting' && (
            <i className='coninfoicon pi pi-spin pi-cog'></i>
          )}
          {ts?.status === 'authenticating' && (
            <i className='coninfoicon pi pi-key'></i>
          )}
          {ts?.status === 'failed' && (
            <i className='coninfoicon pi pi-exclamation-triangle'></i>
          )}
          {ts?.status === 'connected' && (
            <i className='coninfoicon pi pi-check'></i>
          )}
          {ts?.type === 'reliable-only' && (
            <React.Fragment> RO </React.Fragment>
          )}
          {ts?.type === 'supports-unreliable' && (
            <React.Fragment> SU </React.Fragment>
          )}
          {ts && ts.type === undefined && <React.Fragment> NO </React.Fragment>}
        </React.Fragment>
      )
    }

    const selbuttonCls = 'p-button-primary p-button-rounded p-m-2'
    const deselbuttonCls = 'p-button-secondary p-button-rounded p-m-2'
    const suppMedia = this.state.supportedMedia
    const buttonbar = (
      <React.Fragment>
        {suppMedia.videoin && !this.props.receiveOnly && (
          <Button
            icon={
              <FontAwesomeIcon
                icon={this.state.cameramuted ? faVideoSlash : faVideo}
              />
            }
            id='bt-video'
            className={this.state.cameramuted ? deselbuttonCls : selbuttonCls}
            onClick={(e) => {
              if (this.vophid) {
                this.videoop?.show(e, e.currentTarget)
                if (this.videoopclean) clearTimeout(this.videoopclean)
                this.videoopclean = setTimeout(() => {
                  clearTimeout(this.videoopclean)
                  if (!this.vophid) this.videoop?.hide()
                }, 15000)
              }
              if (!this.vophid || this.state.cameramuted) this.camToggle()
            }}
          ></Button>
        )}
        {suppMedia.videoout && (
          <Button
            icon={<FontAwesomeIcon icon={faTv} />}
            id='bt-tv'
            className={this.state.tvoff ? deselbuttonCls : selbuttonCls}
            onClick={() => {
              this.tvToggle()
            }}
          ></Button>
        )}
        {suppMedia.audioin && !this.props.receiveOnly && (
          <Button
            icon={
              <FontAwesomeIcon
                icon={
                  this.state.micmuted ? faMicrophoneAltSlash : faMicrophoneAlt
                }
              />
            }
            id='bt-audio'
            className={this.state.micmuted ? deselbuttonCls : selbuttonCls}
            onClick={(e) => {
              if (this.aophid) {
                this.audioop?.show(e, e.currentTarget)
                if (this.audioopclean) clearTimeout(this.audioopclean)
                this.audioopclean = setTimeout(() => {
                  clearTimeout(this.audioopclean)
                  if (!this.aophid) this.audioop?.hide()
                }, 15000)
              }
              if (!this.aophid || this.state.micmuted) this.micToggle()
            }}
          ></Button>
        )}
        {suppMedia.audioout && !this.props.sendOnly && (
          <Button
            icon={
              <FontAwesomeIcon
                icon={this.state.spkmuted ? faVolumeXmark : faVolumeHigh}
              />
            }
            id='bt-audioout'
            className={this.state.spkmuted ? deselbuttonCls : selbuttonCls}
            onClick={(e) => {
              if (this.aopohid && AVInterface.canSwitchSpeaker()) {
                this.audiooutop?.show(e, e.currentTarget)
                if (this.audiooutopclean) clearTimeout(this.audiooutopclean)
                this.audiooutopclean = setTimeout(() => {
                  clearTimeout(this.audiooutopclean)
                  if (!this.aopohid) this.audiooutop?.hide()
                }, 15000)
              }
              if (
                !this.aopohid ||
                this.state.spkmuted ||
                !AVInterface.canSwitchSpeaker()
              )
                this.speakerToggle()
            }}
          ></Button>
        )}
        {suppMedia.screencastin &&
          !this.props.noScreencast &&
          !this.props.receiveOnly && (
            <Button
              icon={fiScreenCast}
              id='bt-screencast'
              className={
                !this.state.screencast || this.state.screencastMute
                  ? deselbuttonCls
                  : selbuttonCls
              }
              onClick={(e) => {
                if (this.scophid) {
                  this.screencastop?.show(e, e.currentTarget)
                  if (this.screencastopclean)
                    clearTimeout(this.screencastopclean)
                  this.screencastopclean = setTimeout(() => {
                    clearTimeout(this.screencastopclean)
                    if (!this.scophid) this.screencastop?.hide()
                  }, 10000)
                  const avinterf =
                    this.avinterf ||
                    (this.avinterf = AVInterface.getInterface())
                  avinterf
                    ?.getAVDevices()
                    .then((avdevices) => this.setState({ avdevices }))
                    .catch((error: unknown) =>
                      console.log('Problem getavdevices', error)
                    )
                }
                // TODO if (!this.scophid || this.state.cameramuted?) this.camToggle()
              }}
            ></Button>
          )}
      </React.Fragment>
    )
    return (
      <React.Fragment>
        <div className='p-d-flex'>
          {!this.props.receiveOnly && (
            <div className='p-mr-0'>
              <DbMeter microphone={this.state.microphone} />
            </div>
          )}
          <div className='p-mr-0'>
            {(!this.state.tvoff && (
              <AVVideoRender
                videoid={this.props.videoid}
                width={16}
              ></AVVideoRender>
            )) ||
              ((suppMedia.videoout ||
                suppMedia.videoin ||
                suppMedia.audioin ||
                suppMedia.audioout) &&
                !this.props.nobuttonbar && (
                  <div className='p-d-flex p-ai-center'>
                    <div className='p-mr-2'>{buttonbar} </div>
                    <div className='p-mr-2'>
                      {coninfo && (
                        <div className='coninfoinline'> {coninfo} </div>
                      )}
                    </div>
                  </div>
                )) ||
              (!this.props.nobuttonbar && (
                <React.Fragment> Unsupported Browser! </React.Fragment>
              ))}
          </div>
        </div>
        {!this.state.tvoff &&
          (suppMedia.videoout ||
            suppMedia.videoin ||
            suppMedia.audioin ||
            suppMedia.audioout) &&
          !this.props.nobuttonbar && (
            <React.Fragment>
              <div className='buttonbar'>{buttonbar}</div>
              <div className='coninfo'>{coninfo}</div>
            </React.Fragment>
          )}
        <OverlayPanel
          ref={(el) => {
            this.videoop = el
          }}
          onShow={() => {
            this.vophid = false
          }}
          onHide={() => {
            if (this.videoopclean) clearTimeout(this.videoopclean)
            this.vophid = true
          }}
        >
          Select videosource: <br />
          <Dropdown
            optionLabel='label'
            optionValue='deviceId'
            value={this.state.videoid}
            options={videosrc}
            onChange={(e) => this.setVideoSrc(e.value)}
            placeholder='Select a video source'
            style={{ maxWidth: '10vw' }}
          />{' '}
          <br />
          {removeBackgroundActivated && (
            <React.Fragment>
              Remove background:
              <SelectButton
                value={backgroundRemove}
                itemTemplate={backgroundRemoveTemplate}
                onChange={(e) => {
                  if (e.value === 'off')
                    this.setState({ camBackgroundRemOff: true })
                  else if (e.value === 'color')
                    this.setState({
                      camBackgroundRemOff: false,
                      camBackgroundRemType: 'color'
                    })
                  else if (e.value === 'blur')
                    this.setState({
                      camBackgroundRemOff: false,
                      camBackgroundRemType: 'blur'
                    })
                }}
                options={backRemOptions}
              />
            </React.Fragment>
          )}
          {this.state.cameraPermit === 'prompt' && (
            <div style={{ width: '10vw', minWidth: '200px' }}>
              <b>Please grant in the browser prompt access to the camera!</b>
              <br />
              (The icon left in the address bar opens a pop-up, where you can
              manually grant FAILS permissions)
            </div>
          )}
          {this.state.cameraPermit === 'denied' && (
            <div style={{ width: '10vw', minWidth: '200px' }}>
              <b>
                Access to the camera is currently denied! Please change the
                setting for this page.
              </b>{' '}
              <br />
              (The icon left in the address bar opens a pop-up, where you can
              manually grant FAILS permissions)
            </div>
          )}
        </OverlayPanel>
        <OverlayPanel
          ref={(el) => {
            this.audioop = el
          }}
          onShow={() => {
            this.aophid = false
          }}
          onHide={() => {
            this.aophid = true
            if (this.audioopclean) clearTimeout(this.audioopclean)
          }}
        >
          Select audiosource: <br />
          <Dropdown
            optionLabel='label'
            optionValue='deviceId'
            value={this.state.audioid}
            options={audiosrc}
            onChange={(e) => this.setAudioSrc(e.value)}
            placeholder='Select an audio source'
            style={{ maxWidth: '10vw' }}
          />
          {this.state.microPermit === 'prompt' && (
            <div style={{ width: '10vw', minWidth: '200px' }}>
              <b>
                Please grant in the browser prompt access to the microphone!
              </b>
              <br />
              (The icon left in the address bar opens a pop-up, where you can
              manually grant FAILS permissions)
            </div>
          )}
          {this.state.microPermit === 'denied' && (
            <div style={{ width: '10vw', minWidth: '200px' }}>
              <b>
                Access to the microphone is currently denied! Please change the
                setting for this page.
              </b>{' '}
              <br />
              (The icon left in the address bar opens a pop-up, where you can
              manually grant FAILS permissions)
            </div>
          )}
        </OverlayPanel>
        <OverlayPanel
          ref={(el) => {
            this.audiooutop = el
          }}
          onShow={() => {
            this.aopohid = false
          }}
          onHide={() => {
            this.aopohid = true
            if (this.audiooutopclean) clearTimeout(this.audiooutopclean)
          }}
        >
          Select audiooutput: <br />
          <Dropdown
            optionLabel='label'
            optionValue='deviceId'
            value={this.state.audiooutid}
            options={audioout}
            onChange={(e) => this.setAudioOut(e.value)}
            placeholder='Select an audio output'
            style={{ maxWidth: '10vw' }}
          />
        </OverlayPanel>
        <OverlayPanel
          ref={(el) => {
            this.screencastop = el
          }}
          onShow={() => {
            this.scophid = false
          }}
          onHide={() => {
            if (this.screencastopclean) clearTimeout(this.screencastopclean)
            this.scophid = true
          }}
        >
          {this.state.screencastMute && (
            <React.Fragment>
              <div className='p-d-flex p-jc-center p-ai-center'>
                <span style={{ marginRight: '5px' }}>Share your screen:</span>
                <Button
                  className='p-button-primary p-button-rounded p-m-2'
                  key='bt-screen-share'
                  icon={fiScreenCast}
                  label='Select source'
                  onClick={() => {
                    this.screencastop?.hide()
                    this.startScreencast({ desktopElement: true })
                  }}
                />
              </div>
              <br />
              <div style={{ display: 'flex', alignItems: 'center' }}>
                <Dropdown
                  optionLabel='label'
                  optionValue='deviceId'
                  value={this.state.screencastid}
                  options={videosrc}
                  onChange={(e) => this.setState({ screencastid: e.value })}
                  placeholder='Select a video source'
                  style={{ maxWidth: '10vw' }}
                />
                <Button
                  className='p-button-primary p-button-rounded p-m-2'
                  key='bt-camera-share'
                  icon={<FontAwesomeIcon icon={faVideo} />}
                  label='Cast video'
                  onClick={() => {
                    this.screencastop?.hide()
                    this.startScreencast({
                      videoDevice: this.state.screencastid
                    })
                  }}
                  disabled={!this.state.screencastid}
                />{' '}
              </div>
            </React.Fragment>
          )}
          {!this.state.screencastMute && (
            <Button
              className='p-button-primary p-button-rounded p-m-2'
              key='bt-screen-share'
              icon={fiScreenCast}
              label='Stop casting'
              onClick={() => {
                this.screencastop?.hide()
                this.stopScreencast()
              }}
            />
          )}
        </OverlayPanel>
      </React.Fragment>
    )
  }
}
