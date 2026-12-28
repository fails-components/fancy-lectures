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

import React, { Component } from 'react'
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist'
import pdfWorker from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'

const pdfjs = await import('pdfjs-dist')
pdfjs.GlobalWorkerOptions.workerSrc = pdfWorker

export interface BackgroundPDFPageInfo {
  pagenum: number
  pageobj: PDFPageProxy
  height: number
  from: number
  to: number
}

export interface BackgroundPDFPageProps {
  page: BackgroundPDFPageInfo
  ystart: number
  bbwidth: number
  zIndex: number
}

interface BackgroundPDFPageState {
  page?: BackgroundPDFPageInfo
  bbwidth?: number
}

export class BackgroundPDFPage extends Component<
  BackgroundPDFPageProps,
  BackgroundPDFPageState
> {
  private canvas: React.RefObject<HTMLCanvasElement | null>
  private inrendering: boolean = false

  constructor(props: BackgroundPDFPageProps) {
    super(props)
    this.state = {}
    this.canvas = React.createRef<HTMLCanvasElement>()
  }

  public componentDidMount(): void {
    this.renderPage()
  }

  public componentDidUpdate(
    prevProps: BackgroundPDFPageProps,
    prevState: BackgroundPDFPageState
  ): void {
    if (
      prevProps.page !== this.props.page ||
      prevProps.bbwidth !== this.props.bbwidth
    ) {
      this.renderPage()
    }
    if (prevState.page !== this.state.page && prevState.page) {
      prevState.page.pageobj.cleanup()
    }
  }

  public componentWillUnmount(): void {
    if (this.state.page) {
      this.state.page.pageobj.cleanup()
    }
  }

  private async renderPage(): Promise<void> {
    // if (this.state.rendered) return;
    if (
      this.state.page === this.props.page &&
      this.state.bbwidth === this.props.bbwidth
    )
      return

    if (!this.canvas.current) return
    if (this.inrendering) return
    this.inrendering = true

    const canvas = this.canvas.current

    const page = this.props.page
    const bbwidth = this.props.bbwidth

    const viewport = page.pageobj.getViewport({
      scale: bbwidth / page.pageobj.getViewport({ scale: 1.0 }).width
    })

    canvas.height = viewport.height
    canvas.width = viewport.width

    const context = canvas.getContext('2d')
    if (!context) {
      console.error('Failed to acquire 2D canvas context for PDF page render')
      this.inrendering = false
      return
    }

    const renderContext = {
      canvasContext: context,
      viewport
    }
    context.clearRect(0, 0, canvas.width, canvas.height)

    // console.log("render page before ", page.pagenum);
    const renderTask = page.pageobj.render(renderContext)
    try {
      await renderTask.promise
      this.inrendering = false

      // this.setState({ page, bbwidth })
    } catch (error) {
      console.log('problem pdf page render', error)
      this.inrendering = false
    }
  }

  public render(): React.JSX.Element {
    const style: React.CSSProperties = {
      position: 'absolute',
      zIndex: this.props.zIndex,
      left: 0 + 'px',
      top:
        (this.props.page.from - this.props.ystart) * this.props.bbwidth + 'px',
      userSelect: 'none',
      pointerEvents: 'none'
    }

    return (
      <canvas
        ref={this.canvas}
        key={this.props.page.pagenum + 'cpage'}
        style={style}
      >
        {' '}
      </canvas>
    )
  }
}

export interface BackgroundPDFProps {
  url: string
  ystart: number
  yend: number
  bbwidth: number
  zIndex: number
  children?: React.ReactNode
}

interface BackgroundPDFState {
  url?: string
  pageinfo?: (BackgroundPDFPageInfo | undefined)[]
}

export class BackgroundPDF extends Component<
  BackgroundPDFProps,
  BackgroundPDFState
> {
  private pdf?: PDFDocumentProxy

  constructor(props: BackgroundPDFProps) {
    super(props)
    this.state = {}
  }

  private async loadPDF(): Promise<void> {
    if (this.props.url !== this.state.url) {
      try {
        // ok we have to load
        if (this.pdf) {
          this.pdf.destroy()
          delete this.pdf
        }
        const pdf = await pdfjs.getDocument(this.props.url).promise
        // console.log("pdf", pdf);
        if (pdf) this.pdf = pdf
        else {
          this.setState({ pageinfo: [], url: 'failed' })
          console.log('got no pdf document')
          return
        }
        // now we have the pdf, we have to get information about the available pages
        const pageprom: Promise<void>[] = []
        this.setState({ pageinfo: [], url: this.props.url })
        const ypos = (this.props.yend + this.props.ystart) * 0.5
        const pages = new Array(pdf.numPages)
          .fill(null)
          .map((el, index) => index + 1)
        pages.sort(
          (a, b) => Math.abs(a * 1.414 - ypos) - Math.abs(b * 1.414 - ypos)
        )
        for (const pagenum of pages) {
          const helpfunc = async (pn: number): Promise<void> => {
            try {
              const page = await pdf.getPage(pn)
              const dimen = page.getViewport({ scale: 2000 })

              this.setState((state, props) => {
                const newpageinfo: (BackgroundPDFPageInfo | undefined)[] = (
                  state.pageinfo ?? []
                ).map((el) => el)
                newpageinfo[pn - 1] = {
                  pagenum: pn,
                  pageobj: page,
                  height: dimen.height / dimen.width,
                  from: 0,
                  to: 0
                }
                // perfect now we can calculate from tos
                let curpos = 0
                for (let pidx = 0; pidx < newpageinfo.length; pidx++) {
                  const entry = newpageinfo[pidx]
                  if (entry) {
                    entry.from = curpos
                    curpos += entry.height
                    entry.to = curpos
                  } else {
                    curpos += 1.414 // assume A4 for empty
                  }
                }
                return { pageinfo: newpageinfo }
              })
            } catch (error) {
              console.log('Problem loading page ', pagenum, ':', error)
            }
          }
          pageprom.push(helpfunc(pagenum))
        }
        await Promise.all(pageprom)
      } catch (error) {
        console.log('loadPDF failed', error)
        this.setState({ url: 'failed' })
      }
    }
  }

  public componentDidMount(): void {
    this.loadPDF().catch((error) =>
      console.log('initial load pdf problem:', error)
    )
  }

  public componentDidUpdate(
    prevProps: BackgroundPDFProps,
    prevState: BackgroundPDFState
  ): void {
    if (this.props.url !== prevProps.url) {
      this.loadPDF().catch((error) => console.log('load pdf problem:', error))
    }
  }

  public componentWillUnmount(): void {
    if (this.pdf) {
      this.pdf.destroy()
      delete this.pdf
    }
  }

  public render(): React.JSX.Element {
    const pages = this.state.pageinfo

    let curpages: React.JSX.Element[] = []
    // console.log("background pdf render", pages);
    if (pages) {
      // console.log("pages",pages);
      // console.log("ystart, yend",this.props.ystart, this.props.yend );

      curpages = pages
        .filter(
          (el): el is BackgroundPDFPageInfo =>
            el !== undefined &&
            !(
              (el.from > this.props.yend && el.to > this.props.yend) ||
              (el.from < this.props.ystart && el.to < this.props.ystart)
            )
        )
        .map((el) => (
          <BackgroundPDFPage
            page={el}
            ystart={this.props.ystart}
            key={el.pagenum + 'page'}
            bbwidth={this.props.bbwidth}
            zIndex={this.props.zIndex}
          ></BackgroundPDFPage>
        ))
    }

    return <div>{curpages}</div>
  }
}
