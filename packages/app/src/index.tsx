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

/* eslint-disable import/extensions */
import '@mantine/core/styles.layer.css'
import '@mantine/dates/styles.layer.css'
import '@mantine/notifications/styles.layer.css'
import '@fails-components/uicommon/fails-theme.css'
import 'dayjs/locale/de'
import './index.css'
import React from 'react'
import { createRoot } from 'react-dom/client'
import { MantineProvider } from '@mantine/core'
import { DatesProvider } from '@mantine/dates'
import { ModalsProvider } from '@mantine/modals'
import { Notifications } from '@mantine/notifications'
import {
  failsCssVariablesResolver,
  failsTheme
} from '@fails-components/uicommon'
/* eslint-enable import/extensions */
import App from './app.tsx'

function renderApp(): void {
  const container = document.getElementById('root')
  if (!container) return
  createRoot(container).render(
    <React.StrictMode>
      <MantineProvider
        theme={failsTheme}
        cssVariablesResolver={failsCssVariablesResolver}
        forceColorScheme='light'
      >
        <Notifications
          position='top-left'
          zIndex={1250}
          limit={50}
          notificationMaxHeight={1000}
        />
        <ModalsProvider modalProps={{ zIndex: 1100 }}>
          <DatesProvider
            settings={{ locale: 'de', firstDayOfWeek: 1, weekendDays: [0, 6] }}
          >
            <App />
          </DatesProvider>
        </ModalsProvider>
      </MantineProvider>
    </React.StrictMode>
  )
}

if (
  import.meta.env.DEV &&
  new URLSearchParams(window.location.search).has('mock')
) {
  import('./dev/mockapp.ts')
    .then(({ installAppMocks }) => {
      installAppMocks()
      renderApp()
    })
    .catch((err) => {
      console.error('Failed to load dev mocks:', err)
      renderApp()
    })
} else {
  renderApp()
}
