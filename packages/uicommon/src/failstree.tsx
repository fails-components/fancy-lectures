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

import React, { useState } from 'react'
import { UnstyledButton } from '@mantine/core'
import type { ReactNode } from 'react'
import { IconChevronDown, IconChevronRight } from '@tabler/icons-react'

export interface FailsTreeNode {
  key?: string | number
  label?: string
  selectable?: boolean
  children?: FailsTreeNode[]
}

export type FailsTreeDefaultExpanded = 'none' | 'top' | 'all'

export interface FailsTreeProps<T extends FailsTreeNode> {
  value: T[]
  nodeTemplate?: (node: T) => ReactNode
  selectionMode?: 'single'
  selectionKey?: string | null
  onSelectionChange?: (key: string | null) => void
  defaultExpanded?: FailsTreeDefaultExpanded
  className?: string
}

function getNodeKey(node: FailsTreeNode, fallback: string): string {
  if (node.key !== undefined && node.key !== null) {
    return String(node.key)
  }
  return fallback
}

export function FailsTree<T extends FailsTreeNode>({
  value,
  nodeTemplate,
  selectionMode,
  selectionKey,
  onSelectionChange,
  defaultExpanded = 'none',
  className
}: FailsTreeProps<T>): React.JSX.Element {
  const [expandedKeys, setExpandedKeys] = useState<Record<string, boolean>>({})

  const toggleExpand = (key: string, currentExpanded: boolean): void => {
    setExpandedKeys((prev) => ({ ...prev, [key]: !currentExpanded }))
  }

  const renderNodes = (nodes: T[], depth: number, prefix: string): ReactNode =>
    nodes.map((node, idx) => {
      const nodeKey = getNodeKey(node, `${prefix}-${idx}`)
      const children = (node.children as T[] | undefined) ?? []
      const hasChildren = children.length > 0
      const defaultIsExpanded =
        hasChildren &&
        (defaultExpanded === 'all' ||
          (defaultExpanded === 'top' && depth === 0))
      const isExpanded =
        nodeKey in expandedKeys ? expandedKeys[nodeKey] : defaultIsExpanded
      const isSelectable =
        selectionMode === 'single' && node.selectable !== false
      const isSelected = isSelectable && selectionKey === nodeKey

      const handleRowClick = (): void => {
        if (isSelectable && onSelectionChange) {
          onSelectionChange(isSelected ? null : nodeKey)
        } else if (hasChildren) {
          toggleExpand(nodeKey, isExpanded)
        }
      }

      return (
        <div key={nodeKey} className='fails-tree-item'>
          <div
            className={`fails-tree-row${isSelected ? ' fails-tree-row-selected' : ''}${isSelectable ? ' fails-tree-row-selectable' : ''}`}
            style={{ paddingLeft: `${depth * 1.25}rem` }}
            onClick={handleRowClick}
          >
            {hasChildren ? (
              <UnstyledButton
                type='button'
                className='fails-tree-toggler'
                aria-label={isExpanded ? 'Collapse' : 'Expand'}
                onClick={(e) => {
                  e.stopPropagation()
                  toggleExpand(nodeKey, isExpanded)
                }}
              >
                {isExpanded ? (
                  <IconChevronDown size={18} stroke={1.5} />
                ) : (
                  <IconChevronRight size={18} stroke={1.5} />
                )}
              </UnstyledButton>
            ) : (
              <span className='fails-tree-toggler-spacer' />
            )}
            <div className='fails-tree-content'>
              {nodeTemplate ? nodeTemplate(node) : node.label}
            </div>
          </div>
          {hasChildren && isExpanded && (
            <div className='fails-tree-children'>
              {renderNodes(children, depth + 1, nodeKey)}
            </div>
          )}
        </div>
      )
    })

  return (
    <div className={`fails-tree-container ${className ?? ''}`.trim()}>
      {renderNodes(value, 0, 'root')}
    </div>
  )
}
