import { useEffect, useState } from 'react'
import { Settings as SettingsIcon, AlertCircle } from 'lucide-react'
import { fetchConfig } from '../services/api'

export default function Settings() {
  const [config, setConfig] = useState<any>(null)
  const [error, setError] = useState('')
  useEffect(() => { fetchConfig().then(setConfig).catch(() => setError('Backend tidak terhubung.')) }, [])
  return <div className="page">
    <div className="page-heading"><div><span className="eyebrow">SYSTEM</span><h1>Konfigurasi</h1><p>Daftar metode yang benar-benar tersedia pada backend.</p></div></div>
    <div className="notice large"><AlertCircle size={19}/><div><strong>Mode multi-metode</strong><p>Pencarian dapat menjalankan satu pilihan atau seluruh kombinasi metode retrieval dan stemmer. Penambahan algoritma baru harus disertai implementasi dan pengujian, bukan hanya perubahan label.</p></div></div>
    {error && <div className="alert error">{error}</div>}
    {config && <>
      <section className="panel settings-panel"><div className="panel-heading"><div><h2><SettingsIcon size={18}/> Metode Information Retrieval</h2><p>Algoritma yang tersedia untuk pencarian.</p></div></div>
        {(config.retrieval_methods || []).map((item: any) => <div className="system-row" key={item.id}><span><strong>{item.name}</strong><br/>{item.description}</span><strong className="good">Tersedia</strong></div>)}
      </section>
      <section className="panel settings-panel"><div className="panel-heading"><div><h2>Algoritma stemming</h2><p>Pilihan pemrosesan kata sebelum retrieval.</p></div></div>
        {(config.stemmers || []).map((item: any) => <div className="system-row" key={item.id}><span><strong>{item.name}</strong><br/>{item.description}</span><strong className="good">Tersedia</strong></div>)}
      </section>
      <section className="panel settings-panel"><div className="panel-heading"><div><h2>Format dokumen</h2><p>Ekstensi yang didukung.</p></div></div>
        <div className="system-row"><span>Format</span><strong>{config.supported_extensions.join(', ')}</strong></div>
        <div className="system-row"><span>Jumlah kombinasi maksimum saat ini</span><strong>{config.retrieval_methods.length * config.stemmers.length}</strong></div>
      </section>
    </>}
  </div>
}
