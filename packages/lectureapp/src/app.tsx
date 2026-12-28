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
import React, { useState } from 'react'
// import 'primereact/resources/themes/nova/theme.css'
import './theme/theme.scss' // fails theme based on saga blue
import 'primereact/resources/primereact.min.css'

import { FailsBoard, FailsScreen, FailsNotes } from './ui/index.ts'
import './index.css'

import { FailsConfig } from '@fails-components/config'
import type { SocketTokenPayload } from '@fails-components/data/socket-api-types'
import { Welcome, type WelcomePurpose } from './ui/welcome.tsx'
import { SocketInterface } from './socket/interface.ts'
import jwtDecode from 'jwt-decode'

interface IncomingTokenMessage {
  token: string
  purpose: WelcomePurpose
}

function isAppPurpose(value: unknown): value is WelcomePurpose {
  return value === 'lecture' || value === 'screen' || value === 'notes'
}

function isIncomingTokenMessage(data: unknown): data is IncomingTokenMessage {
  return (
    typeof data === 'object' &&
    data !== null &&
    'token' in data &&
    typeof data.token === 'string' &&
    data.token.length > 0 &&
    'purpose' in data &&
    isAppPurpose(data.purpose)
  )
}

function isWindowSource(source: MessageEventSource | null): source is Window {
  return (
    source !== null &&
    !(source instanceof MessagePort) &&
    (typeof ServiceWorker === 'undefined' || !(source instanceof ServiceWorker))
  )
}

const cfg = new FailsConfig({ react: true })

let purposesetter: (purpose: WelcomePurpose) => void = (_purpose) => {
  console.log('old setter')
}

let gotmessage = false

// start the network stuff
SocketInterface.createSocketInterface()

window.addEventListener(
  'message',
  (event: MessageEvent<unknown>): void => {
    const iframemessage = Array.from(window.frames).some(
      (frame) => frame === event.source
    )
    if (iframemessage) return
    console.log('message from', event.origin /* , 'data:', event.data */)
    if (
      event.origin !== cfg.getURL('appweb') &&
      event.origin !== cfg.getURL('web') &&
      event.origin !== window.location.origin
    ) {
      console.log(
        'origin check',
        event.origin,
        cfg.getURL('appweb'),
        cfg.getURL('web')
      )
      return
    }

    if (isIncomingTokenMessage(event.data) && !gotmessage) {
      gotmessage = true
      sessionStorage.setItem('failspurpose', event.data.purpose)
      sessionStorage.setItem('failstoken', event.data.token)
      console.log('purpose', event.data.purpose)
      purposesetter(event.data.purpose)
      if (isWindowSource(event.source)) {
        event.source.postMessage({ failsTokenOk: true }, window.location.origin)
      } else if (event.source) {
        event.source.postMessage({ failsTokenOk: true })
      }
    }
  },
  false
)

const App = (): React.ReactElement => {
  const [purpose, setPurpose] = useState<WelcomePurpose | null>(() => {
    const stored = sessionStorage.getItem('failspurpose')
    return isAppPurpose(stored) ? stored : null
  })

  if (purpose) {
    const token = sessionStorage.getItem('failstoken')
    if (token) {
      try {
        SocketInterface.getInterface().setInitialDecodedToken(
          jwtDecode<SocketTokenPayload>(token)
        )
      } catch (error) {
        console.error('Problem decoding jwt token', error)
      }
    }
  }

  purposesetter = setPurpose

  console.log('app purpose', purpose)

  if (purpose === 'lecture') {
    return <FailsBoard width='100vw' height='100vh'></FailsBoard>
  } else if (purpose === 'screen') {
    return <FailsScreen width='100vw' height='100vh'></FailsScreen>
  } else if (purpose === 'notes') {
    return <FailsNotes width='100vw' height='100vh'></FailsNotes>
  } else {
    return <Welcome purposesetter={purposesetter}></Welcome>
  }
}

export default App
