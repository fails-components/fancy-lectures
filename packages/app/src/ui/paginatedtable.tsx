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
import { Group, Pagination, ScrollArea, Select, Table } from '@mantine/core'
import type { ReactNode } from 'react'

export interface PaginatedTableColumn<T> {
  key: string
  header: string
  field?: keyof T
  body?: (row: T) => ReactNode
  cellClassName?: string
}

export interface PaginatedTableProps<T> {
  data: T[]
  columns: PaginatedTableColumn<T>[]
  initialRows?: number
  rowsPerPageOptions?: number[]
  minWidth?: string
}

export function PaginatedTable<T>({
  data,
  columns,
  initialRows = 5,
  rowsPerPageOptions = [5, 10, 25, 50],
  minWidth = '50rem'
}: PaginatedTableProps<T>): React.JSX.Element {
  const [rowsPerPage, setRowsPerPage] = useState<number>(initialRows)
  const [page, setPage] = useState<number>(1)

  const totalPages = Math.max(1, Math.ceil(data.length / rowsPerPage))
  const safePage = Math.min(page, totalPages)
  const start = (safePage - 1) * rowsPerPage
  const visibleRows = data.slice(start, start + rowsPerPage)

  return (
    <div>
      <ScrollArea>
        <Table striped highlightOnHover withTableBorder style={{ minWidth }}>
          <Table.Thead style={{ backgroundColor: '#f8f9fa' }}>
            <Table.Tr>
              {columns.map((col) => (
                <Table.Th key={col.key}>{col.header}</Table.Th>
              ))}
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {visibleRows.map((row, rowIndex) => (
              <Table.Tr key={start + rowIndex}>
                {columns.map((col) => (
                  <Table.Td key={col.key} className={col.cellClassName}>
                    {col.body
                      ? col.body(row)
                      : col.field !== undefined
                        ? String(row[col.field] ?? '')
                        : null}
                  </Table.Td>
                ))}
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </ScrollArea>
      <Group justify='center' gap='md' mt='sm'>
        <Pagination total={totalPages} value={safePage} onChange={setPage} />
        <Select
          size='sm'
          w={84}
          allowDeselect={false}
          comboboxProps={{ withinPortal: false }}
          data={rowsPerPageOptions.map((n) => String(n))}
          value={String(rowsPerPage)}
          onChange={(val) => {
            if (!val) return
            setRowsPerPage(Number(val))
            setPage(1)
          }}
        />
      </Group>
    </div>
  )
}
