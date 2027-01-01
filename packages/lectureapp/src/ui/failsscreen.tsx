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

import { IconKey, IconWindowMaximize } from '@tabler/icons-react'
import { CloseButton, Drawer, Popover } from '@mantine/core'
import React from 'react'
import { FailsIconButton } from './widgets/failsiconbutton.tsx'
import {
  AVVideoRender,
  FloatingVideo,
  VideoControl
} from '@fails-components/avreactwidgets'
import type { LectureDetailPayload } from '@fails-components/data/socket-api-types'
import type { SocketInterface } from '../socket/interface.ts'
import {
  FailsBasis,
  type FailsBasisProps,
  type FailsBasisState
} from './failsbasis.tsx'
import { fiBroadcastStart } from './icons/icons.tsx'
import failsLogoLong from './logo/logo1.svg'
import failsLogoLongExp from './logo/logo1exp.svg'
import { NoteScreenBase } from './notepad/notepad.tsx'

export type FailsScreenMode = 'connected' | 'disconnected' | 'removed'

export interface FailsScreenState extends FailsBasisState {
  lectdetail: LectureDetailPayload | null
  lastpointermove: number
  screenmode?: FailsScreenMode
  keyInfoOpen?: boolean
}

export class FailsScreen extends FailsBasis<FailsBasisProps, FailsScreenState> {
  private pointerFadeInterval?: ReturnType<typeof setInterval>

  protected override get isscreen(): boolean {
    return true
  }

  public constructor(props: FailsBasisProps) {
    super(props)
    // this.state = {} move to parent
    this.state = {
      ...this.state,
      casttoscreens: false, // may be move to base class
      showscreennumber: false,
      blackbackground: true,
      lectdetail: null,
      lastpointermove: Date.now()
    }
  }

  public componentDidMount(): void {
    console.log('Component mount FailsScreen')
    this.socket.connectScreen()
    this.initializeScreenSocket(this.socket)

    // handles fade in and out of the fullscreen button
    this.pointerFadeInterval = setInterval(() => {
      if (
        this.state.lastpointermove !== 0 &&
        Date.now() - this.state.lastpointermove > 5000
      ) {
        this.setState({ lastpointermove: 0 })
      }
    }, 1000)

    this.commonMount()
  }

  public componentDidUpdate(
    prevProps: FailsBasisProps,
    prevState: FailsScreenState,
    snapshot?: unknown
  ): void {
    this.commonDidUpdate(prevProps, prevState, snapshot)
  }

  public componentWillUnmount(): void {
    console.log('Component unmount FailsScreen')

    if (this.pointerFadeInterval) {
      clearInterval(this.pointerFadeInterval)
      delete this.pointerFadeInterval
    }
    this.socket.disconnect()
    this.commonUnmount()
  }

  private initializeScreenSocket(screensocket: SocketInterface): void {
    this.initializeCommonSocket(screensocket)
    // TODO convert to react
    screensocket.on('lecturedetail', (data) => {
      console.log('got lecture detail', data)
      this.setState({ lectdetail: data })
    })

    /*
    screensocket.on('removeScreen',function(data) {
        
        this.setState((state)=> {let newld=state.lecturedetail;
          if (newld) newld.notepaduuid=null;
          return {casttoscreens: false,
                      screenmode:"removed",
                      lectdetail: newld
                        };});
        console.log("screen was removed from notepad ");
        
        this.setState({casttoscreens: false  } );
    }.bind(this)); */
    screensocket.on('connect', (data) => {
      this.setState({ id: this.socket.id })
      // todo imform size
      this.updateSizes()
      console.log('screensocket connect', data)
      this.setState({
        casttoscreens: false,
        showscreennumber: false,
        screenmode: 'connected'
      })
    })

    screensocket.on('disconnect', () => {
      this.setState({
        casttoscreens: false,
        showscreennumber: false,
        screenmode: 'disconnected',
        reloading: true
      })

      console.log('screensocket disconnect')
    })
  }

  private renderScreenText(): React.ReactElement {
    const failslogo = (
      <div className='p-p-6'>
        <img
          src={this.experimental() ? failsLogoLongExp : failsLogoLong}
          style={{ width: '20vw' }}
          alt='FAILS logo long'
        />
      </div>
    )

    let lectinfo: React.ReactElement | null = null
    if (this.state.lectdetail) {
      lectinfo = (
        <div style={{ textAlign: 'center' }}>
          <h1>{this.state.lectdetail.coursetitle}</h1>
          <h4> {this.state.lectdetail.instructors?.join(', ')} </h4>
          <h2>{this.state.lectdetail.title}</h2>
          <h4> is coming up </h4>
          <br></br>
        </div>
      )
    }
    switch (this.state.screenmode) {
      case 'connected':
        return (
          <div style={{ textAlign: 'center', zIndex: 100, fontSize: '3vh' }}>
            {' '}
            {lectinfo && lectinfo}
            <React.Fragment>
              <h2> Screen connected </h2> Start casting lecture!{' '}
            </React.Fragment>
            <br />
            {failslogo}
          </div>
        )

      case 'disconnected':
        return (
          <div style={{ textAlign: 'center', zIndex: 100, fontSize: '3vh' }}>
            {' '}
            {lectinfo && lectinfo}
            <h2> Screen disconnected </h2>
            {failslogo}
          </div>
        )

      case 'removed':
        return (
          <div style={{ textAlign: 'center', zIndex: 100, fontSize: '3vh' }}>
            {' '}
            {lectinfo && lectinfo}
            <React.Fragment>
              {' '}
              <h2> Screen connected </h2>
              Screen was removed! <br></br>
              Start casting lecture!{' '}
            </React.Fragment>{' '}
            <br />
            {failslogo}
          </div>
        )

      /* case "lecture": {
        return <div  style={{ textAlign: "center"}} ><h1>{this.state.lectdetail.coursetitle}</h1>
        <h4> {this.state.lectdetail.instructors.join(", ")} </h4>
         <h2>{this.state.lectdetail.title}</h2>
        {this.state.lectdetail.todaysinstructor && <div>
            today held by <br></br> {this.state.lectdetail.todaysinstructor.join(", ")}</div>
              }
               <h4> is coming up </h4>
               <tiny> [{this.decoded_screentoken.screenuuid}]  </tiny>
             </div>
       
      }; */
      default: {
        return <div>Not activated!</div>
      }
    }
  }

  public render(): React.ReactElement {
    const pointermove = () => {
      this.setState({
        lastpointermove: Date.now()
      })
    }
    const buttonstyle: React.CSSProperties = {
      position: 'absolute',
      bottom: '2vh',
      right: '2vw',
      zIndex: 101,
      display: 'flex',
      alignItems: 'center'
    }
    return (
      <div onPointerMove={pointermove}>
        {this.screenOverlay()}
        {this.expiredTokenDialog()}
        <NoteScreenBase
          isnotepad={false}
          showscreennumber={this.state.showscreennumber}
          screennumber={this.state.notescreenid}
          bbchannel={this.bbchannel}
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
          hidden={this.state.channeltype !== 'notebooks'}
          screennumbercolor={
            this.state.blackbackground && this.state.casttoscreens
              ? '#FFFFFF'
              : '#000000'
          }
          width={this.props.width}
          height={this.props.height}
          noteref={this.getNoteRef}
          updateSizes={this.updateSizes}
          experimental={this.experimental()}
          features={this.features()}
        ></NoteScreenBase>
        <div
          style={{
            display: this.state.channeltype !== 'screenshare' ? 'none' : 'grid',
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
                this.state.screenshareSourceAVId
              }{' '}
              for channel {this.state.screenshareSourceId}.
            </h3>
          )}
          {this.state.supportedMedia.videoin &&
            this.state.avinterfaceStarted && (
              <AVVideoRender
                screenshareid={this.state.screenshareSourceAVId}
                screenshare={true}
                width={100}
              ></AVVideoRender>
            )}
        </div>
        <Drawer
          opened={!this.state.casttoscreens}
          position='top'
          size='100%'
          withCloseButton={false}
          padding={0}
          zIndex={100}
          closeOnClickOutside={false}
          closeOnEscape={false}
          onClose={() => {}}
        >
          {this.state.screenmode && this.renderScreenText()}
        </Drawer>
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
        {this.state.lastpointermove !== 0 && (
          <div style={buttonstyle}>
            {!(
              this.state.avinterfaceStarted && !this.state.avinterfaceHidden
            ) && (
              <FailsIconButton
                icon={fiBroadcastStart}
                tooltip='Startup audio/video broadcast'
                key={17}
                onClick={() => {
                  this.startUpAVinterface()
                }}
                color='failsPrimary'
                className='fadeMenu p-m-2'
              />
            )}

            <Popover
              opened={Boolean(this.state.keyInfoOpen)}
              onChange={(opened) => this.setState({ keyInfoOpen: opened })}
              withinPortal
              zIndex={500}
              shadow='md'
              withArrow
            >
              <Popover.Target>
                <span style={{ display: 'inline-flex' }}>
                  <FailsIconButton
                    icon={<IconKey size={18} stroke={1.5} aria-hidden='true' />}
                    tooltip='Encryption key'
                    onClick={() => {
                      this.setState((state) => ({
                        keyInfoOpen: !state.keyInfoOpen
                      }))
                    }}
                    color='failsPrimary'
                    className='fadeMenu p-m-2'
                  />
                </span>
              </Popover.Target>
              <Popover.Dropdown
                className='tbChild'
                style={{
                  maxWidth: 'min(24rem, 90vw)',
                  maxHeight: '50vh',
                  overflowY: 'auto'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <CloseButton
                    size='sm'
                    onClick={() => this.setState({ keyInfoOpen: false })}
                  />
                </div>
                {this.state.identobj?.masterdigest && (
                  <React.Fragment>
                    <h4> Masterkey:</h4>
                    <span
                      style={{
                        fontFamily: 'monospace',
                        fontVariantNumeric: 'slashed-zero',
                        display: 'block',
                        maxWidth: '36ch'
                      }}
                    >
                      {this.state.identobj?.masterdigest}
                    </span>
                    <br></br>
                    <br></br>
                    Compare the Masterkey to verify E2E encryption.
                  </React.Fragment>
                )}
              </Popover.Dropdown>
            </Popover>

            <FailsIconButton
              icon={
                <IconWindowMaximize size={18} stroke={1.5} aria-hidden='true' />
              }
              key={1}
              tooltip='Toggle fullscreen'
              onClick={this.toggleFullscreen}
              color='failsPrimary'
              className='fadeMenu p-m-2'
            />
          </div>
        )}
      </div>
    )
  }
}
