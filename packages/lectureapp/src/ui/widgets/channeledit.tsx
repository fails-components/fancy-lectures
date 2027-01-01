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
import type {
  ChannelInfoEntry,
  NoteScreenInfo
} from '@fails-components/data/socket-api-types'
import { IconPlus, IconTrash } from '@tabler/icons-react'
import { ActionIcon, Button, Menu } from '@mantine/core'
import React, { Component } from 'react'
import {
  fiMoveToTop,
  fiAddNotepad,
  fiAddScreen,
  fiScreenNumberOn,
  fiScreenNumberOff
} from '../icons/icons.tsx'
import { renderFailsIcon } from './failsiconbutton.tsx'

export interface AvailScreenChannelEntry {
  id: string
}

export interface ChannelEditUpdateSizesOptions {
  scrollheight?: number
  blackbackground?: boolean
  showscreennumber?: boolean
  casttoscreens?: boolean
}

export interface ChannelEditAppState {
  showscreennumber?: boolean
}

export interface ChannelEditApp {
  state: ChannelEditAppState
  addNotescreenToChannel: (channeluuid: string, uuid: string) => void
  onRemoveChannel: (channeluuid: string) => void
  onNewWriting: () => void
  onOpenNewNotepad: (
    event?: React.MouseEvent<HTMLButtonElement>
  ) => void | Promise<void>
  onOpenNewScreen: (
    event: React.MouseEvent<HTMLButtonElement>
  ) => void | Promise<void>
  updateSizes: (args: ChannelEditUpdateSizesOptions) => void
}

export interface ChannelEditProps {
  channelinfo?: ChannelInfoEntry[] | null
  availscreens: NoteScreenInfo[]
  availscreenchannels: Record<string, AvailScreenChannelEntry>
  app: ChannelEditApp
}

export class ChannelEdit extends Component<ChannelEditProps> {
  render(): React.JSX.Element {
    const availscreensitems = this.props.availscreens.map((el, ind) => {
      let purpose = 'Unknown'
      if (el.purpose === 'notepad') purpose = 'Notepad'
      else if (el.purpose === 'screen') purpose = 'Screen'
      console.log('channel uuid', el.channel, el.uuid)
      return {
        uuid: el.uuid,
        label: ind + 1 + '. ' + purpose,
        purpose
      }
    })
    const availscreensitemsScreenshare = availscreensitems.filter(
      (el) => el.purpose !== 'Notepad'
    )

    if (!this.props.channelinfo)
      return <React.Fragment>Waiting for data...</React.Fragment>
    const channels = this.props.channelinfo
      .filter(
        (el) =>
          el.type !== 'screenshare' ||
          this.props.availscreenchannels[el.channeluuid]
      )
      .map((el, ind) => {
        let type = 'Unknown'
        if (el.type === 'notebooks') type = 'Room'
        if (el.type === 'screenshare') type = 'Screencast'
        const notescreens = el.notescreens.map((el2) => {
          const index = this.props.availscreens.findIndex(
            (el3) => el3.uuid === el2.uuid
          )
          let purpose = 'Unknown'
          if (el2.purpose === 'notepad') purpose = 'Notepad'
          else if (el2.purpose === 'screen') purpose = 'Screen'

          return (
            <div className='p-m-2 p-shadow-1 p-p-2' key={el2.uuid}>
              {' '}
              {index + 1 + '. ' + purpose}{' '}
            </div>
          )
        })
        console.log('notescreen', el)
        console.log('avail screens', this.props.availscreens)
        notescreens.reverse()

        const menuItems =
          el.type !== 'screenshare'
            ? availscreensitems
            : availscreensitemsScreenshare

        return (
          <div className='p-mr-2 p-shadow-1' key={'chan-' + ind}>
            <div className='p-d-flex p-flex-column p-jc-center'>
              <div className='p-m-2 p-p-1' key='haeding'>
                <h3
                  style={{ display: 'flex', alignItems: 'center', gap: '4px' }}
                >
                  {ind + 1 + '. ' + type}
                  {ind !== 0 &&
                    el.notescreens.length === 0 &&
                    el.type !== 'screenshare' && (
                      <ActionIcon
                        variant='subtle'
                        radius='xl'
                        size='sm'
                        color='failsPrimary'
                        aria-label='Remove channel'
                        onClick={() =>
                          this.props.app.onRemoveChannel(el.channeluuid)
                        }
                      >
                        <IconTrash size={18} stroke={1.5} aria-hidden='true' />
                      </ActionIcon>
                    )}
                </h3>
              </div>
              <div className='p-m-2 p-p-1' key='header'>
                <div className='p-d-flex'>
                  <div>
                    <Menu withinPortal zIndex={3000}>
                      <Menu.Target>
                        <Button
                          variant='subtle'
                          radius='xl'
                          size='compact-sm'
                          px='xs'
                          color='failsPrimary'
                          leftSection={renderFailsIcon(fiMoveToTop)}
                          style={{ maxWidth: '7.5rem' }}
                          styles={{
                            root: { height: 'auto', paddingBlock: '4px' },
                            label: {
                              whiteSpace: 'normal',
                              textAlign: 'left',
                              lineHeight: 1.2
                            }
                          }}
                        >
                          Move to top
                        </Button>
                      </Menu.Target>
                      <Menu.Dropdown>
                        <Menu.Label>Move/add to top</Menu.Label>
                        {menuItems.map((item) => (
                          <Menu.Item
                            key={item.uuid}
                            onClick={() =>
                              this.props.app.addNotescreenToChannel(
                                el.channeluuid,
                                item.uuid
                              )
                            }
                          >
                            {item.label}
                          </Menu.Item>
                        ))}
                      </Menu.Dropdown>
                    </Menu>
                  </div>
                </div>
              </div>
              {notescreens}
            </div>
          </div>
        )
      })

    channels.push(
      <div className='p-mr-2 p-shadow-1' key='newwriting'>
        <div
          className='p-d-flex p-flex-column p-jc-center p-ai-center'
          style={{ height: '100%' }}
        >
          <div className='p-p-2'>
            <ActionIcon
              variant='subtle'
              radius='xl'
              size='md'
              color='failsPrimary'
              aria-label='New writing room'
              onClick={() => {
                this.props.app.onNewWriting()
              }}
            >
              <IconPlus size={18} stroke={1.5} aria-hidden='true' />
            </ActionIcon>
          </div>
        </div>
      </div>
    )

    return (
      <div className='p-d-flex p-flex-column'>
        <div className='p-mb-2' key='channels'>
          <div className='p-d-flex'>{channels}</div>
        </div>
        <div className='p-mb-2' key='buttons'>
          <div className='p-d-flex'>
            <div className='p-mr-2' key='newnotepad'>
              <Button
                variant='subtle'
                radius='xl'
                size='sm'
                color='failsPrimary'
                leftSection={renderFailsIcon(fiAddNotepad)}
                onClick={() => {
                  this.props.app.onOpenNewNotepad()
                }}
              >
                Notepad
              </Button>
            </div>
            <div className='p-mr-2' key='newscreen'>
              <Button
                variant='subtle'
                radius='xl'
                size='sm'
                color='failsPrimary'
                leftSection={renderFailsIcon(fiAddScreen)}
                onClick={(event) => {
                  this.props.app.onOpenNewScreen(event)
                }}
              >
                Screen
              </Button>
            </div>
            <div className='p-mr-2 p-ml-auto' key='showscreen'>
              <Button
                variant='subtle'
                radius='xl'
                size='sm'
                color='failsPrimary'
                leftSection={renderFailsIcon(
                  this.props.app.state.showscreennumber
                    ? fiScreenNumberOn
                    : fiScreenNumberOff
                )}
                onClick={() => {
                  this.props.app.updateSizes({
                    showscreennumber: !this.props.app.state.showscreennumber
                  })
                }}
              >
                Numbers
              </Button>
            </div>
          </div>
        </div>
      </div>
    )
  }
}
