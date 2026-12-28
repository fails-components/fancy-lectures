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
/* global MessageEventSource */
import React, { Component } from 'react'
import failsLogoLong from './logo/logo1.svg'
import failsLogoLongExp from './logo/logo1exp.svg'
// eslint-disable-next-line import/extensions
import { RadioButton } from 'primereact/radiobutton'
// eslint-disable-next-line import/extensions
import { Button } from 'primereact/button'
import QRCode from 'qrcode.react'
import { ScreenManager, type ScreenToggleEntry } from '../misc/screenmanager.ts'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faDesktop } from '@fortawesome/free-solid-svg-icons'
import { io, type Socket } from 'socket.io-client'
import { v4 as uuidv4 } from 'uuid'

export type WelcomePurpose = 'lecture' | 'screen' | 'notes'

export interface WelcomeProps {
  purposesetter: (purpose: WelcomePurpose) => void
}

export interface WelcomeState {
  purpose: WelcomePurpose
  logincode: string | null
  fullscreen: boolean
  screens?: ScreenToggleEntry[]
  dataProcessingAgreementURL?: string
  dataProcessingAgreementLabel?: string
  imprintURL?: string
  imprintLabel?: string
}

export interface AuthRequestPayload {
  id: string
  purpose: WelcomePurpose
}

interface AuthRequestEntry extends AuthRequestPayload {
  win?: Window
}

export interface ReqProcessedEntry {
  id: string
  purpose: WelcomePurpose
  token: string
}

interface PrivacyConfig {
  dataProcessingAgreementURL?: string
  dataProcessingAgreementLabel?: string
  imprintURL?: string
  imprintLabel?: string
}

type WelcomeWindowMessage =
  | { slavemode: true; logincode: string | null }
  | {
      slavemodeAck: true
      slaveRequests: AuthRequestPayload[]
      slaveId: string
    }
  | { reqprocessed: ReqProcessedEntry[] }
  | { logincode: string }
  | { changePurpose: true; purpose: WelcomePurpose; id: string }

export class Welcome extends Component<WelcomeProps, WelcomeState> {
  private screenm: ScreenManager
  private clientId: string
  private requests: AuthRequestEntry[]
  private requestpoint: Map<string, AuthRequestEntry>
  private socket: Socket | null = null
  private requestTimer?: number
  private master?: number
  private masterwin?: Window
  private pendingPopupCleanups: Set<() => void> = new Set()

  constructor(props: WelcomeProps) {
    super(props)
    this.state = {
      purpose: 'lecture',
      logincode: null,
      fullscreen: false
    }

    this.screenChange = this.screenChange.bind(this)

    this.screenm = new ScreenManager({ informScreenChange: this.screenChange })

    this.screenm.initializeScreenInfo()

    this.toggleFullscreen = this.toggleFullscreen.bind(this)
    this.sendRequests = this.sendRequests.bind(this)
    this.changePurpose = this.changePurpose.bind(this)
    this.messageHandle = this.messageHandle.bind(this)
    this.openWindow = this.openWindow.bind(this)
    this.reqprocessed = this.reqprocessed.bind(this)
    this.networkerror = this.networkerror.bind(this)

    this.clientId = Math.random().toString(36).substring(2, 11)

    this.requests = []
    this.requestpoint = new Map()
    const myrequest: AuthRequestEntry = {
      purpose: 'lecture',
      id: this.clientId
    }
    this.requests.push(myrequest)
    this.requestpoint.set(this.clientId, myrequest)
  }

  private isWindowSource(source: MessageEventSource | null): source is Window {
    return (
      source !== null &&
      !(source instanceof MessagePort) &&
      (typeof ServiceWorker === 'undefined' ||
        !(source instanceof ServiceWorker))
    )
  }

  private reqprocessed(data: unknown): void {
    if (Array.isArray(data)) {
      const entries = data as ReqProcessedEntry[]
      let mytoken: ReqProcessedEntry | null = null
      for (let i = 0; i < entries.length; i++) {
        const cur = entries[i]
        if (cur.id === this.clientId) mytoken = cur
        else {
          // post to respective client
          const entry = this.requestpoint.get(cur.id)
          if (entry && entry.win) {
            entry.win.postMessage(
              { reqprocessed: entries },
              window.location.origin
            )
          }
        }
      }
      if (mytoken) {
        sessionStorage.setItem('failspurpose', mytoken.purpose)
        sessionStorage.setItem('failstoken', mytoken.token)
        this.props.purposesetter(mytoken.purpose)
      }
    }
  }

  private networkerror(data?: unknown): void {
    console.error('Auth socket error', data)
    this.setState({ logincode: null })
  }

  public componentDidMount(): void {
    console.log('Component mount welcome')
    const authhandler =
      window.location.protocol +
      '//' +
      window.location.hostname +
      (window.location.port !== '' ? ':' + window.location.port : '')
    this.socket = io(authhandler + '/auth', {
      path: '/auth.io',
      multiplex: false,
      transports: ['websocket']
    })

    this.socket.removeAllListeners('reqprocessed')
    this.socket.on('reqprocessed', this.reqprocessed)
    this.socket.removeAllListeners('error')
    this.socket.on('error', this.networkerror)
    window.addEventListener('message', this.messageHandle)
    this.sendRequests()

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
          this.setState({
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

  public componentWillUnmount(): void {
    console.log('Component unmount welcome')
    if (this.socket) {
      this.socket.disconnect()
      this.socket = null
    }
    if (this.requestTimer) window.clearTimeout(this.requestTimer)
    delete this.requestTimer
    for (const cleanup of this.pendingPopupCleanups) {
      cleanup()
    }
    this.pendingPopupCleanups.clear()
    window.removeEventListener('message', this.messageHandle)
  }

  private notSlave(): boolean {
    return !this.master || Date.now() - this.master > 60 * 2 * 1000
  }

  private sendRequests(): void {
    if (this.requestTimer) window.clearTimeout(this.requestTimer)
    console.log('send requests')
    if (this.notSlave()) {
      if (!this.socket) {
        console.error('Auth socket not connected')
        return
      }
      const srequests: AuthRequestPayload[] = this.requests.map((el) => ({
        id: el.id,
        purpose: el.purpose
      }))
      this.socket.emit('request', { reqs: srequests }, (code: string) => {
        if (this.notSlave()) this.distributeLogincode(code)
      })
    }
    this.requestTimer = window.setTimeout(this.sendRequests, 10 * 60 * 1000)
  }

  private distributeLogincode(code: string): void {
    for (let i = 0; i < this.requests.length; i++) {
      const cur = this.requests[i]
      if (cur.id !== this.clientId && cur.win)
        cur.win.postMessage({ logincode: code }, window.location.origin)
    }
    this.setState({ logincode: code })
  }

  private screenChange(): void {
    console.log('screenchange!')
    if (this.screenm.isFullscreen()) {
      this.setState({ fullscreen: true, screens: undefined })
    } else {
      this.setState({ fullscreen: false, screens: this.screenm.getScreens() })
    }
  }

  private async toggleFullscreen(): Promise<void> {
    const ret = await this.screenm.toggleFullscreen()
    console.log('ret screenmanager', ret)
  }

  private changePurpose(val: WelcomePurpose): void {
    this.setState({ purpose: val })
    const myentry = this.requestpoint.get(this.clientId)
    if (myentry) {
      myentry.purpose = val
    } else {
      console.error('Missing requestpoint entry for clientId', this.clientId)
    }
    if (this.masterwin) {
      this.masterwin.postMessage(
        {
          changePurpose: true,
          purpose: val,
          id: this.clientId
        },
        window.location.origin
      )
    }
    this.sendRequests()
  }

  private openWindow(): void {
    const targeturl =
      window.location.protocol +
      '//' +
      window.location.hostname +
      (window.location.port !== '' ? ':' + window.location.port : '') +
      '/static/lecture/'
    console.log('debug target url', targeturl)

    const newwindow = window.open(
      targeturl,
      uuidv4(),
      'height=600,width=1000,modal=yes,alwaysRaised=yes,menubar=yes,toolbar=yes'
    )

    if (!newwindow) console.log('Opening window failed')
    else {
      let postcount = 0
      const cleanup = (): void => {
        window.clearInterval(intervalId)
        window.removeEventListener('message', messageHandle)
        this.pendingPopupCleanups.delete(cleanup)
      }
      const messageHandle = (event: MessageEvent<unknown>): void => {
        if (
          event.origin !== window.location.origin ||
          event.source !== newwindow
        ) {
          return
        }
        const data = event.data as
          Partial<WelcomeWindowMessage> | null | undefined
        if (data && 'slavemodeAck' in data && data.slavemodeAck) {
          cleanup()
        }
      }
      const intervalId = window.setInterval(() => {
        if (newwindow.closed) {
          cleanup()
          return
        }
        newwindow.postMessage(
          {
            slavemode: true,
            logincode: this.state.logincode
          },
          window.location.origin
        )
        if (postcount >= 50) cleanup() // if it was not loaded after 10 seconds forget about it
        postcount++
      }, 200)
      this.pendingPopupCleanups.add(cleanup)
      window.addEventListener('message', messageHandle)
    }
  }

  private messageHandle(event: MessageEvent<unknown>): void {
    const data = event.data as Partial<WelcomeWindowMessage> | null | undefined
    if (event && data) {
      if (event.origin !== window.location.origin) {
        console.log('origin check', event.origin)
        return
      }
      if ('slavemode' in data && data.slavemode) {
        if (this.isWindowSource(event.source)) {
          console.log('enter slave mode', data.logincode)
          this.setState({ logincode: data.logincode ?? null })
          const slreqs: AuthRequestPayload[] = this.requests.map((el) => ({
            purpose: el.purpose,
            id: el.id
          }))
          const mess = {
            slavemodeAck: true,
            slaveRequests: slreqs,
            slaveId: this.clientId
          }
          event.source.postMessage(mess, window.location.origin)
          this.master = Date.now()
          this.masterwin = event.source
        }
      } else if ('reqprocessed' in data && data.reqprocessed) {
        // we have a token
        this.reqprocessed(data.reqprocessed)
      } else if ('logincode' in data && data.logincode) {
        console.log('got logincode', data.logincode)
        this.distributeLogincode(data.logincode)
        this.master = Date.now()
      } else if (
        'changePurpose' in data &&
        data.changePurpose &&
        data.id &&
        data.purpose
      ) {
        const entry = this.requestpoint.get(data.id)
        if (entry) {
          entry.purpose = data.purpose
        } else {
          console.error('Unknown requestpoint id for changePurpose', data.id)
        }
        if (this.masterwin) {
          this.masterwin.postMessage(
            {
              changePurpose: true,
              purpose: data.purpose,
              id: data.id
            },
            window.location.origin
          )
        }
        this.sendRequests()
      } else if (
        'slaveRequests' in data &&
        data.slaveRequests &&
        this.isWindowSource(event.source)
      ) {
        if (this.masterwin)
          this.masterwin.postMessage(data, window.location.origin)
        const sourceWin = event.source
        const requests = data.slaveRequests
        requests.forEach((el) => {
          if (el.purpose && el.id) {
            const existing = this.requestpoint.get(el.id)
            if (existing) {
              existing.purpose = el.purpose
              existing.win = sourceWin
            } else {
              const newel: AuthRequestEntry = {
                purpose: el.purpose,
                id: el.id,
                win: sourceWin
              }
              this.requestpoint.set(el.id, newel)
              this.requests.push(newel)
            }
          }
        })
        this.sendRequests()
      }
    }
  }

  public render(): React.ReactNode {
    const experimental = window.location.pathname.includes('experimental')
    let fullscreensbuttons: React.ReactNode
    if (
      this.state.fullscreen ||
      (this.state.screens && this.state.screens.length === 1) ||
      !this.state.screens
    ) {
      fullscreensbuttons = (
        <Button
          icon='pi pi-window-maximize'
          style={{ width: '2vw', height: '2vw' }}
          key={'fsbutton'}
          onClick={this.toggleFullscreen}
          className='p-button-primary p-button-raised p-button-rounded fadeMenu'
        />
      )
    } else {
      fullscreensbuttons = this.state.screens.map((el) => (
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
            el.toggle()
          }}
        />
      ))
    }
    return (
      <div className='p-d-flex p-flex-column fade-in-welcome'>
        <div className='p-mb-2 p-as-center'>
          <img
            src={experimental ? failsLogoLongExp : failsLogoLong}
            style={{ width: '50vw' }}
            alt='FAILS logo long'
          />
        </div>
        <div className='p-mb-2'>
          <div className='p-d-flex  p-jc-center'>
            <div
              className='p-mr-2 p-p-4 p-as-center'
              style={{ fontSize: '1.2vw', width: '40%', color: '#023e8a' }}
            >
              <div className='p-d-flex p-flex-column'>
                <div className='p-mb-2 p-as-center'>
                  <h1>You are currently not logged in. </h1>
                  <p>
                    Please start FAILS directly from your LMS or authorize this
                    window in your LMS using the QR code or code on this
                    page.{' '}
                  </p>
                </div>
                <div className='p-mb-2 p-as-center'>
                  <div className='p-grid p-align-center'>
                    <div className='p-col-6'>
                      <h2> Window function </h2>
                      <span>
                        <div className='p-field-radiobutton'>
                          <RadioButton
                            inputId='lecture'
                            name='notepad'
                            value='lecture'
                            onChange={(e) =>
                              this.changePurpose(e.value as WelcomePurpose)
                            }
                            checked={this.state.purpose === 'lecture'}
                          />
                          <label htmlFor='lecture'>
                            Notepad (draw and edit)
                          </label>
                        </div>
                        <div className='p-field-radiobutton'>
                          <RadioButton
                            inputId='screen'
                            name='screen'
                            value='screen'
                            onChange={(e) =>
                              this.changePurpose(e.value as WelcomePurpose)
                            }
                            checked={this.state.purpose === 'screen'}
                          />
                          <label htmlFor='screen'>
                            Screen (shows the lecture)
                          </label>
                        </div>
                        <div className='p-field-radiobutton'>
                          <RadioButton
                            inputId='notes'
                            name='notes'
                            value='notes'
                            onChange={(e) =>
                              this.changePurpose(e.value as WelcomePurpose)
                            }
                            checked={this.state.purpose === 'notes'}
                          />
                          <label htmlFor='notes'>Student notes</label>
                        </div>
                      </span>
                    </div>
                    <div className='p-col-6'>
                      <h2> Multi-window </h2>
                      <Button
                        className='p-button-primary  p-button-rounded p-m-2'
                        label='Open additional window'
                        icon='pi pi-plus'
                        onClick={this.openWindow}
                      />
                      <h3>Read the manual</h3>
                      <Button
                        icon='pi pi-question'
                        className='p-button-primary  p-button-rounded p-m-2'
                        label='Open documentation'
                        onClick={() => {
                          window.open(
                            '/static/docs/docs/docents/intro/',
                            '_blank'
                          )
                        }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
            <div className='p-mr-2 p-p-4 p-as-center' style={{ width: '40vw' }}>
              {this.state.logincode && (
                <div className='p-grid'>
                  <div
                    className='p-col-fixed'
                    style={{
                      fontSize: '1.7vw',
                      width: '18vw',
                      color: '#023e8a'
                    }}
                  >
                    <h1>Logincode </h1>
                    <p
                      style={{
                        fontSize: '3.0vw',
                        fontFamily: 'monospace',
                        fontVariantNumeric: 'slashed-zero'
                      }}
                    >
                      <big>{this.state.logincode} </big>
                    </p>
                  </div>
                  <div className='p-col-6 p-p-4'>
                    <QRCode
                      value={this.state.logincode}
                      // QRCodeSVG passes size directly to <svg width={size} height={size}>, which accepts CSS lengths like '16vw'
                      size={'16vw' as unknown as number}
                      renderAs='svg'
                      level={'L'}
                      fgColor={'#023e8a'}
                    ></QRCode>
                  </div>
                </div>
              )}
              {!this.state.logincode && (
                <div className='p-grid p-justify-center'>
                  <div
                    className='p-col-fixed'
                    style={{
                      fontSize: '1.2vw',
                      width: '30vw',
                      color: '#023e8a'
                    }}
                  >
                    <h1> No internet or server disconnected!</h1>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
        <div
          className='p-mb-2 p-as-center'
          style={{ fontSize: '0.8vw', color: '#023e8a', textAlign: 'center' }}
        >
          {this.state.fullscreen && <h1> Exit fullscreen </h1>}
          {!this.state.fullscreen && <h1> Enter fullscreen </h1>}
          {fullscreensbuttons}
        </div>
        {(this.state.dataProcessingAgreementURL || this.state.imprintURL) && (
          <div
            className='p-mb-2 p-as-center'
            style={{ fontSize: '0.8vw', color: '#023e8a', textAlign: 'center' }}
          >
            <br />
            {this.state.dataProcessingAgreementURL && (
              <React.Fragment>
                <a
                  href={this.state.dataProcessingAgreementURL}
                  target='_blank'
                  rel='noopener noreferrer'
                  style={{ color: '#023e8a', textDecoration: 'none' }}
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
                  style={{ color: '#023e8a', textDecoration: 'none' }}
                >
                  {this.state.imprintLabel || 'Imprint'}
                </a>
              </React.Fragment>
            )}
          </div>
        )}
      </div>
    )
  }
}
