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

import axios from 'axios'
import type { AxiosResponse, InternalAxiosRequestConfig } from 'axios'
import type {
  AppTokenPayload,
  CloudStatusResponse,
  CourseDetailsPatch,
  LectureDetailsPatch,
  LectureDetailsResponse,
  LectureSummary,
  PrivacyConfig,
  TokenResponse
} from '@fails-components/data/app-api-types'

const MOCK_LECTURE_UUID = '11111111-2222-4333-8444-555555555555'

function base64UrlEncode(input: string): string {
  const bytes = new TextEncoder().encode(input)
  let binary = ''
  for (const byte of bytes) {
    binary += String.fromCharCode(byte)
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function createMockJwt(overrides: Partial<AppTokenPayload> = {}): string {
  const now = Math.floor(Date.now() / 1000)
  const header = { alg: 'none', typ: 'JWT' }
  const payload: AppTokenPayload = {
    iss: 'fails-dev-mock',
    sub: 'mock-user-001',
    iat: now,
    exp: now + 3600,
    role: ['instructor', 'audience', 'administrator'],
    course: {
      lectureuuid: MOCK_LECTURE_UUID
    },
    user: {
      useruuid: 'mock-user-001',
      displayname: 'Prof. Dr. Ada Lovelace'
    },
    appversion: 'stable',
    features: ['avbroadcast', 'jupyter'],
    context: 'lti',
    maxrenew: 10,
    ...overrides
  }
  return `${base64UrlEncode(JSON.stringify(header))}.${base64UrlEncode(
    JSON.stringify(payload)
  )}.mock-signature`
}

// 320x200 RGB PNG data URLs with distinct color palettes for mock visual tests
const MOCK_PIC_WAVEGUIDE =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAUAAAADICAIAAAAWZq/8AAACLElEQVR42u3dSQ3AMAxFwbAujYKpgqXHMgiFkkgkLyMNAlvv/Me4JpCVE4CAAQEDAgYBAwIGBAwIGAQMCBgQMAgYEDAgYEDAIGBAwICAAQGDgAEBAwIGAQMCBgQMCBgEDAgYEDAgYBAwIGBAwCBgQMCAgAEBg4ABAQMCBgG7AggYEDBwMuDnBU4RMAhYwCBgQMAgYAGDgJ0YBAwIGAQsYBAwIGAQsIBBwAIGAQMCBgELGAQMCBgQMAhYwCBgQMAgYAGDgAUMAgYEDAIWMHQMGLBOCAgYBAwIGGgU8P0tqEHAIGABg4AFDAIWMAIWMAhYwCBgAYOABYyABQwCFjAIWMAIWMAgYAGDgAUMAhYwAhYwCFjAIGABg4A9HgELGAQsYBCwgBFw5ID37Tj5OnUCbrhO6OsIWMAgYAGDgAWMgAUMAhYwCFjAIGABI2ABg4AFDAIWMAgYBCxgELCAQcACRsACBgELGAQsYBCwgBGwgEHAAgYBCxgEDAJOFTAgYBCwgEHAQOyAgTicAAQMCBgQMAgYEDAgYEDAIGBAwICAQcCAgAEBAwIGAQMCBgQMCBgEDAgYEDAIGBAwIGBAwCBgoELA5qfAOiEgYBCwgEHAgIBBwAIGAQsYBAwIGAQsYBAwIGBAwCBgAYOAAQGDgAUMAhYwCBgQMAhYwCBgQMCAgEHAAgYBAwIGARs3A+NmgIABAQMCBgEDAgYEDAIGBAwIGBAwCBgQMCBgEDCQ0Q8VHTu26aRAJAAAAABJRU5ErkJggg=='

const MOCK_PIC_MAXWELL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAUAAAADICAIAAAAWZq/8AAACLElEQVR42u3dWwnAMBBFwZgrVEsNxFlFVEeE1EQC+xgYBbuc7zvG9QBZOQEIGBAwIGAQMCBgQMCAgEHAgIABAYOAAQEDAgYEDAIGBAwIGBAwCBgQMCBgEDAgYEDAgIBBwICAAQEDAgYBAwIGBAwCBgQMCBgQMAgYEDAgYBCwK4CAAQEDJwOeL3CKgEHAAgYBAwIGAQsYBOzEIGBAwCBgAYOAAQGDgAUMAhYwCBgQMAhYwCBgQMCAgEHAAgYBAwIGAQsYBCxgEDAgYBCwgKFjwIB1QkDAIGBAwECjgO9vQQ0CBgELGAQsYBCwgBGwgEHAAgYBCxgELGAELGAQsIBBwAJGwAIGAQsYBCxgELCAEbCAQcACBgELGATs8QhYwCBgAYOABYyAIwe8b8fJ16kTcMN1Ql9HwAIGAQsYBCxgBCxgELCAQcACBgELGAELGAQsYBCwgEHAIGABg4AFDAIWMAIWMAhYwCBgAYOABYyABQwCFjAIWMAgYBBwqoABAYOABQwCBmIHDMThBCBgQMCAgEHAgIABAQMCBgEDAgYEDAIGBAwIGBAwCBgQMCBgQMAgYEDAgIBBwICAAQEDAgYBAxUCNj8F1gkBAYOABQwCBgQMAhYwCFjAIGBAwCBgAYOAAQEDAgYBCxgEDAgYBCxgELCAQcCAgEHAAgYBAwIGBAwCFjAIGBAwCNi4GRg3AwQMCBgQMAgYEDAgYBAwIGBAwICAQcCAgAEBg4CBjH6h3H2S2S5pPQAAAABJRU5ErkJggg=='

const MOCK_PIC_OSCILLATOR =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAUAAAADICAIAAAAWZq/8AAACLUlEQVR42u3dWw2AMBBFwXrFDArQUAXYwEV1YKJN9jHJKNjN+b5jPDeQlROAgAEBAwIGAQMCBgQMCBgEDAgYEDAIGBAwIGBAwCBgQMCAgAEBg4ABAQMCBgEDAgYEDAgYBAwIGBAwIGAQMCBgQMAgYEDAgIABAYOAAQEDAgYBuwIIGBAwcDLg9wJOETAIWMAgYEDAIGABg4CdGAQMCBgELGAQMCBgELCAQcACBgEDAgYBCxgEDAgYEDAIWMAgYEDAIGABg4AFDAIGBAwCFjB0DBiwTggIGAQMCBhoFPBcH9QgYBCwgEHAAgYBCxgBCxgELGAQsIBBwAJGwAIGAQsYBCxgBCxgELCAQcACBgELGAELGAQsYBCwgEHAHo+ABQwCFjAIWMAIOHLA+3acfJ06ATdcJ/R1BCxgELCAQcACRsACBgELGAQsYBCwgBGwgEHAAgYBCxgEDAIWMAhYwCBgASNgAYOABQwCFjAIWMAIWMAgYAGDgAUMAgYBpwoYEDAIWMAgYCB2wEAcTgACBgQMCBgEDAgYEDAgYBAwIGBAwCBgQMCAgAEBg4ABAQMCBgQMAgYEDAgYBAwIGBAwIGAQMFAhYPNTYJ0QEDAIWMAgYEDAIGABg4AFDAIGBAwCFjAIGBAwIGAQsIBBwICAQcACBgELGAQMCBgELGAQMCBgQMAgYAGDgAEBg4CNm4FxM0DAgIABAYOAAQEDAgYBAwIGBAwIGAQMCBgQMAgYyOgHnZakXO5CBc4AAAAASUVORK5CYII='

const MOCK_PIC_FOURIER =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAUAAAADICAIAAAAWZq/8AAACLUlEQVR42u3dSw2AUAxFwZrDDgkrLKEAEfhhjwle0s8ko6DNWd/YtwMoKpwABAwIGBAwCBgQMCBgQMAgYEDAgIBBwICAAQEDAgYBAwIGBAwIGAQMCBgQMAgYEDAgYEDAIGBAwICAAQGDgAEBAwIGAQMCBgQMCBgEDAgYEDAI2BVAwICAgYUBx3kDiwgYBCxgEDAgYBCwgEHATgwCBgQMAhYwCBgQMAhYwCBgAYOAAQGDgAUMAgYEDAgYBCxgEDAgYBCwgEHAAgYBAwIGAQsYJgYMWCcEBAwCBgQMTAr4uV7oQcAgYAGDgAUMAhYwAhYwCFjAIGABg4AFjIAFDAIWMAhYwAhYwCBgAYOABQwCFjACFjAIWMAgYAGDgD0eAQsYBCxgELCAEXDigH/ccfJ12pi4TujrCFjAIGABg4AFjIAFDAIWMAhYwCBgASNgAYOABQwCFjAIGAQsYBCwgEHAAkbAAgYBCxgELGAQsIARsIBBwAIGAQsYBAwCLhUwIGAQsIBBwEDqgIE8BAwCBgQMCBgEDAgYEDAgYBAwIGBAwCBgQMCAgAEBg4ABAQMCBgQMAgYEDAgYBAwIGBAwIGAQMNAhYPNTYJ0QEDAIWMAgYEDAIGABg4AFDAIGBAwCFjAIGBAwIGAQsIBBwICAQcACBgELGAQMCBgELGAQMCBgQMAgYAGDgAEBg4CNm4FxM0DAgIABAYOAAQEDAgYBAwIGBAwIGAQMCBgQMAgYKOkDpWIh1ViIw2gAAAAASUVORK5CYII='

function makeNotebookDataUrl(
  title: string,
  appid: string,
  appname: string
): string {
  /* eslint-disable camelcase */
  const notebook = {
    cells: [
      {
        cell_type: 'markdown',
        metadata: {},
        source: [
          `# ${title}\n`,
          'Interactive mock notebook for visual verification.'
        ]
      },
      {
        cell_type: 'code',
        execution_count: 1,
        metadata: {},
        outputs: [],
        source: [
          'import math\n',
          'print("Hello from FAILS mock notebook", math.pi)'
        ]
      }
    ],
    metadata: {
      failsApp: {
        applets: [{ appid, appname }]
      },
      kernelspec: {
        display_name: 'Python 3 (Pyodide)',
        language: 'python',
        name: 'python3'
      }
    },
    nbformat: 4,
    nbformat_minor: 5
  }
  /* eslint-enable camelcase */
  return `data:application/x-ipynb+json;charset=utf-8,${encodeURIComponent(
    JSON.stringify(notebook)
  )}`
}

function createInitialLectureDetails(): LectureDetailsResponse {
  return {
    uuid: MOCK_LECTURE_UUID,
    title: 'Week 04: Electrodynamics & Wave Propagation',
    coursetitle: 'Theoretical Physics II (SS 2026)',
    date: '2026-05-14T10:15:00.000Z',
    running: false,
    ownersdisplaynames: ['Prof. Dr. Ada Lovelace', 'Dr. Alan Turing'],
    bgpdf: {
      fixed: false,
      none: false,
      name: 'lecture04_slides_template.pdf',
      sha: 'a1b2c3d4e5f60718293a4b5c6d7e8f90',
      url: 'data:application/pdf;base64,JVBERi0xLjQK'
    },
    pictures: [
      {
        name: 'waveguide_modes.png',
        mimetype: 'image/png',
        sha: 'pic-sha-001',
        url: MOCK_PIC_WAVEGUIDE,
        urlthumb: MOCK_PIC_WAVEGUIDE
      },
      {
        name: 'maxwell_equations.png',
        mimetype: 'image/png',
        sha: 'pic-sha-002',
        url: MOCK_PIC_MAXWELL,
        urlthumb: MOCK_PIC_MAXWELL
      },
      {
        name: 'harmonic_oscillator.png',
        mimetype: 'image/png',
        sha: 'pic-sha-003',
        url: MOCK_PIC_OSCILLATOR,
        urlthumb: MOCK_PIC_OSCILLATOR
      },
      {
        name: 'fourier_transform.png',
        mimetype: 'image/png',
        sha: 'pic-sha-004',
        url: MOCK_PIC_FOURIER,
        urlthumb: MOCK_PIC_FOURIER
      }
    ],
    polls: [
      {
        id: 'poll-q1',
        name: 'Which boundary condition holds for the tangential E-field at a perfect conductor?',
        multi: false,
        note: 'Discuss right after slide 6',
        children: [
          { id: 'poll-q1-a1', name: 'E_tangential = 0' },
          { id: 'poll-q1-a2', name: 'E_normal = 0' },
          { id: 'poll-q1-a3', name: 'B_tangential = 0' }
        ]
      },
      {
        id: 'poll-q2',
        name: 'Which topics should we review in the exercise session? (multiple choice)',
        multi: true,
        note: 'End-of-lecture feedback',
        children: [
          { id: 'poll-q2-a1', name: 'Poynting vector & energy flux' },
          { id: 'poll-q2-a2', name: 'Retarded potentials' },
          { id: 'poll-q2-a3', name: 'Dipole radiation pattern' }
        ]
      }
    ],
    ipynbs: [
      {
        id: 'nb-001',
        name: 'Waveguide Dispersion Visualizer',
        sha: 'nb-sha-001',
        mimetype: 'application/x-ipynb+json',
        filename: 'waveguide_dispersion.ipynb',
        date: '2026-05-12T14:30:00.000Z',
        presentDownload: 'downloadAndEdit',
        note: 'Interactive cutoff frequency demo',
        url: makeNotebookDataUrl(
          'Waveguide Dispersion Visualizer',
          'app-001',
          'Dispersion Curve Explorer'
        ),
        applets: [
          {
            appid: 'app-001',
            appname: 'Dispersion Curve Explorer',
            presentToStudents: true
          },
          {
            appid: 'app-002',
            appname: 'Mode Cross-Section Plotter',
            presentToStudents: false
          }
        ]
      },
      {
        id: 'nb-002',
        name: 'Fourier Optics Sandbox',
        sha: 'nb-sha-002',
        mimetype: 'application/x-ipynb+json',
        filename: 'fourier_optics.ipynb',
        date: '2026-05-10T09:00:00.000Z',
        presentDownload: 'download',
        note: 'Optional homework companion',
        url: makeNotebookDataUrl(
          'Fourier Optics Sandbox',
          'app-003',
          'Fraunhofer Diffraction Simulator'
        ),
        applets: [
          {
            appid: 'app-003',
            appname: 'Fraunhofer Diffraction Simulator',
            presentToStudents: true
          }
        ]
      }
    ]
  }
}

const MOCK_LECTURES: LectureSummary[] = [
  {
    uuid: MOCK_LECTURE_UUID,
    title: 'Week 04: Electrodynamics & Wave Propagation',
    coursetitle: 'Theoretical Physics II',
    date: '2026-05-14T10:15:00.000Z',
    // eslint-disable-next-line camelcase
    lms: { course_id: 'course-phys-2' }
  },
  {
    uuid: '11111111-2222-4333-8444-555555555556',
    title: 'Week 03: Magnetostatics & Vector Potential',
    coursetitle: 'Theoretical Physics II',
    date: '2026-05-07T10:15:00.000Z',
    // eslint-disable-next-line camelcase
    lms: { course_id: 'course-phys-2' }
  },
  {
    uuid: '11111111-2222-4333-8444-555555555557',
    title: 'Week 02: Electrostatics & Green Functions',
    coursetitle: 'Theoretical Physics II',
    date: '2026-04-30T10:15:00.000Z',
    // eslint-disable-next-line camelcase
    lms: { course_id: 'course-phys-2' }
  },
  {
    uuid: '22222222-3333-4444-8555-666666666661',
    title: 'Lecture 12: Spectral Theorem',
    coursetitle: 'Linear Algebra & Functional Analysis',
    date: '2025-12-11T08:30:00.000Z',
    // eslint-disable-next-line camelcase
    lms: { course_id: 'course-linalg' }
  },
  {
    uuid: '22222222-3333-4444-8555-666666666662',
    title: 'Lecture 11: Hilbert Spaces',
    coursetitle: 'Linear Algebra & Functional Analysis',
    date: '2025-12-04T08:30:00.000Z',
    // eslint-disable-next-line camelcase
    lms: { course_id: 'course-linalg' }
  },
  {
    uuid: '33333333-4444-4555-8666-777777777771',
    title: 'Guest Colloquium: Quantum Computing Overview',
    date: '2026-03-19T16:00:00.000Z',
    lms: {}
  }
]

const MOCK_CLOUD_STATUS: CloudStatusResponse = {
  routerDetails: [
    {
      url: 'wss://avs-eu-central-1.fails.example.org',
      isPrimary: true,
      region: 'eu-central',
      numClients: 84,
      maxClients: 250,
      numLocalClients: 78,
      numRemoteClients: 6,
      numRouterClients: 2,
      primaryLectureNum: 3
    },
    {
      url: 'wss://avs-eu-central-2.fails.example.org',
      isPrimary: false,
      region: 'eu-central',
      numClients: 41,
      maxClients: 250,
      numLocalClients: 39,
      numRemoteClients: 2,
      numRouterClients: 2,
      primaryLectureNum: 1
    },
    {
      url: 'wss://avs-eu-west-1.fails.example.org',
      isPrimary: false,
      region: 'eu-west',
      numClients: 19,
      maxClients: 200,
      numLocalClients: 19,
      numRemoteClients: 0,
      numRouterClients: 1,
      primaryLectureNum: 1
    },
    {
      url: 'wss://avs-us-east-1.fails.example.org',
      isPrimary: false,
      region: 'us-east',
      numClients: 12,
      maxClients: 200,
      numLocalClients: 12,
      numRemoteClients: 0,
      numRouterClients: 1,
      primaryLectureNum: 0
    },
    {
      url: 'wss://avs-ap-northeast-1.fails.example.org',
      isPrimary: false,
      region: 'ap-northeast',
      numClients: 5,
      maxClients: 150,
      numLocalClients: 5,
      numRemoteClients: 0,
      numRouterClients: 1,
      primaryLectureNum: 0
    },
    {
      url: 'wss://avs-eu-north-1.fails.example.org',
      isPrimary: false,
      region: 'eu-north',
      numClients: 27,
      maxClients: 200,
      numLocalClients: 25,
      numRemoteClients: 2,
      numRouterClients: 1,
      primaryLectureNum: 1
    }
  ],
  lectureDetails: [
    {
      uuid: MOCK_LECTURE_UUID,
      title: 'Week 04: Electrodynamics & Wave Propagation',
      coursetitle: 'Theoretical Physics II (SS 2026)',
      numberOfNotescreens: 62,
      numberOfIdents: 68
    },
    {
      uuid: '11111111-2222-4333-8444-555555555556',
      title: 'Numerical Methods for PDEs',
      coursetitle: 'Applied Mathematics III',
      numberOfNotescreens: 34,
      numberOfIdents: 37
    },
    {
      uuid: '22222222-3333-4444-8555-666666666661',
      title: 'Lecture 12: Spectral Theorem',
      coursetitle: 'Linear Algebra & Functional Analysis',
      numberOfNotescreens: 45,
      numberOfIdents: 49
    },
    {
      uuid: '44444444-5555-4666-8777-888888888881',
      title: 'Operating Systems: Virtual Memory',
      coursetitle: 'Computer Science Core',
      numberOfNotescreens: 91,
      numberOfIdents: 96
    },
    {
      uuid: '55555555-6666-4777-8888-999999999991',
      title: 'Organic Synthesis Lab Briefing',
      coursetitle: 'Chemistry II',
      numberOfNotescreens: 18,
      numberOfIdents: 21
    },
    {
      uuid: '66666666-7777-4888-8999-000000000001',
      title: 'Control Systems & Bode Plots',
      coursetitle: 'Electrical Engineering I',
      numberOfNotescreens: 29,
      numberOfIdents: 31
    }
  ]
}

const MOCK_PRIVACY_CONFIG: PrivacyConfig = {
  dataProcessingAgreementURL: 'https://fails.example.org/privacy',
  dataProcessingAgreementLabel: 'Privacy Policy (Mock)',
  imprintURL: 'https://fails.example.org/imprint',
  imprintLabel: 'Imprint (Mock)'
}

function normalizePath(config: InternalAxiosRequestConfig): string {
  const raw = config.url ?? ''
  try {
    const parsed = new URL(raw, 'http://mock.local')
    return parsed.pathname
  } catch {
    return raw.split('?')[0]
  }
}

function parseRequestData<T>(data: unknown): T | undefined {
  if (!data) return undefined
  if (typeof data === 'string') {
    try {
      return JSON.parse(data) as T
    } catch {
      return undefined
    }
  }
  return data as T
}

function buildResponse<T>(
  config: InternalAxiosRequestConfig,
  data: T,
  status = 200
): AxiosResponse<T> {
  return {
    data,
    status,
    statusText: status === 200 ? 'OK' : 'Error',
    headers: { 'content-type': 'application/json' },
    config
  }
}

function applyLecturePatch(
  lecture: LectureDetailsResponse,
  patch: LectureDetailsPatch | undefined
): void {
  if (!patch) return
  if (patch.date) {
    lecture.date =
      patch.date instanceof Date ? patch.date.toISOString() : String(patch.date)
  }
  if (patch.editDisplaynames) {
    lecture.ownersdisplaynames = [...patch.editDisplaynames]
  }
  if (patch.polls) {
    const pollPatch = patch.polls
    lecture.polls = lecture.polls ?? []
    if (pollPatch.parentid) {
      const parent = lecture.polls.find((p) => p.id === pollPatch.parentid)
      if (parent) {
        parent.children = parent.children ?? []
        const existing = parent.children.find((c) => c.id === pollPatch.id)
        if (existing) {
          if (pollPatch.name !== undefined) existing.name = pollPatch.name
        } else {
          parent.children.push({
            id: pollPatch.id,
            name: pollPatch.name ?? 'New answer'
          })
        }
      }
    } else {
      const existing = lecture.polls.find((p) => p.id === pollPatch.id)
      if (existing) {
        if (pollPatch.name !== undefined) existing.name = pollPatch.name
        if (pollPatch.note !== undefined) existing.note = pollPatch.note
        if (pollPatch.multi !== undefined) existing.multi = pollPatch.multi
      } else {
        lecture.polls.push({
          id: pollPatch.id,
          name: pollPatch.name ?? 'New question',
          note: pollPatch.note,
          multi: pollPatch.multi ?? false,
          children: []
        })
      }
    }
  }
  if (patch.removepolls && lecture.polls) {
    const rem = patch.removepolls
    if (rem.parentid) {
      const parent = lecture.polls.find((p) => p.id === rem.parentid)
      if (parent?.children) {
        parent.children = parent.children.filter((c) => c.id !== rem.id)
      }
    } else {
      lecture.polls = lecture.polls.filter((p) => p.id !== rem.id)
    }
  }
  if (patch.ipynbs && lecture.ipynbs) {
    const nbPatch = patch.ipynbs
    const nb = lecture.ipynbs.find((n) => n.id === nbPatch.id)
    if (nb) {
      if (nbPatch.name !== undefined) nb.name = nbPatch.name
      if (nbPatch.note !== undefined) nb.note = nbPatch.note
      if (nbPatch.presentDownload !== undefined) {
        nb.presentDownload = nbPatch.presentDownload
      }
      if (nbPatch.applets && nb.applets) {
        for (const apPatch of nbPatch.applets) {
          const ap = nb.applets.find((a) => a.appid === apPatch.id)
          if (ap) ap.presentToStudents = apPatch.presentToStudents
        }
      }
    }
  }
  if (patch.removeipynb && lecture.ipynbs) {
    lecture.ipynbs = lecture.ipynbs.filter(
      (n) => n.id !== patch.removeipynb?.id
    )
  }
}

export function installAppMocks(): void {
  const lectureDetails = createInitialLectureDetails()
  const tokenOverrides: Partial<AppTokenPayload> = {}

  // Inject synthetic JWT into URL query params before <App /> constructs
  const params = new URLSearchParams(window.location.search)
  if (!params.has('token')) {
    params.set('token', createMockJwt(tokenOverrides))
    const nextUrl = `${window.location.pathname}?${params.toString()}${window.location.hash}`
    window.history.replaceState(null, '', nextUrl)
  }

  axios.defaults.adapter = async (
    config: InternalAxiosRequestConfig
  ): Promise<AxiosResponse> => {
    const method = (config.method ?? 'get').toUpperCase()
    const path = normalizePath(config)

    if (method === 'GET') {
      if (path === '/config/app.json') {
        return buildResponse(config, {
          maintenance: {
            message:
              'Visual mock mode active (?mock=1) — all data is synthetic and no backend daemons are required.'
          },
          support: {
            text: 'FAILS Mock Support Portal',
            url: 'https://fails.example.org/support'
          }
        })
      }
      if (path === '/config/proxy.json') {
        return buildResponse(config, {
          allowedSites: ['https://jupyter.org', 'https://fails.example.org']
        })
      }
      if (path === '/config/privacy.json') {
        return buildResponse(config, MOCK_PRIVACY_CONFIG)
      }
      if (path === '/token' || path.endsWith('/token')) {
        const res: TokenResponse = { token: createMockJwt(tokenOverrides) }
        return buildResponse(config, res)
      }
      if (
        path === '/lecture/studenttoken' ||
        path === '/lecture/notepadtoken'
      ) {
        const res: TokenResponse = { token: createMockJwt(tokenOverrides) }
        return buildResponse(config, res)
      }
      if (path === '/lecture/pdfdata') {
        return buildResponse(config, {
          info: {
            title: lectureDetails.title,
            coursetitle: lectureDetails.coursetitle,
            date: lectureDetails.date,
            backgroundpdfuse: false,
            backgroundpdf: lectureDetails.bgpdf,
            usedpictures: lectureDetails.pictures ?? []
          },
          boards: []
        })
      }
      if (path === '/lecture') {
        return buildResponse(config, structuredClone(lectureDetails))
      }
      if (path === '/lectures') {
        return buildResponse(config, structuredClone(MOCK_LECTURES))
      }
      if (path === '/cloudstatus') {
        return buildResponse(config, structuredClone(MOCK_CLOUD_STATUS))
      }
    }

    if (method === 'PATCH') {
      if (path === '/lecture/course') {
        const patch = parseRequestData<CourseDetailsPatch>(config.data)
        if (patch?.appversion) tokenOverrides.appversion = patch.appversion
        if (patch?.features) tokenOverrides.features = patch.features
        return buildResponse(config, {})
      }
      if (path === '/lecture') {
        const patch = parseRequestData<LectureDetailsPatch>(config.data)
        applyLecturePatch(lectureDetails, patch)
        return buildResponse(config, {})
      }
    }

    if (method === 'POST') {
      if (path === '/lecture/bgpdf') {
        if (config.data instanceof FormData) {
          if (config.data.get('none') === 'true') {
            lectureDetails.bgpdf = { none: true }
          } else {
            const filename = String(
              config.data.get('filename') || 'uploaded_background.pdf'
            )
            lectureDetails.bgpdf = {
              fixed: false,
              none: false,
              name: filename,
              sha: 'mock-bgpdf-' + Date.now(),
              url: 'data:application/pdf;base64,JVBERi0xLjQK'
            }
          }
        }
        return buildResponse(config, {})
      }
      if (path === '/lecture/picture') {
        if (config.data instanceof FormData) {
          const filename = String(
            config.data.get('filename') || 'uploaded_picture.png'
          )
          lectureDetails.pictures = lectureDetails.pictures ?? []
          lectureDetails.pictures.push({
            name: filename,
            mimetype: 'image/png',
            sha: 'mock-pic-' + Date.now(),
            url: MOCK_PIC_WAVEGUIDE,
            urlthumb: MOCK_PIC_WAVEGUIDE
          })
        }
        return buildResponse(config, {})
      }
      if (path === '/lecture/ipynb') {
        return buildResponse(config, {})
      }
      if (path === '/lecture/copy') {
        return buildResponse(config, {
          message: 'Lecture content copied (mock).'
        })
      }
      if (path === '/lecture/auth') {
        return buildResponse(config, {
          message: 'Device authenticated (mock).'
        })
      }
    }

    if (method === 'DELETE' || method === 'POST' || method === 'PATCH') {
      return buildResponse(config, {})
    }

    console.warn('[mockApp] Unhandled mock request:', method, path, config)
    return buildResponse(config, {})
  }

  console.info('[mockApp] Installed dev-only mock JWT and axios adapter.')
}
