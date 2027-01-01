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

import {
  ActionIcon,
  Button,
  ColorPicker,
  ColorSwatch,
  Popover,
  Select
} from '@mantine/core'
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
import {
  IconAlertTriangle,
  IconCheck,
  IconKey,
  IconSettings,
  IconUser
} from '@tabler/icons-react'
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
  videoOpOpen?: boolean
  audioOpOpen?: boolean
  audioOutOpOpen?: boolean
  screencastOpOpen?: boolean
}

interface BackgroundRemoveStoredProps {
  off?: boolean
  color?: string
  type?: BackgroundRemoverType
}

type BackgroundRemoveOptionValue = 'off' | BackgroundRemoverType

interface DeviceSelectOption {
  label: string
  value: string
}

function toRgbString(colorStr: string): string {
  try {
    const rgb = Color(colorStr).rgb().round().array()
    return `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`
  } catch {
    return 'rgb(202, 240, 248)'
  }
}

export class VideoControl extends Component<
  VideoControlProps,
  VideoControlState
> {
  private avinterf: AVInterface | null = null
  private avstate?: AVState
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
      },
      videoOpOpen: false,
      audioOpOpen: false,
      audioOutOpOpen: false,
      screencastOpOpen: false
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
  }

  private hasOpenOverlay(): boolean {
    return Boolean(
      this.state.videoOpOpen ||
      this.state.audioOpOpen ||
      this.state.audioOutOpOpen ||
      this.state.screencastOpOpen
    )
  }

  private closeAllOverlays(): void {
    if (this.videoopclean) {
      clearTimeout(this.videoopclean)
      this.videoopclean = undefined
    }
    if (this.audioopclean) {
      clearTimeout(this.audioopclean)
      this.audioopclean = undefined
    }
    if (this.audiooutopclean) {
      clearTimeout(this.audiooutopclean)
      this.audiooutopclean = undefined
    }
    if (this.screencastopclean) {
      clearTimeout(this.screencastopclean)
      this.screencastopclean = undefined
    }
    if (this.hasOpenOverlay()) {
      this.setState({
        videoOpOpen: false,
        audioOpOpen: false,
        audioOutOpOpen: false,
        screencastOpOpen: false
      })
    }
  }

  private openVideoOp(): void {
    if (this.videoopclean) clearTimeout(this.videoopclean)
    this.setState({ videoOpOpen: true })
    this.videoopclean = setTimeout(() => {
      this.closeVideoOp()
    }, 15000)
  }

  private closeVideoOp(): void {
    if (this.videoopclean) {
      clearTimeout(this.videoopclean)
      this.videoopclean = undefined
    }
    this.setState({ videoOpOpen: false })
  }

  private openAudioOp(): void {
    if (this.audioopclean) clearTimeout(this.audioopclean)
    this.setState({ audioOpOpen: true })
    this.audioopclean = setTimeout(() => {
      this.closeAudioOp()
    }, 15000)
  }

  private closeAudioOp(): void {
    if (this.audioopclean) {
      clearTimeout(this.audioopclean)
      this.audioopclean = undefined
    }
    this.setState({ audioOpOpen: false })
  }

  private openAudioOutOp(): void {
    if (this.audiooutopclean) clearTimeout(this.audiooutopclean)
    this.setState({ audioOutOpOpen: true })
    this.audiooutopclean = setTimeout(() => {
      this.closeAudioOutOp()
    }, 15000)
  }

  private closeAudioOutOp(): void {
    if (this.audiooutopclean) {
      clearTimeout(this.audiooutopclean)
      this.audiooutopclean = undefined
    }
    this.setState({ audioOutOpOpen: false })
  }

  private openScreencastOp(): void {
    if (this.screencastopclean) clearTimeout(this.screencastopclean)
    this.setState({ screencastOpOpen: true })
    this.screencastopclean = setTimeout(() => {
      this.closeScreencastOp()
    }, 10000)
  }

  private closeScreencastOp(): void {
    if (this.screencastopclean) {
      clearTimeout(this.screencastopclean)
      this.screencastopclean = undefined
    }
    this.setState({ screencastOpOpen: false })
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
    if (this.videoopclean) clearTimeout(this.videoopclean)
    if (this.audioopclean) clearTimeout(this.audioopclean)
    if (this.audiooutopclean) clearTimeout(this.audiooutopclean)
    if (this.screencastopclean) clearTimeout(this.screencastopclean)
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
      prevProps.nobuttonbar !== this.props.nobuttonbar ||
      prevState.tvoff !== this.state.tvoff
    ) {
      this.closeAllOverlays()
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
    this.closeVideoOp()
    try {
      if (this.state.camera) this.state.camera.switchCamera(id, nosave)
    } catch (error) {
      console.log('switchCamera failed', error)
    }
    this.setState({ videoid: id })
  }

  private setAudioSrc(id: string, nosave?: boolean): void {
    console.log('setAudioSrc', id)
    this.closeAudioOp()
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
    this.closeAudioOutOp()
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
    const buildSelectOptions = (
      kind: MediaDeviceInfo['kind'],
      replTitle: string
    ): DeviceSelectOption[] => {
      const seen = new Set<string>()
      const options: DeviceSelectOption[] = []
      devices
        .filter((el) => el.kind === kind)
        .forEach((el, index) => {
          if (seen.has(el.deviceId)) return
          seen.add(el.deviceId)
          options.push({
            label: labelGenerator(el.label, index, replTitle),
            value: el.deviceId
          })
        })
      return options
    }
    const videosrc = buildSelectOptions('videoinput', 'Video Input')
    console.log('videosrc', videosrc)
    console.log('videoid', this.state.videoid)
    const audiosrc = buildSelectOptions('audioinput', 'Audio Input')
    console.log('audiosrc', audiosrc)
    console.log('audioid', this.state.audioid)
    const audioout = buildSelectOptions('audiooutput', 'Audio Output')
    console.log('audioout', audioout, devices)
    console.log('audiooutid', this.state.audiooutid)

    const backgroundRemove: BackgroundRemoveOptionValue = this.state
      .camBackgroundRemOff
      ? 'off'
      : this.state.camBackgroundRemType
    const bgRgbColor = toRgbString(this.state.camBackgroundRemColor)

    const removeBackgroundActivated = true // deactivate as long as upstrean MediaPipe is broken

    let coninfo: React.ReactElement | undefined
    if (this.state.transportstate || this.props.numUsers) {
      const ts = this.state.transportstate
      coninfo = (
        <React.Fragment>
          {(this.props.numUsers ?? 0) > 1 && (
            <React.Fragment>
              <IconUser size={16} stroke={1.5} className='coninfoicon' />{' '}
              {this.props.numUsers}{' '}
            </React.Fragment>
          )}
          {ts?.status === 'connecting' && (
            <IconSettings
              size={16}
              stroke={1.5}
              className='coninfoicon fails-icon-spin'
            />
          )}
          {ts?.status === 'authenticating' && (
            <IconKey size={16} stroke={1.5} className='coninfoicon' />
          )}
          {ts?.status === 'failed' && (
            <IconAlertTriangle size={16} stroke={1.5} className='coninfoicon' />
          )}
          {ts?.status === 'connected' && (
            <IconCheck size={16} stroke={1.5} className='coninfoicon' />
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

    const suppMedia = this.state.supportedMedia
    const buttonbar = (
      <React.Fragment>
        {suppMedia.videoin && !this.props.receiveOnly && (
          <Popover
            opened={Boolean(this.state.videoOpOpen)}
            onChange={(opened) => {
              if (!opened) this.closeVideoOp()
            }}
            withinPortal
            zIndex={500}
            shadow='md'
          >
            <Popover.Target>
              <ActionIcon
                id='bt-video'
                aria-label='Camera'
                variant='filled'
                color={
                  this.state.cameramuted ? 'failsSecondary' : 'failsPrimary'
                }
                radius='xl'
                size='2.357rem'
                className='p-m-2'
                onClick={() => {
                  const wasClosed = !this.state.videoOpOpen
                  if (wasClosed) {
                    this.openVideoOp()
                  }
                  if (!wasClosed || this.state.cameramuted) this.camToggle()
                }}
              >
                <FontAwesomeIcon
                  icon={this.state.cameramuted ? faVideoSlash : faVideo}
                />
              </ActionIcon>
            </Popover.Target>
            <Popover.Dropdown>
              Select videosource: <br />
              <Select
                value={this.state.videoid ?? null}
                data={videosrc}
                onChange={(val) => {
                  if (val !== null) this.setVideoSrc(val)
                }}
                placeholder='Select a video source'
                comboboxProps={{ withinPortal: false }}
                style={{ maxWidth: '10vw' }}
              />{' '}
              <br />
              {removeBackgroundActivated && (
                <React.Fragment>
                  Remove background:
                  <div style={{ marginTop: '4px' }}>
                    <Button.Group>
                      <Button
                        size='sm'
                        color='failsPrimary'
                        variant={
                          backgroundRemove === 'off' ? 'filled' : 'default'
                        }
                        onClick={() =>
                          this.setState({ camBackgroundRemOff: true })
                        }
                      >
                        Off
                      </Button>
                      <Button
                        size='sm'
                        color='failsPrimary'
                        variant={
                          backgroundRemove === 'blur' ? 'filled' : 'default'
                        }
                        onClick={() =>
                          this.setState({
                            camBackgroundRemOff: false,
                            camBackgroundRemType: 'blur'
                          })
                        }
                      >
                        Blur
                      </Button>
                      <Button
                        size='sm'
                        color='failsPrimary'
                        aria-label='Background color'
                        variant={
                          backgroundRemove === 'color' ? 'filled' : 'default'
                        }
                        onClick={() =>
                          this.setState({
                            camBackgroundRemOff: false,
                            camBackgroundRemType: 'color'
                          })
                        }
                      >
                        <ColorSwatch color={bgRgbColor} size={16} radius='xs' />
                      </Button>
                    </Button.Group>
                    {backgroundRemove === 'color' && (
                      <div style={{ marginTop: '8px' }}>
                        <ColorPicker
                          format='rgb'
                          value={bgRgbColor}
                          onChange={(val) =>
                            this.setState({
                              camBackgroundRemColor: val
                            })
                          }
                        />
                      </div>
                    )}
                  </div>
                </React.Fragment>
              )}
              {this.state.cameraPermit === 'prompt' && (
                <div style={{ width: '10vw', minWidth: '200px' }}>
                  <b>
                    Please grant in the browser prompt access to the camera!
                  </b>
                  <br />
                  (The icon left in the address bar opens a pop-up, where you
                  can manually grant FAILS permissions)
                </div>
              )}
              {this.state.cameraPermit === 'denied' && (
                <div style={{ width: '10vw', minWidth: '200px' }}>
                  <b>
                    Access to the camera is currently denied! Please change the
                    setting for this page.
                  </b>{' '}
                  <br />
                  (The icon left in the address bar opens a pop-up, where you
                  can manually grant FAILS permissions)
                </div>
              )}
            </Popover.Dropdown>
          </Popover>
        )}
        {suppMedia.videoout && (
          <ActionIcon
            id='bt-tv'
            aria-label='Video playback'
            variant='filled'
            color={this.state.tvoff ? 'failsSecondary' : 'failsPrimary'}
            radius='xl'
            size='2.357rem'
            className='p-m-2'
            onClick={() => {
              this.tvToggle()
            }}
          >
            <FontAwesomeIcon icon={faTv} />
          </ActionIcon>
        )}
        {suppMedia.audioin && !this.props.receiveOnly && (
          <Popover
            opened={Boolean(this.state.audioOpOpen)}
            onChange={(opened) => {
              if (!opened) this.closeAudioOp()
            }}
            withinPortal
            zIndex={500}
            shadow='md'
          >
            <Popover.Target>
              <ActionIcon
                id='bt-audio'
                aria-label='Microphone'
                variant='filled'
                color={this.state.micmuted ? 'failsSecondary' : 'failsPrimary'}
                radius='xl'
                size='2.357rem'
                className='p-m-2'
                onClick={() => {
                  const wasClosed = !this.state.audioOpOpen
                  if (wasClosed) {
                    this.openAudioOp()
                  }
                  if (!wasClosed || this.state.micmuted) this.micToggle()
                }}
              >
                <FontAwesomeIcon
                  icon={
                    this.state.micmuted ? faMicrophoneAltSlash : faMicrophoneAlt
                  }
                />
              </ActionIcon>
            </Popover.Target>
            <Popover.Dropdown>
              Select audiosource: <br />
              <Select
                value={this.state.audioid ?? null}
                data={audiosrc}
                onChange={(val) => {
                  if (val !== null) this.setAudioSrc(val)
                }}
                placeholder='Select an audio source'
                comboboxProps={{ withinPortal: false }}
                style={{ maxWidth: '10vw' }}
              />
              {this.state.microPermit === 'prompt' && (
                <div style={{ width: '10vw', minWidth: '200px' }}>
                  <b>
                    Please grant in the browser prompt access to the microphone!
                  </b>
                  <br />
                  (The icon left in the address bar opens a pop-up, where you
                  can manually grant FAILS permissions)
                </div>
              )}
              {this.state.microPermit === 'denied' && (
                <div style={{ width: '10vw', minWidth: '200px' }}>
                  <b>
                    Access to the microphone is currently denied! Please change
                    the setting for this page.
                  </b>{' '}
                  <br />
                  (The icon left in the address bar opens a pop-up, where you
                  can manually grant FAILS permissions)
                </div>
              )}
            </Popover.Dropdown>
          </Popover>
        )}
        {suppMedia.audioout && !this.props.sendOnly && (
          <Popover
            opened={Boolean(this.state.audioOutOpOpen)}
            onChange={(opened) => {
              if (!opened) this.closeAudioOutOp()
            }}
            withinPortal
            zIndex={500}
            shadow='md'
          >
            <Popover.Target>
              <ActionIcon
                id='bt-audioout'
                aria-label='Speaker'
                variant='filled'
                color={this.state.spkmuted ? 'failsSecondary' : 'failsPrimary'}
                radius='xl'
                size='2.357rem'
                className='p-m-2'
                onClick={() => {
                  const wasClosed = !this.state.audioOutOpOpen
                  if (wasClosed && AVInterface.canSwitchSpeaker()) {
                    this.openAudioOutOp()
                  }
                  if (
                    !wasClosed ||
                    this.state.spkmuted ||
                    !AVInterface.canSwitchSpeaker()
                  )
                    this.speakerToggle()
                }}
              >
                <FontAwesomeIcon
                  icon={this.state.spkmuted ? faVolumeXmark : faVolumeHigh}
                />
              </ActionIcon>
            </Popover.Target>
            <Popover.Dropdown>
              Select audiooutput: <br />
              <Select
                value={this.state.audiooutid ?? null}
                data={audioout}
                onChange={(val) => {
                  if (val !== null) this.setAudioOut(val)
                }}
                placeholder='Select an audio output'
                comboboxProps={{ withinPortal: false }}
                style={{ maxWidth: '10vw' }}
              />
            </Popover.Dropdown>
          </Popover>
        )}
        {suppMedia.screencastin &&
          !this.props.noScreencast &&
          !this.props.receiveOnly && (
            <Popover
              opened={Boolean(this.state.screencastOpOpen)}
              onChange={(opened) => {
                if (!opened) this.closeScreencastOp()
              }}
              withinPortal
              zIndex={500}
              shadow='md'
            >
              <Popover.Target>
                <ActionIcon
                  id='bt-screencast'
                  aria-label='Screencast'
                  variant='filled'
                  color={
                    !this.state.screencast || this.state.screencastMute
                      ? 'failsSecondary'
                      : 'failsPrimary'
                  }
                  radius='xl'
                  size='2.357rem'
                  className='p-m-2'
                  onClick={() => {
                    if (!this.state.screencastOpOpen) {
                      this.openScreencastOp()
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
                >
                  {fiScreenCast()}
                </ActionIcon>
              </Popover.Target>
              <Popover.Dropdown>
                {this.state.screencastMute && (
                  <React.Fragment>
                    <div className='p-d-flex p-jc-center p-ai-center'>
                      <span style={{ marginRight: '5px' }}>
                        Share your screen:
                      </span>
                      <Button
                        color='failsPrimary'
                        variant='filled'
                        radius='xl'
                        className='p-m-2'
                        key='bt-screen-share'
                        leftSection={fiScreenCast()}
                        onClick={() => {
                          this.closeScreencastOp()
                          this.startScreencast({ desktopElement: true })
                        }}
                      >
                        Select source
                      </Button>
                    </div>
                    <br />
                    <div style={{ display: 'flex', alignItems: 'center' }}>
                      <Select
                        value={this.state.screencastid ?? null}
                        data={videosrc}
                        onChange={(val) =>
                          this.setState({ screencastid: val ?? undefined })
                        }
                        placeholder='Select a video source'
                        comboboxProps={{ withinPortal: false }}
                        style={{ maxWidth: '10vw' }}
                      />
                      <Button
                        color='failsPrimary'
                        variant='filled'
                        radius='xl'
                        className='p-m-2'
                        key='bt-camera-share'
                        leftSection={<FontAwesomeIcon icon={faVideo} />}
                        onClick={() => {
                          this.closeScreencastOp()
                          this.startScreencast({
                            videoDevice: this.state.screencastid
                          })
                        }}
                        disabled={!this.state.screencastid}
                      >
                        Cast video
                      </Button>{' '}
                    </div>
                  </React.Fragment>
                )}
                {!this.state.screencastMute && (
                  <Button
                    color='failsPrimary'
                    variant='filled'
                    radius='xl'
                    className='p-m-2'
                    key='bt-screen-share'
                    leftSection={fiScreenCast()}
                    onClick={() => {
                      this.closeScreencastOp()
                      this.stopScreencast()
                    }}
                  >
                    Stop casting
                  </Button>
                )}
              </Popover.Dropdown>
            </Popover>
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
              <div
                className='buttonbar'
                style={
                  this.hasOpenOverlay()
                    ? { opacity: 1, transitionDelay: '0s' }
                    : undefined
                }
              >
                {buttonbar}
              </div>
              <div className='coninfo'>{coninfo}</div>
            </React.Fragment>
          )}
      </React.Fragment>
    )
  }
}
