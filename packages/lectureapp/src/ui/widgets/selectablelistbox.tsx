/*
    Fails Components (Fancy Automated Internet Lecture System - Components)
    Copyright (C)  2026- (FAILS Components)  Marten Richter <marten.richter@freenet.de>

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

import React from 'react'
import { ScrollArea } from '@mantine/core'

export interface SelectableListBoxProps<T> {
  options?: T[]
  value?: string | string[]
  multiple?: boolean
  readOnly?: boolean
  optionLabel?: keyof T & string
  optionValue?: keyof T & string
  itemTemplate?: (item: T) => React.ReactNode
  onChange?: (value: string | string[] | undefined) => void
  style?: React.CSSProperties
  className?: string
}

export function SelectableListBox<T extends object>({
  options = [],
  value,
  multiple = false,
  readOnly = false,
  optionLabel,
  optionValue,
  itemTemplate,
  onChange,
  style,
  className
}: SelectableListBoxProps<T>): React.ReactElement {
  const getItemValue = (item: T, index: number): string => {
    if (optionValue && optionValue in item) {
      return String(item[optionValue] ?? index)
    }
    return String(index)
  }

  const getItemLabel = (item: T): React.ReactNode => {
    if (itemTemplate) return itemTemplate(item)
    if (optionLabel && optionLabel in item) {
      return String(item[optionLabel] ?? '')
    }
    return String(item)
  }

  const isSelected = (val: string): boolean => {
    if (readOnly) return false
    if (multiple) {
      return Array.isArray(value) && value.includes(val)
    }
    return value === val
  }

  const handleSelect = (val: string): void => {
    if (readOnly || !onChange) return
    if (multiple) {
      const prev = Array.isArray(value) ? value : []
      if (prev.includes(val)) {
        onChange(prev.filter((v) => v !== val))
      } else {
        onChange([...prev, val])
      }
    } else {
      onChange(val)
    }
  }

  const { maxHeight, ...restStyle } = style ?? {}

  return (
    <ScrollArea.Autosize
      mah={maxHeight}
      className={className}
      style={{
        border: '1px solid #dee2e6',
        borderRadius: '3px',
        backgroundColor: '#ffffff',
        ...restStyle
      }}
    >
      <div role='listbox' aria-multiselectable={multiple || undefined}>
        {options.map((item, index) => {
          const val = getItemValue(item, index)
          const selected = isSelected(val)
          return (
            <div
              key={val}
              role='option'
              aria-selected={selected}
              onClick={() => handleSelect(val)}
              style={{
                padding: '0.5rem 1rem',
                cursor: readOnly ? 'default' : 'pointer',
                backgroundColor: selected ? '#e3f2fd' : 'transparent',
                color: '#495057',
                transition: 'background-color 120ms ease'
              }}
              onMouseEnter={(e) => {
                if (!readOnly && !selected) {
                  e.currentTarget.style.backgroundColor = '#e9ecef'
                }
              }}
              onMouseLeave={(e) => {
                if (!readOnly && !selected) {
                  e.currentTarget.style.backgroundColor = 'transparent'
                }
              }}
            >
              {getItemLabel(item)}
            </div>
          )
        })}
      </div>
    </ScrollArea.Autosize>
  )
}
