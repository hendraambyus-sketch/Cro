import React, { useEffect, useRef, useState } from 'react'
import * as pdfjsLib from 'pdfjs-dist'
import { createWorker } from 'tesseract.js'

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
      setStatus('File harus berformat PDF.')
      return
    }
    setBusy(true); setStatus('Membuka PDF…'); setResults({}); setProgress(0)
    try {
      const bytes = await selected.arrayBuffer()
      const doc = await pdfjsLib.getDocument({ data: bytes }).promise
      setFile(selected); setPdf(doc); setPageCount(doc.numPages); setPageNum(1)
      setStatus(`PDF berhasil dibuka: ${doc.numPages} halaman.`)
    } catch (e) {
      setStatus('Gagal membuka PDF: ' + e.message)
    } finally { setBusy(false) }
  }

  useEffect(() => {
    let cancelled = false
    async function render() {
      if (!pdf || !canvasRef.current) return
      const page = await pdf.getPage(pageNum)
      if (cancelled) return
      const viewport = page.getViewport({ scale: 1.35 })
      const canvas = canvasRef.current
      const context = canvas.getContext('2d')
      canvas.width = viewport.width; canvas.height = viewport.height
      await page.render({ canvasContext: context, viewport }).promise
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
      // Chess-specific character hints are added in a later iteration.
      await workerRef.current.setParameters({
        preserve_interword_spaces: '1',
        tessedit_pageseg_mode: '6'
      })
    }
    return workerRef.current
  }

  async function runOcrCurrent() {
    if (!pdf || busy) return
    setBusy(true); setProgress(0)
    try {
      const worker = await getWorker()
      const canvas = canvasRef.current
      const { data } = await worker.recognize(canvas)
      setResults(prev => ({ ...prev, [pageNum]: data.text.trim() }))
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
        output[n] = data.text.trim()
        setResults({ ...output })
        setProgress(Math.round(n / pdf.numPages * 100))
        canvas.width = 0; canvas.height = 0
      }
      setStatus('OCR seluruh halaman selesai.')
    } catch (e) { setStatus('OCR berhenti: ' + e.message) }
    finally { setBusy(false) }
  }

  function downloadText() {
    const text = Object.keys(results).sort((a,b) => Number(a)-Number(b))
      .map(n => `HALAMAN ${n}\n\n${results[n] || ''}`).join('\n\n------------------------------\n\n')
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a'); a.href = url
    a.download = (file?.name || 'chess-pdf').replace(/\.pdf$/i, '') + '-ocr.txt'
    a.click(); URL.revokeObjectURL(url)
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
        <textarea readOnly value={results[pageNum] || ''} placeholder="Hasil OCR halaman terpilih akan muncul di sini."/>
        <button disabled={!completed || busy} onClick={downloadText}>Unduh hasil sebagai TXT</button>
      </section>
    </>}
    <footer>Versi awal · OCR berjalan di browser · Bahasa OCR saat ini: Inggris</footer>
  </main>
}