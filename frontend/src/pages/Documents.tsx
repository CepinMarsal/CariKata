import { ChangeEvent, useEffect, useState } from 'react'
import { FileUp, FileText, Trash2, Eye, RefreshCw, X, File } from 'lucide-react'
import { deleteDocument, DocumentItem, fetchContent, fetchDocuments, uploadDocuments } from '../services/api'

function sizeLabel(bytes: number) {
  return bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / 1024 / 1024).toFixed(2)} MB`
}

export default function Documents() {
  const [docs, setDocs] = useState<DocumentItem[]>([])
  const [selected, setSelected] = useState<string | null>(null)
  const [preview, setPreview] = useState<any>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  async function refresh() {
    try { const data = await fetchDocuments(); setDocs(data.items); setError('') }
    catch { setError('Tidak dapat menghubungi backend. Pastikan FastAPI berjalan di port 8000.') }
  }
  useEffect(() => { void refresh() }, [])

  async function handleUpload(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files || [])
    if (!files.length) return
    setBusy(true); setMessage(''); setError('')
    try {
      const result = await uploadDocuments(files)
      setMessage(`${result.saved.length} dokumen berhasil disimpan.`)
      if (result.errors.length) setError(result.errors.map(e => `${e.filename}: ${e.error}`).join(' | '))
      await refresh()
    } catch (e: any) { setError(e.response?.data?.detail || 'Upload gagal.') }
    finally { setBusy(false); event.target.value = '' }
  }

  async function openPreview(filename: string) {
    setSelected(filename); setPreview(null); setError('')
    try { setPreview(await fetchContent(filename)) }
    catch (e: any) { setError(e.response?.data?.detail || 'Gagal membaca dokumen.') }
  }

  async function remove(filename: string) {
    if (!window.confirm(`Hapus ${filename}? File lokal akan ikut dihapus.`)) return
    try {
      await deleteDocument(filename)
      if (selected === filename) { setSelected(null); setPreview(null) }
      setMessage('Dokumen berhasil dihapus.')
      await refresh()
    } catch (e: any) { setError(e.response?.data?.detail || 'Gagal menghapus dokumen.') }
  }

  return <div className="page">
    <div className="page-heading"><div><span className="eyebrow">COLLECTION</span><h1>Manajemen Dokumen</h1><p>Kelola koleksi file yang menjadi sumber pencarian.</p></div><button className="button ghost" onClick={() => void refresh()}><RefreshCw size={16}/> Refresh</button></div>
    <section className="upload-card">
      <div className="upload-symbol"><FileUp size={25}/></div>
      <div className="upload-copy"><h2>Upload dokumen</h2><p>Format PDF, DOC, DOCX, atau TXT. Maksimal 25 MB per file.</p></div>
      <label className={`button primary ${busy ? 'disabled' : ''}`}><FileUp size={17}/>{busy ? 'Mengunggah...' : 'Pilih file'}<input type="file" multiple accept=".pdf,.doc,.docx,.txt" onChange={handleUpload} disabled={busy}/></label>
    </section>
    {message && <div className="alert success">{message}</div>}
    {error && <div className="alert error">{error}</div>}
    <section className="panel table-panel">
      <div className="panel-heading"><div><h2>Daftar dokumen <span className="count">{docs.length}</span></h2><p>File tersimpan di backend/data/documents.</p></div></div>
      {docs.length === 0 ? <div className="empty-state"><FileText size={34}/><strong>Belum ada dokumen</strong><span>Upload dokumen pertama untuk memulai.</span></div> :
        <div className="table-wrap"><table><thead><tr><th>Nama dokumen</th><th>Format</th><th>Ukuran</th><th>Aksi</th></tr></thead><tbody>
          {docs.map(doc => <tr key={doc.filename}><td><div className="file-name"><div className="file-icon"><File size={17}/></div><span>{doc.filename}</span></div></td><td><span className="file-tag">{doc.extension.toUpperCase().replace('.', '')}</span></td><td>{sizeLabel(doc.size_bytes)}</td><td><div className="row-actions"><button title="Preview" className="icon-button" onClick={() => void openPreview(doc.filename)}><Eye size={17}/></button><button title="Hapus" className="icon-button danger" onClick={() => void remove(doc.filename)}><Trash2 size={17}/></button></div></td></tr>)}
        </tbody></table></div>}
    </section>
    {selected && <section className="panel preview-panel"><div className="panel-heading"><div><h2>Preview dokumen</h2><p>{selected}</p></div><button className="icon-button" onClick={() => {setSelected(null); setPreview(null)}}><X/></button></div>
      {preview ? <><div className="preview-stats"><span>{preview.word_count} kata</span><span>{preview.char_count} karakter</span><span>{preview.extension}</span></div><pre className="document-preview">{preview.text || 'Tidak ditemukan teks. PDF hasil scan memerlukan OCR.'}</pre></> : <p>Memuat isi dokumen...</p>}
    </section>}
  </div>
}
