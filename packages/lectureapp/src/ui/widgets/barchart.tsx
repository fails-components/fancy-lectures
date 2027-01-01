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

import React, { useEffect, useRef } from 'react'
import {
  Chart as ChartJS,
  registerables,
  type ChartData,
  type ChartOptions
} from 'chart.js'

ChartJS.register(...registerables)

export interface BarChartProps {
  data?: ChartData<'bar'>
  options?: ChartOptions<'bar'>
  style?: React.CSSProperties
  className?: string
}

export const BarChart: React.FC<BarChartProps> = ({
  data,
  options,
  style,
  className
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !data) return
    const chart = new ChartJS(canvas, {
      type: 'bar',
      data,
      options
    })
    return () => {
      chart.destroy()
    }
  }, [data, options])

  return (
    <div style={style} className={className}>
      <canvas ref={canvasRef} />
    </div>
  )
}
