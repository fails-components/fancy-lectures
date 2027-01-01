import '@mantine/core/styles.layer.css'
import '@mantine/notifications/styles.layer.css'
import '@fails-components/uicommon/fails-theme.css'
import './index.css'

import React from 'react'
// eslint-disable-next-line import/extensions
import { createRoot } from 'react-dom/client'
import { MantineProvider } from '@mantine/core'
import { ModalsProvider } from '@mantine/modals'
import { Notifications } from '@mantine/notifications'
import {
  failsCssVariablesResolver,
  failsTheme
} from '@fails-components/uicommon'
import App from './app.tsx'

const rootEl = document.getElementById('root')

if (rootEl) {
  createRoot(rootEl).render(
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
        <App />
      </ModalsProvider>
    </MantineProvider>
  )
}
