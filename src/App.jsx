import React, { useEffect, useRef, useState } from 'react'
import * as pdfjsLib from 'pdfjs-dist'
import { createWorker } from 'tesseract.js'
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url
).toString()

export default function App() {
  const [file, setFile] = useState(null)
  const [pdf, setPdf] = useState(null)
  const [pageCount, setPageCount] = useState(0)
  const [pageNum, setPageNum] = useState(1)
  const [status, setStatus] = useState('Pilih PDF untuk memulai.')
  const [progress, setProgress] = useState(0)
  const [results, setResults] = useState({})
  const [busy, setBusy] = useState(false)
  const canvasRef = useRef(null)
  const workerRef = useRef(null)

  useEffect(() => () => { workerRef.current?.terminate() }, [])

  async function loadPdf(selected) {
    if (!selected) return
    if (selected.type !== 'application/pdf' && !selected.name.toLowerCase().endsWith('.pdf')) {
      setStatus('File harus berformat PDF.'); return
    }
    setBusy(true); setStatus('Membuka PDF…'); setResults({}); setProgress(0)
    try {
      const bytes = await selected.arrayBuffer()
      const doc = await pdfjsLib.getDocument({ data: bytes }).promise
      setFile(selected); setPdf(doc); setPageCount(doc.numPages); setPageNum(1)
      setStatus(`PDF berhasil dibuka: ${doc.numPages} halaman.`)
    } catch (e) { setStatus('Gagal membuka PDF: ' + e.message) }
    finally { setBusy(false) }
  }

  useEffect(() => {
    let cancelled = false
    async function render() {
      if (!pdf || !canvasRef.current) return
      const page = await pdf.getPage(pageNum)
      if (cancelled) return
      const viewport = page.getViewport({ scale: 1.35 })
      const canvas = canvasRef.current
      canvas.width = viewport.width; canvas.height = viewport.height
      await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise
    }
    render().catch(e => setStatus('Gagal menampilkan halaman: ' + e.message))
    return () => { cancelled = true }
  }, [pdf, pageNum])

  async function getWorker() {
    if (!workerRef.current) {
      setStatus('Menyiapkan mesin OCR bahasa Inggris…')
      workerRef.current = await createWorker('eng', 1, {
        logger: m => {
          if (m.status === 'recognizing text') setProgress(Math.round((m.progress || 0) * 100))
        }
      })
      await workerRef.current.setParameters({
        preserve_interword_spaces: '1',
        tessedit_pageseg_mode: '6'
      })
    }
    return workerRef.current
  }

  function saveOcrPage(data, canvas) {
    return {
      text: data.text.trim(),
      words: (data.words || []).filter(w => w.text?.trim()).map(w => ({
        text: w.text.trim(), x0: w.bbox.x0, y0: w.bbox.y0,
        x1: w.bbox.x1, y1: w.bbox.y1
      })),
      canvasWidth: canvas.width, canvasHeight: canvas.height
    }
  }

  async function runOcrCurrent() {
    if (!pdf || busy) return
    setBusy(true); setProgress(0)
    try {
      const worker = await getWorker()
      const canvas = canvasRef.current
      const { data } = await worker.recognize(canvas)
      setResults(prev => ({ ...prev, [pageNum]: saveOcrPage(data, canvas) }))
      setStatus(`OCR halaman ${pageNum} selesai.`)
    } catch (e) { setStatus('OCR gagal: ' + e.message) }
    finally { setBusy(false) }
  }

  async function runOcrAll() {
    if (!pdf || busy) return
    setBusy(true); setProgress(0)
    try {
      const worker = await getWorker()
      const output = {}
      for (let n = 1; n <= pdf.numPages; n++) {
        setStatus(`Memproses halaman ${n} dari ${pdf.numPages}…`)
        const page = await pdf.getPage(n)
        const viewport = page.getViewport({ scale: 1.7 })
        const canvas = document.createElement('canvas')
        canvas.width = viewport.width; canvas.height = viewport.height
        await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise
        const { data } = await worker.recognize(canvas)
        output[n] = saveOcrPage(data, canvas)
        setResults({ ...output })
        setProgress(Math.round(n / pdf.numPages * 100))
        canvas.width = 0; canvas.height = 0
      }
      setStatus('OCR seluruh halaman selesai.')
    } catch (e) { setStatus('OCR berhenti: ' + e.message) }
    finally { setBusy(false) }
  }

  function triggerDownload(blob, name) {
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url; a.download = name; a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  function downloadText() {
    const text = Object.keys(results).sort((a,b) => Number(a)-Number(b))
      .map(n => `HALAMAN ${n}\n\n${results[n]?.text || ''}`)
      .join('\n\n------------------------------\n\n')
    triggerDownload(new Blob([text], { type: 'text/plain;charset=utf-8' }),
      (file?.name || 'chess-pdf').replace(/\.pdf$/i, '') + '-ocr.txt')
  }

  async function downloadSearchablePdf() {
    if (!file || !Object.keys(results).length || busy) return
    setBusy(true); setStatus('Membuat PDF searchable…')
    try {
      const original = await file.arrayBuffer()
      const outputPdf = await PDFDocument.load(original)
      const font = await outputPdf.embedFont(StandardFonts.Helvetica)
      const outputPages = outputPdf.getPages()
      let wordCount = 0

      for (const [pageString, result] of Object.entries(results)) {
        const page = outputPages[Number(pageString) - 1]
        if (!page || !result.words?.length) continue
        const { width, height } = page.getSize()
        const scaleX = width / result.canvasWidth
        const scaleY = height / result.canvasHeight

        for (const word of result.words) {
          const safeText = word.text.replace(/[^\x20-\x7E]/g, '')
          if (!safeText) continue
          const wordHeight = (word.y1 - word.y0) * scaleY
          const fontSize = Math.max(4, Math.min(28, wordHeight * 0.82))
          try {
            page.drawText(safeText, {
              x: word.x0 * scaleX,
              y: height - word.y1 * scaleY,
              size: fontSize,
              font,
              color: rgb(0, 0, 0),
              opacity: 0
            })
            wordCount++
          } catch { /* Skip unsupported OCR tokens */ }
        }
      }

      if (!wordCount) throw new Error('Tidak ada kata OCR yang dapat diekspor. Jalankan OCR terlebih dahulu.')
      const pdfBytes = await outputPdf.save()
      triggerDownload(new Blob([pdfBytes], { type: 'application/pdf' }),
        (file.name || 'chess-pdf').replace(/\.pdf$/i, '') + '-searchable.pdf')
      setStatus(`PDF searchable selesai. ${wordCount} kata ditambahkan pada halaman yang sudah di-OCR.`)
    } catch (e) { setStatus('Gagal membuat PDF: ' + e.message) }
    finally { setBusy(false) }
  }

  const completed = Object.keys(results).length
  return <main className="app">
    <header><div className="mark">♞</div><div><h1>Chess PDF OCR</h1><p>OCR untuk buku dan dokumen catur</p></div></header>
    <section className="panel">
      <label className="upload">Pilih PDF<input type="file" accept="application/pdf,.pdf" onChange={e => loadPdf(e.target.files?.[0])}/></label>
      <span className="filename">{file ? file.name : 'Belum ada file dipilih'}</span>
      <p className="status">{status}</p>
      {busy && <div className="progress"><div style={{width: `${progress}%`}} /></div>}
      {busy && <small>{progress}%</small>}
    </section>
    {pdf && <>
      <section className="toolbar">
        <button disabled={busy || pageNum <= 1} onClick={() => setPageNum(p => p-1)}>Sebelumnya</button>
        <span>Halaman {pageNum} / {pageCount}</span>
        <button disabled={busy || pageNum >= pageCount} onClick={() => setPageNum(p => p+1)}>Berikutnya</button>
      </section>
      <section className="viewer"><canvas ref={canvasRef}/></section>
      <section className="actions">
        <button disabled={busy} onClick={runOcrCurrent}>OCR halaman ini</button>
        <button className="primary" disabled={busy} onClick={runOcrAll}>OCR seluruh PDF</button>
      </section>
      <section className="panel">
        <div className="resultHead"><h2>Hasil OCR</h2><span>{completed} / {pageCount} halaman</span></div>
        <textarea readOnly value={results[pageNum]?.text || ''} placeholder="Hasil OCR halaman terpilih akan muncul di sini."/>
        <div className="exports">
          <button disabled={!completed || busy} onClick={downloadText}>Unduh TXT</button>
          <button className="primary" disabled={!completed || busy} onClick={downloadSearchablePdf}>Unduh PDF Searchable</button>
        </div>
        <p className="hint">PDF Searchable mempertahankan tampilan halaman asli dan menambahkan teks OCR transparan pada halaman yang sudah diproses.</p>
      </section>
    </>}
    <footer>Versi 0.2 · OCR berjalan di browser · Bahasa OCR saat ini: Inggris</footer>
  </main>
}