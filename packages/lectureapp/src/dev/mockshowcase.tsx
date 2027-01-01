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

import 'katex/dist/katex.min.css'

import React, { useEffect, useMemo, useRef, useState } from 'react'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faDesktop, faUser } from '@fortawesome/free-solid-svg-icons'
import {
  IconAlertTriangle,
  IconArrowLeft,
  IconChartBar,
  IconId,
  IconInfoCircle,
  IconLoader2,
  IconRefresh,
  IconX
} from '@tabler/icons-react'
import {
  Button,
  Checkbox,
  Drawer,
  Modal,
  Progress,
  Stepper,
  Switch,
  Textarea,
  TextInput,
  Tooltip
} from '@mantine/core'
import { notifications } from '@mantine/notifications'
import {
  FailsTree,
  getFailsToastStyle,
  openFailsConfirmModal,
  showFailsToast,
  type FailsTreeNode
} from '@fails-components/uicommon'
import { BarChart } from '../ui/widgets/barchart.tsx'
import { SelectableListBox } from '../ui/widgets/selectablelistbox.tsx'

import { VideoControl } from '@fails-components/avreactwidgets'
import type {
  ChannelInfoEntry,
  NoteScreenInfo
} from '@fails-components/data/socket-api-types'

import { Welcome } from '../ui/welcome.tsx'
import {
  ToolBox,
  type ToolBoxBlackboard,
  type ToolBoxMainState
} from '../ui/toolbox/toolbox.tsx'
import { NoteTools } from '../ui/toolbox/notetools.tsx'
import { UtilBox, type UtilBoxBlackboard } from '../ui/toolbox/utilbox.tsx'
import {
  CopyDeleteBox,
  type CopyDeleteBoxBlackboard
} from '../ui/toolbox/copydeletebox.tsx'
import { ChannelEdit, type ChannelEditApp } from '../ui/widgets/channeledit.tsx'
import { ChatMessage } from '../ui/widgets/chatmessage.tsx'
import { VideoChat } from '../ui/widgets/videochat.tsx'
import {
  ShortcutsMessage,
  type ShortcutsMessageParent
} from '../ui/widgets/shortcutsmessage.tsx'
// eslint-disable-next-line import/extensions
import { maybeUseLatex } from '@fails-components/uicommon/latex'
import type { InformIdentitiesPayload } from '../socket/interface.ts'
import failsLogo from '../ui/logo/logo2.svg'
import failsLogoLong from '../ui/logo/logo1.svg'

type ShowcaseView = 'welcome' | 'toolbox' | 'widgets' | 'dialogs'

const VIEWS: { id: ShowcaseView; label: string }[] = [
  { id: 'welcome', label: 'Welcome' },
  { id: 'toolbox', label: 'Toolbox & AV' },
  { id: 'widgets', label: 'Widgets & Toast' },
  { id: 'dialogs', label: 'Dialogs & Primitives' }
]

function getInitialView(): ShowcaseView {
  const param = new URLSearchParams(window.location.search).get('view')
  if (
    param === 'welcome' ||
    param === 'toolbox' ||
    param === 'widgets' ||
    param === 'dialogs'
  ) {
    return param
  }
  return 'welcome'
}

interface WelcomeInternals {
  socket?: {
    removeAllListeners: () => void
    disconnect: () => void
  } | null
  requestTimer?: number
}

const WelcomeShowcase: React.FC = () => {
  const welcomeRef = useRef<Welcome | null>(null)

  useEffect(() => {
    const inst = welcomeRef.current
    if (!inst) return
    const internals = inst as unknown as WelcomeInternals
    if (internals.socket) {
      internals.socket.removeAllListeners()
      internals.socket.disconnect()
      internals.socket = null
    }
    if (internals.requestTimer) {
      window.clearTimeout(internals.requestTimer)
      delete internals.requestTimer
    }
    inst.setState({
      logincode: 'A7B-9C2',
      imprintURL: '#',
      imprintLabel: 'Imprint',
      dataProcessingAgreementURL: '#',
      dataProcessingAgreementLabel: 'Data Processing Agreement'
    })
  }, [])

  return (
    <Welcome
      ref={welcomeRef}
      purposesetter={(purpose) => {
        console.log('[MockShowcase] Welcome purposesetter:', purpose)
      }}
    />
  )
}

function makeMockDevice(
  deviceId: string,
  kind: MediaDeviceInfo['kind'],
  label: string
): MediaDeviceInfo {
  return {
    deviceId,
    groupId: 'mock-group-' + kind,
    kind,
    label,
    toJSON: () => ({ deviceId, groupId: 'mock-group-' + kind, kind, label })
  }
}

const MOCK_AV_DEVICES: MediaDeviceInfo[] = [
  makeMockDevice('cam-1', 'videoinput', 'HD Pro Webcam C920'),
  makeMockDevice('cam-2', 'videoinput', 'Document Camera USB'),
  makeMockDevice('mic-1', 'audioinput', 'Studio USB Microphone'),
  makeMockDevice('mic-2', 'audioinput', 'Built-in Array Mic'),
  makeMockDevice('spk-1', 'audiooutput', 'Lecture Hall Speakers'),
  makeMockDevice('spk-2', 'audiooutput', 'USB Headset Output')
]

const MOCK_IDENTS: InformIdentitiesPayload = {
  masterdigest: 'A3F9-82C1-4E0B-7D6A-91F2-0C44-5B8E-1A3D',
  idents: [
    {
      displayname: 'Prof. Ada Lovelace',
      userhash: 'docent-001',
      purpose: 'notepad',
      lastaccess: Date.now()
    },
    {
      displayname: 'Grace Hopper',
      userhash: 'student-001',
      purpose: 'notes',
      lastaccess: Date.now()
    },
    {
      displayname: 'Alan Turing',
      userhash: 'student-002',
      purpose: 'notes',
      lastaccess: Date.now()
    },
    {
      displayname: 'Emmy Noether',
      userhash: 'student-003',
      purpose: 'notes',
      lastaccess: Date.now()
    }
  ]
}

const ToolboxShowcase: React.FC = () => {
  const toolBoxRef = useRef<ToolBox | null>(null)
  const utilBoxRef = useRef<UtilBox | null>(null)
  const copyDeleteBoxRef = useRef<CopyDeleteBox | null>(null)
  const videoControlRef = useRef<VideoControl | null>(null)
  const [lastAction, setLastAction] = useState<string>(
    'Ready — click any tool, color wheel, or VideoControl button'
  )
  const [mainstate, setMainstate] = useState<ToolBoxMainState>({
    blackbackground: false,
    casttoscreens: true,
    bgpdf: false,
    showscreennumber: true
  })

  const mockBlackboardRef = useRef<
    (ToolBoxBlackboard & UtilBoxBlackboard & CopyDeleteBoxBlackboard) | null
  >({
    saveConfig: (prop, val) =>
      setLastAction(`saveConfig(${String(prop)}, ${String(val)})`),
    pushTouchConfigToToolbox: () => {},
    deactivateLaserPointer: () => {},
    activateLaserPointer: () => setLastAction('Laser pointer activated'),
    setEraserTool: (size) => setLastAction(`Eraser tool (size ${size})`),
    setMarkerTool: (color, size) =>
      setLastAction(`Marker tool (${color}, size ${size})`),
    setPenTool: (color, size) =>
      setLastAction(`Pen tool (${color}, size ${size})`),
    setMenuMode: () => setLastAction('Options menu opened'),
    setMagicTool: () => setLastAction('Magic selection tool active'),
    setFormTool: (opts) => setLastAction(`Form tool (type ${opts.type})`),
    updateToolProps: (opts) =>
      setLastAction(`Tool props updated: ${JSON.stringify(opts)}`),
    undo: () => setLastAction('Undo triggered'),
    getStartScrollboardTB: () => 0,
    scrollboardTB: (_x, y) =>
      setLastAction(`Scrollboard delta y=${y.toFixed(2)}`),
    arrangeButtonPressed: () => setLastAction('Arrange screens pressed'),
    pictButtonPressed: () => setLastAction('Add picture pressed'),
    ipynbButtonPressed: () => setLastAction('Jupyter notebook pressed'),
    okButtonPressed: () => setLastAction('UtilBox OK pressed'),
    cancelButtonPressed: () => setLastAction('UtilBox Cancel pressed'),
    addFormPictureMovePos: ({ pos, corner }) =>
      setLastAction(`Move ${corner} (${pos.x}, ${pos.y})`),
    deleteMagicButtonPressed: () =>
      setLastAction('CopyDeleteBox Delete pressed'),
    copyMagicButtonPressed: () => setLastAction('CopyDeleteBox Copy pressed')
  })

  const notepadStub = useMemo(
    () => ({
      blackboard: mockBlackboardRef,
      blackboardnotes: mockBlackboardRef,
      getEditBlackboard: () => mockBlackboardRef.current
    }),
    []
  )

  useEffect(() => {
    const tb = toolBoxRef.current
    if (tb) {
      tb.reactivate()
      tb.setState({ canundo: true, cantooltip: true })
    }
    utilBoxRef.current?.reactivate({ x: 0.06, y: 0.14 })
    copyDeleteBoxRef.current?.reactivate({ x: 0.28, y: 0.14 })
    videoControlRef.current?.setState({
      supportedMedia: {
        videoin: true,
        videoout: true,
        audioin: true,
        audioout: true,
        screencastin: true,
        screencastout: true
      },
      avdevices: MOCK_AV_DEVICES,
      videoid: 'cam-1',
      audioid: 'mic-1',
      audiooutid: 'spk-1',
      transportstate: {
        status: 'connected',
        type: 'supports-unreliable'
      }
    })
  }, [])

  return (
    <div style={{ padding: '16px', display: 'flex', justifyContent: 'center' }}>
      <div
        style={{
          position: 'relative',
          width: '1280px',
          height: '720px',
          backgroundColor: mainstate.blackbackground ? '#505050' : '#f8f9fa',
          color: mainstate.blackbackground ? '#ffffff' : '#212529',
          border: '1px solid #dee2e6',
          borderRadius: '6px',
          boxShadow: '0 4px 16px rgba(0,0,0,0.08)',
          overflow: 'hidden'
        }}
      >
        {/* Subtle grid lines for whiteboard stage */}
        <div
          style={{
            position: 'absolute',
            inset: 0,
            backgroundImage: mainstate.blackbackground
              ? 'radial-gradient(rgba(255,255,255,0.12) 1px, transparent 1px)'
              : 'radial-gradient(rgba(0,119,182,0.12) 1px, transparent 1px)',
            backgroundSize: '24px 24px',
            pointerEvents: 'none'
          }}
        />

        {/* Stage label & status */}
        <div
          style={{
            position: 'absolute',
            top: '12px',
            left: '16px',
            zIndex: 50,
            fontSize: '0.85rem',
            opacity: 0.85
          }}
        >
          <strong>Mock Whiteboard Stage (1280x720)</strong> — {lastAction}
        </div>

        {/* NoteTools bar */}
        <div
          style={{
            position: 'absolute',
            top: '48px',
            left: '16px',
            zIndex: 150,
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: '6px',
            padding: '8px 12px',
            backgroundColor: 'rgba(255, 255, 255, 0.9)',
            borderRadius: '8px',
            boxShadow: '0 2px 8px rgba(0,0,0,0.1)'
          }}
        >
          <span
            style={{
              fontSize: '0.75rem',
              fontWeight: 600,
              color: '#00456a',
              marginRight: '6px'
            }}
          >
            NoteTools:
          </span>
          <NoteTools
            bbwidth={1280}
            bbheight={720}
            devicePixelRatio={window.devicePixelRatio || 1}
            getnotepad={() => notepadStub}
            addclass='p-mr-1'
            updateSizes={() => {}}
          />
        </div>

        {/* UtilBox (with label) */}
        <div
          style={{
            position: 'absolute',
            top: '150px',
            left: '76px',
            fontSize: '0.75rem',
            fontWeight: 600,
            color: '#00456a'
          }}
        >
          UtilBox:
        </div>
        <UtilBox
          ref={utilBoxRef}
          bbwidth={1280}
          bbheight={720}
          notepad={notepadStub}
          utilbox={true}
          corner='rightBottom'
        />

        {/* CopyDeleteBox (with label) */}
        <div
          style={{
            position: 'absolute',
            top: '150px',
            left: '358px',
            fontSize: '0.75rem',
            fontWeight: 600,
            color: '#00456a'
          }}
        >
          CopyDeleteBox:
        </div>
        <CopyDeleteBox
          ref={copyDeleteBoxRef}
          bbwidth={1280}
          bbheight={720}
          notepad={notepadStub}
        />

        {/* VideoControl floating panel */}
        <div
          style={{
            position: 'absolute',
            bottom: '24px',
            left: '24px',
            zIndex: 180,
            padding: '12px 16px',
            backgroundColor: 'rgba(255, 255, 255, 0.95)',
            borderRadius: '8px',
            border: '1px solid #dee2e6',
            boxShadow: '0 4px 12px rgba(0,0,0,0.12)',
            color: '#495057'
          }}
        >
          <div
            style={{
              fontSize: '0.75rem',
              fontWeight: 600,
              color: '#00456a',
              marginBottom: '6px'
            }}
          >
            VideoControl (@fails-components/avreactwidgets) — click camera / mic
            / speaker / screencast for OverlayPanels:
          </div>
          <VideoControl
            ref={videoControlRef}
            id='mock-av-1'
            numUsers={MOCK_IDENTS.idents.length}
          />
        </div>

        {/* Real ToolBox */}
        <ToolBox
          ref={toolBoxRef}
          bbwidth={1280}
          bbheight={720}
          devicePixelRatio={window.devicePixelRatio || 1}
          notepad={notepadStub}
          mainstate={mainstate}
          identobj={MOCK_IDENTS}
          startpoll={() => setLastAction('Start poll clicked')}
          updateSizes={(opts) => {
            setMainstate((prev) => ({ ...prev, ...opts }))
            setLastAction(`updateSizes(${JSON.stringify(opts)})`)
          }}
          toggleFullscreen={() => setLastAction('Toggle fullscreen clicked')}
          startUpAVBroadcast={() => setLastAction('Start AV broadcast clicked')}
          sendChatMessage={({ chattext }) => {
            setLastAction(`Sent chat: "${chattext}"`)
            return Promise.resolve(true)
          }}
          imprintURL='#'
          dataProcessingAgreementURL='#'
        />
      </div>
    </div>
  )
}

const INITIAL_SCREENS: NoteScreenInfo[] = [
  {
    uuid: 'ns-1',
    purpose: 'notepad',
    channel: 'chan-1',
    name: 'Notepad 1',
    active: '1',
    lastaccess: String(Date.now())
  },
  {
    uuid: 'ns-2',
    purpose: 'screen',
    channel: 'chan-1',
    name: 'Screen 1',
    active: '1',
    lastaccess: String(Date.now())
  },
  {
    uuid: 'ns-3',
    purpose: 'notepad',
    channel: 'chan-2',
    name: 'Notepad 2',
    active: '1',
    lastaccess: String(Date.now())
  },
  {
    uuid: 'ns-4',
    purpose: 'screen',
    channel: 'chan-3',
    name: 'Screen 2',
    active: '1',
    lastaccess: String(Date.now())
  }
]

const INITIAL_CHANNELS: ChannelInfoEntry[] = [
  {
    channeluuid: 'chan-1',
    type: 'notebooks',
    notescreens: [
      { ...INITIAL_SCREENS[0], scrollheight: '0.5625' },
      { ...INITIAL_SCREENS[1], scrollheight: '0.5625' }
    ]
  },
  {
    channeluuid: 'chan-2',
    type: 'notebooks',
    notescreens: [{ ...INITIAL_SCREENS[2], scrollheight: '0.5625' }]
  },
  {
    channeluuid: 'chan-3',
    type: 'screenshare',
    notescreens: [{ ...INITIAL_SCREENS[3], scrollheight: '0.5625' }]
  }
]

const WidgetsShowcase: React.FC = () => {
  const [channels, setChannels] = useState<ChannelInfoEntry[]>(INITIAL_CHANNELS)
  const [availscreens, setAvailscreens] =
    useState<NoteScreenInfo[]>(INITIAL_SCREENS)
  const [showscreennumber, setShowscreennumber] = useState<boolean>(true)
  const [widgetLog, setWidgetLog] = useState<string>(
    'Interactive widgets ready — try ChannelEdit menu or Toast Ban / Forensic buttons'
  )

  const channelEditApp: ChannelEditApp = useMemo(
    () => ({
      state: { showscreennumber },
      addNotescreenToChannel: (channeluuid, uuid) => {
        setWidgetLog(`Moved screen ${uuid} to channel ${channeluuid}`)
        setChannels((prev) => {
          const target = availscreens.find((s) => s.uuid === uuid)
          if (!target) return prev
          return prev.map((ch) => {
            const filtered = ch.notescreens.filter((s) => s.uuid !== uuid)
            if (ch.channeluuid === channeluuid) {
              return {
                ...ch,
                notescreens: [
                  ...filtered,
                  { ...target, channel: channeluuid, scrollheight: '0.5625' }
                ]
              }
            }
            return { ...ch, notescreens: filtered }
          })
        })
      },
      onRemoveChannel: (channeluuid) => {
        setWidgetLog(`Removed channel ${channeluuid}`)
        setChannels((prev) => prev.filter((c) => c.channeluuid !== channeluuid))
      },
      onNewWriting: () => {
        const newId = 'chan-' + (channels.length + 1)
        setWidgetLog(`Created new room ${newId}`)
        setChannels((prev) => [
          ...prev,
          { channeluuid: newId, type: 'notebooks', notescreens: [] }
        ])
      },
      onOpenNewNotepad: () => {
        const newId = 'ns-' + (availscreens.length + 1)
        setWidgetLog(`Added notepad ${newId}`)
        setAvailscreens((prev) => [
          ...prev,
          {
            uuid: newId,
            purpose: 'notepad',
            channel: 'chan-1',
            name: 'Notepad ' + (prev.length + 1),
            active: '1',
            lastaccess: String(Date.now())
          }
        ])
      },
      onOpenNewScreen: () => {
        const newId = 'ns-' + (availscreens.length + 1)
        setWidgetLog(`Added screen ${newId}`)
        setAvailscreens((prev) => [
          ...prev,
          {
            uuid: newId,
            purpose: 'screen',
            channel: 'chan-1',
            name: 'Screen ' + (prev.length + 1),
            active: '1',
            lastaccess: String(Date.now())
          }
        ])
      },
      updateSizes: (args) => {
        if (typeof args.showscreennumber === 'boolean') {
          setShowscreennumber(args.showscreennumber)
          setWidgetLog(`Screen numbers: ${args.showscreennumber}`)
        }
      }
    }),
    [availscreens, channels.length, showscreennumber]
  )

  const shortcutsParent: ShortcutsMessageParent = useMemo(
    () => ({
      state: { avinterfaceStarted: false, avinterfaceHidden: false },
      toggleFullscreen: () => setWidgetLog('Shortcuts: Toggle fullscreen'),
      onOpenNewScreen: () => setWidgetLog('Shortcuts: Open screen'),
      onOpenNewNotepad: () => setWidgetLog('Shortcuts: Open notepad'),
      startUpAVinterface: () => setWidgetLog('Shortcuts: Start AV broadcast'),
      selectWrist: (pos) => setWidgetLog(`Shortcuts: Wrist position ${pos}`)
    }),
    []
  )

  const showMockToasts = (): void => {
    notifications.clean()
    const latexText =
      'Could you re-explain why $\\int_0^\\infty e^{-x^2}\\,dx = \\frac{\\sqrt{\\pi}}{2}$ holds?'
    showFailsToast({
      id: 'mock-chat-toast',
      severity: 'info',
      sticky: true,
      translucent: true,
      className: 'fails-toast-lecture',
      detail: (
        <ChatMessage
          data={{
            displayname: 'Grace Hopper',
            userhash: 'hash-grace-98a1',
            text: latexText,
            videoquestion: { id: 'vq-1' }
          }}
          latex={maybeUseLatex(latexText)}
          text={latexText}
          isEncrypted={true}
          videoQuestion={true}
          allowVideoquestion={(payload) =>
            setWidgetLog(`Allowed video question: ${payload.displayname}`)
          }
          blockChat={() => setWidgetLog('Blocked Grace Hopper')}
          sendMessageHandler={(opts) =>
            setWidgetLog(`Resent message: ${opts.text}`)
          }
        />
      )
    })
    showFailsToast({
      id: 'mock-videochat-toast',
      severity: 'info',
      sticky: true,
      translucent: true,
      className: 'fails-toast-lecture',
      detail: (
        <VideoChat
          id='mock-videochat-1'
          displayName='Alan Turing'
          userhash='hash-alan-42f7'
          initialAvstate={{
            playback: { video: false, audio: false }
          }}
          onClose={() => setWidgetLog('VideoChat closed')}
          closeHook={() => setWidgetLog('VideoChat closed for all users')}
          blockChat={() => setWidgetLog('Blocked Alan Turing')}
        />
      )
    })
  }

  useEffect(() => {
    showMockToasts()
    return () => {
      notifications.clean()
    }
  }, [])

  const toastCardStyle = getFailsToastStyle('info', true).root

  return (
    <div style={{ padding: '20px' }}>
      <div style={{ marginLeft: '28rem' }}>
        <div className='p-mb-3 p-d-flex p-ai-center p-jc-between'>
          <span style={{ color: '#495057', fontSize: '0.9rem' }}>
            <strong>Status:</strong> {widgetLog}
          </span>
          <Button
            size='xs'
            variant='outline'
            leftSection={
              <IconRefresh size={18} stroke={1.5} aria-hidden='true' />
            }
            onClick={showMockToasts}
          >
            Re-show sticky Toasts
          </Button>
        </div>

        <div className='p-grid'>
          <div className='p-col-12 p-xl-7'>
            <div
              className='p-p-3 p-shadow-2'
              style={{
                backgroundColor: '#ffffff',
                borderRadius: '6px',
                overflowX: 'auto'
              }}
            >
              <h3 style={{ marginTop: 0, color: '#00456a' }}>
                ChannelEdit (Arrange elements)
              </h3>
              <ChannelEdit
                channelinfo={channels}
                availscreens={availscreens}
                availscreenchannels={{ 'chan-3': { id: 'chan-3' } }}
                app={channelEditApp}
              />
            </div>
          </div>

          <div className='p-col-12 p-xl-5'>
            <div
              className='p-p-3 p-shadow-2'
              style={{ backgroundColor: '#ffffff', borderRadius: '6px' }}
            >
              <h3 style={{ marginTop: 0, color: '#00456a' }}>
                ShortcutsMessage (Toast content preview)
              </h3>
              <div style={{ ...toastCardStyle, padding: '12px' }}>
                <ShortcutsMessage parent={shortcutsParent} hasMedia={true} />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

interface MockPollItem {
  id: string
  name: string
  note?: string
  multi: boolean
  children: { id: string; name: string }[]
}

const MOCK_POLLS: MockPollItem[] = [
  {
    id: 'poll-1',
    name: 'Which eigenstate maximizes $\\langle \\hat{H} \\rangle$?',
    note: 'Lecture 07 — Quantum Harmonic Oscillator',
    multi: false,
    children: [
      { id: 'ans-1', name: 'Ground state $|0\\rangle$' },
      { id: 'ans-2', name: 'First excited state $|1\\rangle$' },
      {
        id: 'ans-3',
        name: 'Superposition $\\frac{1}{\\sqrt{2}}(|0\\rangle + |1\\rangle)$'
      }
    ]
  },
  {
    id: 'poll-2',
    name: 'Select all Hermitian operators',
    note: 'Operator algebra review',
    multi: true,
    children: [
      { id: 'ans-a', name: 'Momentum $\\hat{p} = -i\\hbar\\partial_x$' },
      { id: 'ans-b', name: 'Position $\\hat{x}$' },
      { id: 'ans-c', name: 'Ladder operator $\\hat{a}$' }
    ]
  }
]

const MOCK_VOTERS = [
  { displayname: 'Grace Hopper', userhash: 'u-1' },
  { displayname: 'Alan Turing', userhash: 'u-2' },
  { displayname: 'Emmy Noether', userhash: 'u-3' },
  { displayname: 'Richard Feynman', userhash: 'u-4' }
]

const MOCK_IPYNB_TREE: FailsTreeNode[] = [
  {
    key: 'dir-1',
    label: 'Week 03 — Quantum Harmonic Oscillator',
    children: [
      { key: 'nb-1', label: '01_hermite_polynomials.ipynb' },
      { key: 'nb-2', label: '02_coherent_states.ipynb' }
    ]
  },
  {
    key: 'dir-2',
    label: 'Week 04 — Fourier Analysis',
    children: [{ key: 'nb-3', label: '01_fft_benchmark.ipynb' }]
  }
]

const MOCK_POLL_CHART_DATA = {
  labels: ['A 1', 'A 2', 'A 3'],
  datasets: [
    {
      data: [12, 27, 9],
      label: 'number of votes',
      type: 'bar' as const,
      backgroundColor: '#CAFEB8',
      borderColor: '#D3D3D3',
      borderDash: [5, 5],
      fill: true
    }
  ]
}

const DialogsShowcase: React.FC = () => {
  const [pollOpen, setPollOpen] = useState<boolean>(false)
  const [pollStep, setPollStep] = useState<number>(0)
  const [selectedPoll, setSelectedPoll] = useState<string>('poll-1')
  const [limitedGroup, setLimitedGroup] = useState<boolean>(true)
  const [selectedVoters, setSelectedVoters] = useState<string[]>(['u-1', 'u-3'])

  const [sidebarOpen, setSidebarOpen] = useState<boolean>(false)
  const [loadingDialogOpen, setLoadingDialogOpen] = useState<boolean>(false)

  const [voteChecks, setVoteChecks] = useState<string[]>(['ans-1'])
  const [noteTitle, setNoteTitle] = useState<string>(
    'Lecture 07 — Operator Algebra'
  )
  const [chatDraft, setChatDraft] = useState<string>(
    'Does $[\\hat{x}, \\hat{p}] = i\\hbar$ apply in 3D?'
  )
  const [selectedTreeKey, setSelectedTreeKey] = useState<string | null>('nb-1')

  const pollSteps: { label: string }[] = useMemo(
    () =>
      limitedGroup
        ? [
            { label: 'Choose' },
            { label: 'Select' },
            { label: 'Poll' },
            { label: 'Results' }
          ]
        : [{ label: 'Choose' }, { label: 'Poll' }, { label: 'Results' }],
    [limitedGroup]
  )

  const resultsStepIndex = limitedGroup ? 3 : 2
  const selectVotersStepIndex = limitedGroup ? 1 : -1

  return (
    <div style={{ padding: '20px', maxWidth: '1280px', margin: '0 auto' }}>
      {/* Action buttons for modal / overlay showcases */}
      <div
        className='p-p-3 p-mb-4 p-shadow-2'
        style={{ backgroundColor: '#ffffff', borderRadius: '6px' }}
      >
        <h3 style={{ marginTop: 0, color: '#00456a' }}>
          Interactive Dialogs & Overlays (FailsBoard / FailsScreen / FailsBasis)
        </h3>
        <div className='p-d-flex p-flex-wrap' style={{ gap: '8px' }}>
          <Button
            color='failsPrimary'
            leftSection={
              <IconChartBar size={18} stroke={1.5} aria-hidden='true' />
            }
            onClick={() => setPollOpen(true)}
          >
            Open Poll Dialog (Steps + ListBox + Switch + Chart)
          </Button>
          <Button
            color='failsSecondary'
            leftSection={
              <FontAwesomeIcon icon={faDesktop} aria-hidden='true' />
            }
            onClick={() => setSidebarOpen(true)}
          >
            Open FailsScreen Top Curtain (Sidebar)
          </Button>
          <Button
            color='failsInfo'
            leftSection={
              <IconLoader2
                size={18}
                stroke={1.5}
                className='fails-icon-spin'
                aria-hidden='true'
              />
            }
            onClick={() => setLoadingDialogOpen(true)}
          >
            Open Loading Dialog (Indeterminate ProgressBar)
          </Button>
          <Button
            color='failsWarning'
            c='#212529'
            leftSection={
              <IconAlertTriangle size={18} stroke={1.5} aria-hidden='true' />
            }
            onClick={() =>
              openFailsConfirmModal({
                message:
                  'Please use a Blink based browser such as Chrome, Chromium, Edge, etc..!',
                title: 'Unsupported browser warning',
                icon: (
                  <IconAlertTriangle
                    size={24}
                    stroke={1.5}
                    style={{
                      marginTop: '2px',
                      color: '#495057',
                      flexShrink: 0
                    }}
                    aria-hidden='true'
                  />
                ),
                confirmLabel: 'Ok',
                cancelProps: { style: { display: 'none' } }
              })
            }
          >
            Trigger Browser Warning (confirmDialog)
          </Button>
        </div>
      </div>

      {/* Inline FailsNotes / JupyterHublet / FailsBasis primitives */}
      <div className='p-grid'>
        <div className='p-col-12 p-md-6'>
          <div
            className='p-p-3 p-shadow-2'
            style={{ backgroundColor: '#ffffff', borderRadius: '6px' }}
          >
            <h3 style={{ marginTop: 0, color: '#00456a' }}>
              FailsNotes Inputs (Checkbox, InputText, InputTextarea)
            </h3>

            <div className='p-mb-3'>
              <TextInput
                id='mock-note-title'
                label='Note title (InputText)'
                styles={{ label: { fontWeight: 700 } }}
                value={noteTitle}
                onChange={(e) => setNoteTitle(e.target.value)}
              />
            </div>

            <div className='p-mb-3'>
              <Textarea
                id='mock-chat-draft'
                label='Question draft with LaTeX (InputTextarea)'
                minRows={3}
                autosize
                styles={{
                  label: { fontWeight: 700 },
                  input: { fontFamily: 'monospace' }
                }}
                value={chatDraft}
                onChange={(e) => setChatDraft(e.target.value)}
              />
              <div className='p-mt-1' style={{ fontSize: '0.9rem' }}>
                <strong>Preview:</strong> {maybeUseLatex(chatDraft)}
              </div>
            </div>

            <div className='p-mb-2 p-text-bold'>Poll Vote Checkboxes</div>
            {MOCK_POLLS[0].children.map((choice) => (
              <div className='p-mb-2' key={choice.id}>
                <Checkbox
                  id={'mock-cb-' + choice.id}
                  label={maybeUseLatex(choice.name)}
                  checked={voteChecks.includes(choice.id)}
                  onChange={() => {
                    const val = choice.id
                    setVoteChecks((prev) =>
                      prev.includes(val)
                        ? prev.filter((x) => x !== val)
                        : [...prev, val]
                    )
                  }}
                />
              </div>
            ))}
          </div>
        </div>

        <div className='p-col-12 p-md-6'>
          <div
            className='p-p-3 p-shadow-2 p-mb-3'
            style={{ backgroundColor: '#ffffff', borderRadius: '6px' }}
          >
            <h3 style={{ marginTop: 0, color: '#00456a' }}>
              Jupyter Notebook Tree & Tooltip (FailsBoard / JupyterHublet)
            </h3>
            <FailsTree
              value={MOCK_IPYNB_TREE}
              defaultExpanded='top'
              selectionMode='single'
              selectionKey={selectedTreeKey}
              onSelectionChange={(key) => setSelectedTreeKey(key)}
            />
            <div className='p-mt-3 p-d-flex p-ai-center' style={{ gap: '8px' }}>
              <Tooltip
                label='Launches an interactive JupyterLite notebook cell on the blackboard'
                color='#009688'
                position='top'
                zIndex={1400}
                withArrow
              >
                <Button
                  size='xs'
                  variant='outline'
                  leftSection={
                    <IconInfoCircle size={18} stroke={1.5} aria-hidden='true' />
                  }
                >
                  Hover for JupyterHublet Tooltip
                </Button>
              </Tooltip>
            </div>
          </div>

          <div
            className='p-p-3 p-shadow-2'
            style={{ backgroundColor: '#ffffff', borderRadius: '6px' }}
          >
            <h3 style={{ marginTop: 0, color: '#00456a' }}>
              Indeterminate ProgressBar (FailsBasis)
            </h3>
            <Progress value={100} animated striped size='sm' />
          </div>
        </div>
      </div>

      {/* Poll Dialog */}
      <Modal
        title='Poll'
        opened={pollOpen}
        size='560px'
        centered
        zIndex={1100}
        overlayProps={{ backgroundOpacity: 0.4 }}
        shadow='xl'
        onClose={() => setPollOpen(false)}
      >
        <Stepper
          active={Math.min(pollStep, pollSteps.length - 1)}
          onStepClick={(idx) => setPollStep(idx)}
          size='sm'
          mb='md'
        >
          {pollSteps.map((step) => (
            <Stepper.Step key={step.label} label={step.label} />
          ))}
        </Stepper>

        <div className='p-mt-3'>
          {pollStep === 0 && (
            <React.Fragment>
              <SelectableListBox
                value={selectedPoll}
                className='p-mb-3'
                options={MOCK_POLLS}
                optionLabel='name'
                optionValue='id'
                itemTemplate={(item: MockPollItem) => (
                  <div key={item.id}>
                    <h3>
                      {' '}
                      {maybeUseLatex(
                        item.name + (item.multi ? ' (multi)' : ' (single)')
                      )}
                      {item.note ? <small> {' ' + item.note} </small> : ''}
                    </h3>
                    <ol>
                      {item.children.map((el, ind) => (
                        <li key={item.id + ind}>{maybeUseLatex(el.name)}</li>
                      ))}
                    </ol>
                  </div>
                )}
                onChange={(val) => {
                  if (typeof val === 'string') setSelectedPoll(val)
                }}
              />
              <div className='p-d-flex p-ai-center p-mb-3'>
                <Switch
                  id='mock-switchPollLG'
                  size='md'
                  checked={limitedGroup}
                  onChange={(e) => setLimitedGroup(e.currentTarget.checked)}
                />
                <div className='p-ml-2'>
                  <label
                    htmlFor='mock-switchPollLG'
                    className='p-d-block p-text-bold'
                  >
                    Limited Group Voting
                  </label>
                  <small className='p-text-secondary'>
                    {limitedGroup
                      ? 'Only selected participants.'
                      : 'All participants.'}
                  </small>
                </div>
              </div>
              <Button
                color='failsPrimary'
                leftSection={
                  limitedGroup ? (
                    <IconId size={18} stroke={1.5} aria-hidden='true' />
                  ) : (
                    <IconChartBar size={18} stroke={1.5} aria-hidden='true' />
                  )
                }
                onClick={() => setPollStep(1)}
              >
                {limitedGroup ? 'Select participants' : 'Start poll'}
              </Button>
            </React.Fragment>
          )}

          {pollStep === selectVotersStepIndex && (
            <React.Fragment>
              <h4>Select voters (multiple ListBox)</h4>
              <SelectableListBox
                optionLabel='displayname'
                optionValue='userhash'
                options={MOCK_VOTERS}
                multiple
                value={selectedVoters}
                onChange={(val) =>
                  setSelectedVoters(Array.isArray(val) ? val : [])
                }
                itemTemplate={(el: { displayname: string }) => (
                  <span>
                    <FontAwesomeIcon icon={faUser} /> {el.displayname}
                  </span>
                )}
                className='p-mb-3'
              />
              <Button
                color='failsPrimary'
                leftSection={
                  <IconChartBar size={18} stroke={1.5} aria-hidden='true' />
                }
                onClick={() => setPollStep(resultsStepIndex)}
              >
                Start poll
              </Button>
            </React.Fragment>
          )}

          {pollStep !== 0 && pollStep !== selectVotersStepIndex && (
            <React.Fragment>
              <h4>{maybeUseLatex(MOCK_POLLS[0].name)}</h4>
              <BarChart
                data={MOCK_POLL_CHART_DATA}
                options={{
                  indexAxis: 'x',
                  responsive: true,
                  maintainAspectRatio: true
                }}
              />
              <div className='p-mt-2'>
                {MOCK_POLLS[0].children.map((c, idx) => (
                  <div key={c.id}>
                    <b>{'A ' + (idx + 1) + ': '}</b>
                    {maybeUseLatex(c.name)}
                  </div>
                ))}
                <div className='p-mt-2'>Number of ballots: 48</div>
              </div>
              <Button
                color='failsSecondary'
                leftSection={
                  <IconArrowLeft size={18} stroke={1.5} aria-hidden='true' />
                }
                className='p-mt-3'
                onClick={() => setPollStep(0)}
              >
                Back to Choose
              </Button>
            </React.Fragment>
          )}
        </div>
      </Modal>

      {/* FailsScreen Top Curtain Sidebar */}
      <Drawer
        opened={sidebarOpen}
        position='top'
        size='100%'
        withCloseButton={false}
        padding={0}
        zIndex={1200}
        onClose={() => setSidebarOpen(false)}
      >
        <div
          style={{ textAlign: 'center', fontSize: '3vh', paddingTop: '6vh' }}
        >
          <h1>Quantum Mechanics I</h1>
          <h4>Prof. Ada Lovelace</h4>
          <h2>Lecture 07 — Operator Algebra</h2>
          <h4>is coming up</h4>
          <h2>Screen connected</h2>
          <div>Start casting lecture!</div>
          <div className='p-p-6'>
            <img
              src={failsLogoLong}
              style={{ width: '20vw' }}
              alt='FAILS logo long'
            />
          </div>
          <Button
            color='failsPrimary'
            radius='xl'
            leftSection={<IconX size={18} stroke={1.5} aria-hidden='true' />}
            onClick={() => setSidebarOpen(false)}
          >
            Dismiss Curtain
          </Button>
        </div>
      </Drawer>

      {/* FailsBasis Loading Dialog */}
      <Modal
        title='Loading data'
        opened={loadingDialogOpen}
        size='480px'
        centered
        zIndex={1100}
        overlayProps={{ backgroundOpacity: 0.4 }}
        shadow='xl'
        onClose={() => setLoadingDialogOpen(false)}
      >
        <div className='p-grid p-align-center'>
          <div className='p-col-3'>
            <img src={failsLogo} alt='FAILS logo' style={{ width: '100%' }} />
          </div>
          <div className='p-col-9'>
            <div className='p-d-flex p-flex-column'>
              <div className='p-mb-2 p-p-2'>
                Board data is currently loaded or server is disconnected.
                <br />
                Please be patient.
              </div>
              <div className='p-mb-2 p-p-2'>
                <Progress value={100} animated striped size='sm' />
              </div>
            </div>
          </div>
        </div>
      </Modal>
    </div>
  )
}

const MockShowcase: React.FC = () => {
  const [view, setView] = useState<ShowcaseView>(getInitialView)

  const switchView = (next: ShowcaseView): void => {
    setView(next)
    const url = new URL(window.location.href)
    url.searchParams.set('mock', '1')
    url.searchParams.set('view', next)
    window.history.replaceState(null, '', url.toString())
  }

  return (
    <div style={{ minHeight: '100vh', backgroundColor: '#f4f6f9' }}>
      <style>
        {
          '.mantine-Notifications-root[data-position^="top"] { top: 56px !important; }'
        }
      </style>
      <div
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          height: '44px',
          zIndex: 1100,
          backgroundColor: '#00456a',
          color: '#ffffff',
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          padding: '0 16px',
          boxShadow: '0 2px 6px rgba(0,0,0,0.18)'
        }}
      >
        <strong style={{ fontSize: '0.85rem', marginRight: '8px' }}>
          lectureapp ?mock=1
        </strong>
        {VIEWS.map((item) => (
          <Button
            key={item.id}
            size='xs'
            color={view === item.id ? 'failsInfo' : 'gray'}
            variant={view === item.id ? 'filled' : 'subtle'}
            style={view === item.id ? undefined : { color: '#ffffff' }}
            onClick={() => switchView(item.id)}
          >
            {item.label}
          </Button>
        ))}
      </div>

      <div style={{ paddingTop: '48px' }}>
        {view === 'welcome' && <WelcomeShowcase />}
        {view === 'toolbox' && <ToolboxShowcase />}
        {view === 'widgets' && <WidgetsShowcase />}
        {view === 'dialogs' && <DialogsShowcase />}
      </div>
    </div>
  )
}

export default MockShowcase
