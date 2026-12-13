import { useEffect, useState } from 'react'
import { Files, FileText, HardDrive, ArrowUpRight, Search, Workflow } from 'lucide-react'
import { Link } from 'react-router-dom'
import { fetchDocuments, fetchHealth, fetchConfig } from '../services/api'

export default function Dashboard() {
  const [total, setTotal] = useState(0)
  const [health, setHealth] = useState('Memeriksa...')
  const [method, setMethod] = useState('...')
  const [stemmer, setStemmer] = useState('...')

  useEffect(() => {
    fetchDocuments().then(d => setTotal(d.total)).catch(() => setHealth('Backend tidak terhubung'))
    fetchHealth().then(() => setHealth('Terhubung')).catch(() => setHealth('Backend tidak terhubung'))
    fetchConfig().then(c => { setMethod(c.retrieval_method.toUpperCase()); setStemmer(c.stemmer_backend) }).catch(() => {})
  }, [])

  return <div className="page">
    <div className="page-heading">
      <div><span className="eyebrow">OVERVIEW</span><h1>Dashboard</h1><p>Ringkasan koleksi dokumen dan status sistem.</p></div>
      <Link className="button primary" to="/documents"><Files size={17}/> Kelola dokumen</Link>
    </div>
    <div className="stat-grid">
      <div className="stat-card"><div className="stat-icon purple"><Files/></div><span>Total dokumen</span><strong>{total}</strong><small>File tersimpan lokal</small></div>
      <div className="stat-card"><div className="stat-icon blue"><HardDrive/></div><span>Penyimpanan</span><strong>Local</strong><small>Persisten di folder backend</small></div>
      <div className="stat-card"><div className="stat-icon green"><FileText/></div><span>Format didukung</span><strong>4</strong><small>PDF, DOC, DOCX, TXT</small></div>
      <div className="stat-card"><div className="stat-icon amber"><Workflow/></div><span>Pipeline</span><strong>Ready</strong><small>Preprocessing dasar aktif</small></div>
    </div>
    <div className="content-grid">
      <section className="panel">
        <div className="panel-heading"><div><h2>Mulai bekerja</h2><p>Pilih aktivitas yang ingin dilakukan.</p></div></div>
        <div className="action-list">
          <Link to="/documents" className="action-row"><div className="action-icon"><Files/></div><div><strong>Manajemen dokumen</strong><span>Upload, preview, dan hapus dokumen.</span></div><ArrowUpRight/></Link>
          <Link to="/preprocessing" className="action-row"><div className="action-icon"><Workflow/></div><div><strong>Preprocessing</strong><span>Lihat tahapan tokenisasi, filtering, dan stemming.</span></div><ArrowUpRight/></Link>
          <Link to="/search" className="action-row"><div className="action-icon"><Search/></div><div><strong>Pencarian dokumen</strong><span>Uji query dan lihat ranking dokumen.</span></div><ArrowUpRight/></Link>
        </div>
      </section>
      <section className="panel system-panel">
        <div className="panel-heading"><div><h2>Status sistem</h2><p>Konfigurasi baseline saat ini.</p></div></div>
        <div className="system-row"><span>Backend API</span><strong className={health === 'Terhubung' ? 'good' : 'muted'}>{health}</strong></div>
        <div className="system-row"><span>Metode retrieval</span><strong>{method}</strong></div>
        <div className="system-row"><span>Stemmer</span><strong>{stemmer}</strong></div>
        <div className="notice"><strong>Metode masih sementara</strong><p>BM25 dan Sastrawi hanya pilihan awal. Keduanya dapat diganti melalui konfigurasi backend setelah keputusan kelompok ditetapkan.</p></div>
      </section>
    </div>
  </div>
}
