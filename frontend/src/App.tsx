import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

const API = 'http://127.0.0.1:8000/api';
const ALLOWED_EXTENSIONS = ['.pdf', '.docx', '.txt'];
const MAX_FILE_SIZE_BYTES = 15 * 1024 * 1024;

type Doc = {
  id: number;
  filename: string;
  word_count: number;
  size_bytes: number;
  created_at?: string;
};

type TermDetail = {
  term: string;
  tf_document: number;
  cf_collection: number;
  collection_probability: number | null;
  probability: number | null;
  log_probability: number | null;
  status: string;
  document_length: number;
  collection_length: number;
  mu: number;
};

type SearchResult = {
  id: number;
  filename: string;
  score: number;
  word_count: number;
  document_length: number;
  matched_terms: string[];
  term_details: TermDetail[];
};

type QueryPreprocessing = {
  case_folding: string;
  tokens: string[];
  filtered_tokens: string[];
  stemmed_tokens: string[];
  token_count: number;
  filtered_count: number;
  root_word_total: number;
  removed_tokens: { token: string; reason: string }[];
};

type SearchMeta = {
  query: string;
  processed_query: string[];
  query_preprocessing?: QueryPreprocessing;
  mu?: number;
  collection_length?: number;
  method?: string;
  term_status?: { term: string; status: string }[];
};

type Analysis = {
  id: number;
  filename: string;
  raw_text: string;
  case_folding: string;
  tokens: string[];
  filtered_tokens: string[];
  stemmed_tokens: string[];
  root_word_counts: Record<string, number>;
  token_count: number;
  filtered_count: number;
  root_word_total: number;
  removed_tokens: { token: string; reason: string }[];
  unique_root_words: number;
};

type StemStep = {
  original: string;
  stemmed: string;
  changed: boolean;
  note: string;
};

type Page = 'search' | 'docs' | 'analysis';
type NoticeTone = 'info' | 'success' | 'warning' | 'error';
type Notice = { text: string; tone: NoticeTone };

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function getExtension(filename: string): string {
  const parts = filename.split('.');
  return parts.length > 1 ? parts.pop()!.toLowerCase() : '';
}

function downloadData(filename: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a'); link.href = url; link.download = filename; link.click(); URL.revokeObjectURL(url);
}

function exportRows(rows: Record<string, unknown>[], format: 'csv' | 'json', filename: string) {
  if (format === 'json') return downloadData(`${filename}.json`, JSON.stringify(rows, null, 2), 'application/json');
  const keys = Array.from(new Set(rows.flatMap((row) => Object.keys(row))));
  const csv = [keys, ...rows.map((row) => keys.map((key) => row[key] ?? ''))]
    .map((row) => row.map((value) => `"${String(value).replace(/"/g, '""')}"`).join(',')).join('\r\n');
  downloadData(`${filename}.csv`, csv, 'text/csv;charset=utf-8');
}

function describeEcsTransition(original: string, stemmed: string): string {
  if (original === stemmed) {
    return 'Sudah kata dasar / tidak berubah';
  }
  const suffixes = ['lah', 'kah', 'tah', 'pun', 'ku', 'mu', 'nya', 'kan', 'an', 'i'];
  const prefixes = ['meng', 'meny', 'men', 'mem', 'me', 'peng', 'peny', 'pen', 'pem', 'pe', 'ber', 'ter', 'di', 'ke', 'se', 'te'];

  const removedSuffix = suffixes.find((s) => original.endsWith(s) && !stemmed.endsWith(s));
  const removedPrefix = prefixes.find((p) => original.startsWith(p) && !stemmed.startsWith(p));

  const notes: string[] = [];
  if (removedSuffix) notes.push(`hapus akhiran/partikel -${removedSuffix}`);
  if (removedPrefix) notes.push(`hapus awalan ${removedPrefix}-`);
  if (notes.length === 0) notes.push('pemotongan imbuhan ECS');
  return notes.join(' + ');
}

function buildStemSteps(filtered: string[], stemmed: string[]): StemStep[] {
  const len = Math.min(filtered.length, stemmed.length);
  const steps: StemStep[] = [];
  for (let i = 0; i < len; i += 1) {
    const original = filtered[i];
    const root = stemmed[i];
    steps.push({
      original,
      stemmed: root,
      changed: original !== root,
      note: describeEcsTransition(original, root),
    });
  }
  return steps;
}

function WindowDots() {
  return (
    <div className="window-chrome" aria-hidden="true">
      <div className="window-dots">
        <span />
        <span />
        <span />
      </div>
      <span className="window-chrome-label">CariKata.app</span>
    </div>
  );
}

/**
 * Word / Google Docs Insert-Equation style stacked mathematical formulas
 * for Dirichlet Language Model retrieval scoring.
 */
function DirichletEquationBlock({ mu = 1500, collectionLength }: { mu?: number; collectionLength?: number }) {
  return (
    <div className="equation-sheet" aria-label="Rumus Language Model Dirichlet Smoothing">
      <div className="equation-header">
        <span>Persamaan Matematis (Dirichlet Language Model)</span>
        <span className="equation-tag">
          μ = {mu}
          {typeof collectionLength === 'number' ? ` · |C| = ${collectionLength}` : ''}
        </span>
      </div>

      <div className="equation-grid">
        <div className="equation-card">
          <div className="equation-caption">1. Probabilitas Term di Dokumen</div>
          <div className="eq-display" role="math" aria-label="P(w|D) sama dengan tf(w,D) ditambah mu kali P(w|C) dibagi panjang D ditambah mu">
            <span className="eq-var">P</span>
            <span className="eq-op">(</span>
            <span className="eq-var">w</span>
            <span className="eq-op">∣</span>
            <span className="eq-var">D</span>
            <span className="eq-op">)</span>
            <span className="eq-eq">=</span>
            <span className="eq-frac">
              <span className="eq-num">
                <span className="eq-fn">tf</span>
                <span className="eq-op">(</span>
                <span className="eq-var">w</span>
                <span className="eq-op">,</span>
                <span className="eq-var">D</span>
                <span className="eq-op">)</span>
                <span className="eq-op">+</span>
                <span className="eq-var">μ</span>
                <span className="eq-op">⋅</span>
                <span className="eq-var">P</span>
                <span className="eq-op">(</span>
                <span className="eq-var">w</span>
                <span className="eq-op">∣</span>
                <span className="eq-var">C</span>
                <span className="eq-op">)</span>
              </span>
              <span className="eq-den">
                <span className="eq-op">|</span>
                <span className="eq-var">D</span>
                <span className="eq-op">|</span>
                <span className="eq-op">+</span>
                <span className="eq-var">μ</span>
              </span>
            </span>
          </div>
        </div>

        <div className="equation-card">
          <div className="equation-caption">2. Probabilitas Koleksi &amp; Log-Score</div>
          <div className="eq-display-stack">
            <div className="eq-display" role="math" aria-label="P(w|C) sama dengan cf(w,C) dibagi panjang C">
              <span className="eq-var">P</span>
              <span className="eq-op">(</span>
              <span className="eq-var">w</span>
              <span className="eq-op">∣</span>
              <span className="eq-var">C</span>
              <span className="eq-op">)</span>
              <span className="eq-eq">=</span>
              <span className="eq-frac">
                <span className="eq-num">
                  <span className="eq-fn">cf</span>
                  <span className="eq-op">(</span>
                  <span className="eq-var">w</span>
                  <span className="eq-op">,</span>
                  <span className="eq-var">C</span>
                  <span className="eq-op">)</span>
                </span>
                <span className="eq-den">
                  <span className="eq-op">|</span>
                  <span className="eq-var">C</span>
                  <span className="eq-op">|</span>
                </span>
              </span>
            </div>

            <div className="eq-display" role="math" aria-label="Log-score(Q,D) sama dengan sigma w anggota Q dari ln P(w|D)">
              <span className="eq-fn">Log-Score</span>
              <span className="eq-op">(</span>
              <span className="eq-var">Q</span>
              <span className="eq-op">,</span>
              <span className="eq-var">D</span>
              <span className="eq-op">)</span>
              <span className="eq-eq">=</span>
              <span className="eq-sum-wrap">
                <span className="eq-sum">∑</span>
                <span className="eq-sum-sub">
                  <span className="eq-var">w</span> ∈ <span className="eq-var">Q</span>
                </span>
              </span>
              <span className="eq-fn">ln</span>
              <span className="eq-paren">(</span>
              <span className="eq-frac">
                <span className="eq-num">
                  <span className="eq-fn">tf</span>
                  <span className="eq-op">(</span>
                  <span className="eq-var">w</span>
                  <span className="eq-op">,</span>
                  <span className="eq-var">D</span>
                  <span className="eq-op">)</span>
                  <span className="eq-op">+</span>
                  <span className="eq-var">μ</span>
                  <span className="eq-op">⋅</span>
                  <span className="eq-var">P</span>
                  <span className="eq-op">(</span>
                  <span className="eq-var">w</span>
                  <span className="eq-op">∣</span>
                  <span className="eq-var">C</span>
                  <span className="eq-op">)</span>
                </span>
                <span className="eq-den">
                  <span className="eq-op">|</span>
                  <span className="eq-var">D</span>
                  <span className="eq-op">|</span>
                  <span className="eq-op">+</span>
                  <span className="eq-var">μ</span>
                </span>
              </span>
              <span className="eq-paren">)</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function IconSearch() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="11" cy="11" r="8" />
      <path d="m21 21-4.3-4.3" />
    </svg>
  );
}

function IconFolder() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <path d="M14 2v6h6" />
      <path d="M16 13H8" />
      <path d="M16 17H8" />
    </svg>
  );
}

function IconAnalyze() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 3v18h18" />
      <path d="m19 9-5 5-4-4-3 3" />
    </svg>
  );
}

function IconUpload() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="17 8 12 3 7 8" />
      <line x1="12" y1="3" x2="12" y2="15" />
    </svg>
  );
}

function IconMenu() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <line x1="4" y1="6" x2="20" y2="6" />
      <line x1="4" y1="12" x2="20" y2="12" />
      <line x1="4" y1="18" x2="20" y2="18" />
    </svg>
  );
}

function IconClose() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  );
}

function IconChevron({ open }: { open: boolean }) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={{ transform: open ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.16s ease' }}
    >
      <polyline points="6 9 12 15 18 9" />
    </svg>
  );
}

export default function App() {
  const [docs, setDocs] = useState<Doc[]>([]);
  const [backendOnline, setBackendOnline] = useState<boolean | null>(null);
  const [page, setPage] = useState<Page>('search');
  const [menuOpen, setMenuOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);

  // Search state
  const [query, setQuery] = useState('');
  const [muInput, setMuInput] = useState('1500');
  const [hasSearched, setHasSearched] = useState(false);
  const [results, setResults] = useState<SearchResult[]>([]);
  const [searchMeta, setSearchMeta] = useState<SearchMeta | null>(null);
  const [expandedResults, setExpandedResults] = useState<Record<number, boolean>>({});
  const [showQueryStemming, setShowQueryStemming] = useState(true);

  // Document list state
  const [docFilter, setDocFilter] = useState('');
  const [dragging, setDragging] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Doc | null>(null);

  // Analysis state
  const [selectedDocId, setSelectedDocId] = useState<number | null>(null);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [rootFilter, setRootFilter] = useState('');
  const [onlyChangedStems, setOnlyChangedStems] = useState(false);
  const [showAllTokens, setShowAllTokens] = useState(false);
  const [showAllFiltered, setShowAllFiltered] = useState(false);
  const [showAllStemmed, setShowAllStemmed] = useState(false);
  const [preview, setPreview] = useState<{ filename: string; text: string } | null>(null);

  const navWrapRef = useRef<HTMLDivElement | null>(null);
  const dragDepthRef = useRef(0);

  const loadDocuments = useCallback(async () => {
    try {
      const [healthRes, docsRes] = await Promise.all([
        fetch(`${API}/health`),
        fetch(`${API}/documents`),
      ]);
      setBackendOnline(healthRes.ok);
      if (docsRes.ok) {
        const data: Doc[] = await docsRes.json();
        setDocs(data);
      }
    } catch {
      setBackendOnline(false);
      setNotice({
        tone: 'error',
        text: 'Backend belum terhubung. Pastikan server FastAPI berjalan di http://127.0.0.1:8000 lalu klik Muat Ulang.',
      });
    }
  }, []);

  useEffect(() => {
    loadDocuments();
  }, [loadDocuments]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (deleteTarget && !busy) setDeleteTarget(null);
        if (menuOpen) setMenuOpen(false);
      }
    };
    const onMouseDown = (e: MouseEvent) => {
      if (menuOpen && navWrapRef.current && !navWrapRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('mousedown', onMouseDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mousedown', onMouseDown);
    };
  }, [deleteTarget, menuOpen, busy]);

  async function processUploads(fileList: FileList | File[]) {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    const validFiles: File[] = [];
    const rejectedNames: string[] = [];

    for (const file of files) {
      const ext = '.' + getExtension(file.name);
      if (!ALLOWED_EXTENSIONS.includes(ext)) {
        rejectedNames.push(`${file.name} (format bukan PDF/DOCX/TXT)`);
        continue;
      }
      if (file.size === 0 || file.size > MAX_FILE_SIZE_BYTES) {
        rejectedNames.push(`${file.name} (kosong atau > 15 MB)`);
        continue;
      }
      validFiles.push(file);
    }

    if (validFiles.length === 0) {
      setNotice({
        tone: 'warning',
        text: `Tidak ada file valid untuk diunggah: ${rejectedNames.join(', ')}.`,
      });
      return;
    }

    setBusy(true);
    let successCount = 0;
    const failedMessages: string[] = [...rejectedNames];

    try {
      for (let i = 0; i < validFiles.length; i += 1) {
        const file = validFiles[i];
        setUploadProgress(`Mengunggah ${i + 1} dari ${validFiles.length}: ${file.name}`);

        const body = new FormData();
        const relativePath = (file as File & { webkitRelativePath?: string }).webkitRelativePath;
        body.append('file', file, relativePath || file.name);
        if (relativePath) body.append('relative_path', relativePath);

        try {
          const r = await fetch(`${API}/documents`, { method: 'POST', body });
          const d = await r.json().catch(() => ({}));
          if (!r.ok) {
            failedMessages.push(`${file.name} (${d.detail || 'gagal diproses'})`);
          } else {
            successCount += 1;
          }
        } catch {
          failedMessages.push(`${file.name} (gagal terhubung ke server)`);
        }
      }

      await loadDocuments();

      if (successCount > 0 && failedMessages.length === 0) {
        setNotice({
          tone: 'success',
          text:
            successCount === 1
              ? `1 dokumen ("${validFiles[0].name}") berhasil ditambahkan ke koleksi.`
              : `${successCount} dokumen berhasil ditambahkan ke koleksi.`,
        });
      } else if (successCount > 0 && failedMessages.length > 0) {
        setNotice({
          tone: 'warning',
          text: `${successCount} dokumen berhasil diunggah, ${failedMessages.length} gagal: ${failedMessages.join('; ')}.`,
        });
      } else {
        setNotice({
          tone: 'error',
          text: `Semua file gagal diunggah: ${failedMessages.join('; ')}.`,
        });
      }
    } finally {
      setUploadProgress(null);
      setBusy(false);
    }
  }

  async function handleFileInput(e: React.ChangeEvent<HTMLInputElement>) {
    const files = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    if (files.length > 0) {
      await processUploads(files);
    }
  }

  function handleDragEnter(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current += 1;
    setDragging(true);
  }

  function handleDragOver(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    e.stopPropagation();
    if (!dragging) setDragging(true);
  }

  function handleDragLeave(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setDragging(false);
    }
  }

  async function handleDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = 0;
    setDragging(false);
    if (busy) return;

    const files = e.dataTransfer?.files ? Array.from(e.dataTransfer.files) : [];
    if (files.length > 0) {
      await processUploads(files);
    }
  }

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) {
      setNotice({
        tone: 'warning',
        text: 'Masukkan minimal satu kata kunci untuk memulai pencarian.',
      });
      return;
    }
    const mu = Number(muInput);
    if (!Number.isFinite(mu) || mu <= 0) {
      setNotice({ tone: 'warning', text: 'μ harus berupa angka positif.' });
      return;
    }

    setBusy(true);
    setNotice(null);
    try {
      const r = await fetch(`${API}/search`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: trimmed, limit: 50, mu }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.detail || 'Pencarian gagal diproses.');

      setHasSearched(true);
      setResults(d.results || []);
      setExpandedResults({});
      setSearchMeta({
        query: d.query || trimmed,
        processed_query: d.processed_query || [],
        query_preprocessing: d.query_preprocessing,
        mu: d.mu,
        collection_length: d.collection_length,
        method: d.method,
        term_status: d.term_status || [],
      });

      if (d.message) {
        setNotice({ tone: 'info', text: d.message });
      }
    } catch (err) {
      setNotice({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Pencarian gagal. Periksa koneksi backend.',
      });
    } finally {
      setBusy(false);
    }
  }

  async function openDocumentPreview(doc: Doc) {
    setBusy(true);
    setNotice(null);
    try {
      const response = await fetch(`${API}/documents/${doc.id}/preview`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || 'Isi dokumen gagal dimuat.');
      setPreview(data);
    } catch (err) {
      setNotice({ tone: 'error', text: err instanceof Error ? err.message : 'Isi dokumen gagal dimuat.' });
    } finally {
      setBusy(false);
    }
  }

  async function openAnalysis(docId: number) {
    setBusy(true);
    setNotice(null);
    setMenuOpen(false);
    try {
      const r = await fetch(`${API}/documents/${docId}/analysis`);
      const d = await r.json();
      if (!r.ok) throw new Error(d.detail || 'Analisis dokumen gagal dimuat.');
      setAnalysis(d);
      setSelectedDocId(docId);
      setRootFilter('');
      setOnlyChangedStems(false);
      setShowAllTokens(false);
      setShowAllFiltered(false);
      setShowAllStemmed(false);
      setPage('analysis');
    } catch (err) {
      setNotice({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Analisis dokumen gagal.',
      });
    } finally {
      setBusy(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setBusy(true);
    try {
      const r = await fetch(`${API}/documents/${target.id}`, { method: 'DELETE' });
      if (!r.ok) {
        const d = await r.json().catch(() => ({}));
        throw new Error(d.detail || 'Gagal menghapus dokumen.');
      }
      setDeleteTarget(null);
      if (selectedDocId === target.id) {
        setAnalysis(null);
        setSelectedDocId(null);
      }
      setResults((prev) => prev.filter((item) => item.id !== target.id));
      await loadDocuments();
      setNotice({
        tone: 'info',
        text: `Dokumen "${target.filename}" telah dihapus dari koleksi.`,
      });
    } catch (err) {
      setNotice({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Gagal menghapus dokumen.',
      });
    } finally {
      setBusy(false);
    }
  }

  function navigateTo(target: Page) {
    setMenuOpen(false);
    if (target === 'analysis' && !analysis && docs.length > 0) {
      openAnalysis(docs[0].id);
      return;
    }
    setPage(target);
  }

  function toggleBreakdown(id: number) {
    setExpandedResults((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  const queryStemSteps = useMemo(() => {
    const qp = searchMeta?.query_preprocessing;
    if (!qp) return [];
    return buildStemSteps(qp.filtered_tokens, qp.stemmed_tokens);
  }, [searchMeta]);

  const docStemSteps = useMemo(() => {
    if (!analysis) return [];
    const all = buildStemSteps(analysis.filtered_tokens, analysis.stemmed_tokens);
    return onlyChangedStems ? all.filter((item) => item.changed) : all;
  }, [analysis, onlyChangedStems]);

  const docStemChangedCount = useMemo(() => {
    if (!analysis) return 0;
    return buildStemSteps(analysis.filtered_tokens, analysis.stemmed_tokens).filter((s) => s.changed)
      .length;
  }, [analysis]);

  const filteredDocs = useMemo(() => {
    const q = docFilter.trim().toLowerCase();
    if (!q) return docs;
    return docs.filter((d) => d.filename.toLowerCase().includes(q));
  }, [docs, docFilter]);

  const sortedRootWords = useMemo(() => {
    if (!analysis) return [];
    const entries = Object.entries(analysis.root_word_counts).sort((a, b) => b[1] - a[1]);
    const q = rootFilter.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter(([word]) => word.toLowerCase().includes(q));
  }, [analysis, rootFilter]);

  const pageLabelMap: Record<Page, string> = {
    search: 'Pencarian',
    docs: 'Dokumen',
    analysis: 'Analisis',
  };

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">
        Langsung ke konten utama
      </a>

      <header className="topbar" ref={navWrapRef}>
        <div className="topbar-inner">
          <div className="topbar-left">
            <button
              type="button"
              className="brand-btn"
              onClick={() => navigateTo('search')}
              title="Kembali ke Pencarian"
            >
              <span className="brand-mark" aria-hidden="true">
                <IconSearch />
              </span>
              <span className="brand-text">
                <strong>CariKata</strong>
                <span>Temu Balik Dokumen</span>
              </span>
            </button>

            <button
              type="button"
              className={menuOpen ? 'btn menu-trigger active' : 'btn menu-trigger'}
              aria-expanded={menuOpen}
              aria-haspopup="true"
              aria-controls="topbar-dropdown-menu"
              onClick={() => setMenuOpen((v) => !v)}
            >
              <IconMenu />
              <span>Menu: {pageLabelMap[page]}</span>
              <IconChevron open={menuOpen} />
            </button>
          </div>

          <div className="topbar-right">
            <div
              className={`status-pill ${
                backendOnline === true ? 'online' : backendOnline === false ? 'offline' : ''
              }`}
              role="status"
              aria-live="polite"
            >
              <span className="status-dot" aria-hidden="true" />
              <span>
                {backendOnline === true
                  ? 'Server Terhubung'
                  : backendOnline === false
                    ? 'Server Terputus'
                    : 'Memeriksa Server...'}
              </span>
            </div>

            {backendOnline === false && (
              <button
                type="button"
                className="btn btn-sm"
                onClick={loadDocuments}
                disabled={busy}
              >
                Muat Ulang
              </button>
            )}
          </div>
        </div>

        {menuOpen && (
          <nav
            id="topbar-dropdown-menu"
            className="dropdown-panel"
            aria-label="Navigasi menu utama"
          >
            <div className="dropdown-grid">
              <button
                type="button"
                className={page === 'search' ? 'menu-card-btn active' : 'menu-card-btn'}
                aria-current={page === 'search' ? 'page' : undefined}
                onClick={() => navigateTo('search')}
              >
                <IconSearch />
                <span>Pencarian</span>
              </button>

              <button
                type="button"
                className={page === 'docs' ? 'menu-card-btn active' : 'menu-card-btn'}
                aria-current={page === 'docs' ? 'page' : undefined}
                onClick={() => navigateTo('docs')}
              >
                <IconFolder />
                <span>Dokumen ({docs.length})</span>
              </button>

              <button
                type="button"
                className={page === 'analysis' ? 'menu-card-btn active' : 'menu-card-btn'}
                aria-current={page === 'analysis' ? 'page' : undefined}
                onClick={() => navigateTo('analysis')}
              >
                <IconAnalyze />
                <span>Analisis Teks</span>
              </button>

            </div>
          </nav>
        )}
      </header>

      <main id="main-content" className="content" aria-busy={busy}>
        {uploadProgress && (
          <div className="white-panel alert alert-info" role="status" aria-live="polite">
            <div className="alert-body">{uploadProgress}</div>
          </div>
        )}

        {notice && (
          <div className={`white-panel alert alert-${notice.tone}`} role="status" aria-live="polite">
            <div className="alert-body">{notice.text}</div>
            <div className="alert-actions">
              <button
                type="button"
                className="btn btn-icon-close"
                aria-label="Tutup pemberitahuan"
                onClick={() => setNotice(null)}
              >
                <IconClose />
              </button>
            </div>
          </div>
        )}

        {page === 'search' && (
          <>
            <section className="white-panel hero-window">
              <WindowDots />
              <div className="hero-body">
                <div>
                  <span className="eyebrow">Temu Balik Informasi · ECS &amp; Dirichlet LM</span>
                  <h1>Pencarian Dokumen</h1>
                  <p>
                    Temukan dokumen yang relevan dari koleksi menggunakan kata kunci.
                  </p>
                </div>

                <label className="btn btn-accent">
                  <IconUpload />
                  <span>Tambah Dokumen</span>
                  <input
                    type="file"
                    className="file-input-hidden"
                    accept=".pdf,.docx,.txt"
                    multiple
                    onChange={handleFileInput}
                    disabled={busy}
                  />
                </label>
              </div>
            </section>

            <section className="white-panel search-panel">
              <form className="search-form" onSubmit={handleSearch} role="search">
                <div className="search-input-wrap">
                  <span className="search-icon">
                    <IconSearch />
                  </span>
                  <label htmlFor="query-input" className="sr-only">
                    Kata kunci pencarian
                  </label>
                  <input
                    id="query-input"
                    type="text"
                    className="search-input"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Masukkan kata kunci pencarian (mis. penambangan data teks)..."
                    autoComplete="off"
                  />
                  {query && (
                    <button
                      type="button"
                      className="btn btn-sm"
                      aria-label="Bersihkan kata kunci"
                      onClick={() => {
                        setQuery('');
                        setHasSearched(false);
                        setResults([]);
                        setSearchMeta(null);
                      }}
                    >
                      Bersihkan
                    </button>
                  )}
                </div>

                <button type="submit" className="btn btn-primary" disabled={busy}>
                  <IconSearch />
                  <span>{busy ? 'Memproses...' : 'Cari'}</span>
                </button>
              </form>

              <div className="mu-controls">
                <label htmlFor="mu-input">Parameter μ</label>
                <input id="mu-input" type="number" min="0.000001" step="any" value={muInput} onChange={(e) => setMuInput(e.target.value)} />
                <input aria-label="Atur μ" type="range" min="1" max="5000" step="1" value={Math.max(1, Math.min(5000, Number(muInput) || 1))} onChange={(e) => setMuInput(e.target.value)} />
                <button type="button" className="btn btn-sm" onClick={() => setMuInput('1500')}>Reset μ</button>
              </div>
              <div className="search-hint">
                <span>Tekan Enter untuk mencari</span>
                <span>Koleksi aktif: {docs.length} dokumen</span>
              </div>
            </section>

            {hasSearched && searchMeta && (
              <section className="white-panel stemming-process-panel">
                <div className="stem-process-header">
                  <div>
                    <h2>Proses Preprocessing &amp; Stemming Query (ECS)</h2>
                    <p>
                      Tahapan perubahan query dari teks mentah hingga menjadi kata dasar sebelum
                      dihitung pada Language Model.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="btn btn-sm"
                    aria-expanded={showQueryStemming}
                    onClick={() => setShowQueryStemming((v) => !v)}
                  >
                    <span>{showQueryStemming ? 'Ringkas' : 'Lihat Detail'} Proses</span>
                    <IconChevron open={showQueryStemming} />
                  </button>
                </div>

                {showQueryStemming && searchMeta.query_preprocessing && (
                  <div className="stem-stages">
                    <div className="stem-stage-box">
                      <span className="stage-label">1. Case Folding</span>
                      <code>{searchMeta.query_preprocessing.case_folding}</code>
                    </div>
                    <div className="stem-stage-box">
                      <span className="stage-label">2. Tokenizing ({searchMeta.query_preprocessing.token_count})</span>
                      <div className="stage-chips">
                        {searchMeta.query_preprocessing.tokens.map((t, i) => (
                          <span className="token-state" key={`qt-${i}`}><code className="token-chip">{t}</code><small className={searchMeta.query_preprocessing?.removed_tokens.some((item) => item.token === t) ? 'status-badge removed' : 'status-badge found'}>{searchMeta.query_preprocessing?.removed_tokens.some((item) => item.token === t) ? 'stopword' : 'dipertahankan'}</small></span>
                        ))}
                      </div>
                    </div>
                    <div className="stem-stage-box">
                      <span className="stage-label">3. Filtering Stopword ({searchMeta.query_preprocessing.filtered_count})</span>
                      <div className="stage-chips">
                        {searchMeta.query_preprocessing.filtered_tokens.length > 0 ? (
                          searchMeta.query_preprocessing.filtered_tokens.map((t, i) => (
                            <code className="token-chip" key={`qf-${i}`}>{t}</code>
                          ))
                        ) : (
                          <span className="muted-text">Semua token adalah stopword.</span>
                        )}
                      </div>
                    </div>
                    <div className="stem-stage-box highlight">
                      <span className="stage-label">4. Proses Stemming ECS (Kata Berimbuhan → Kata Dasar)</span>
                      {queryStemSteps.length > 0 ? (
                        <div className="stem-pair-list">
                          {queryStemSteps.map((step, i) => (
                            <div
                              className={step.changed ? 'stem-pair changed' : 'stem-pair'}
                              key={`qs-${i}`}
                            >
                              <div className="stem-pair-words">
                                <span className="word-orig">{step.original}</span>
                                <span className="word-arrow" aria-hidden="true">→</span>
                                <strong className="word-root">{step.stemmed}</strong>
                              </div>
                              <small className="stem-note">{step.note}</small>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <span className="muted-text">Tidak ada kata yang diproses stemming.</span>
                      )}
                    </div>
                  </div>
                )}

                <div className="query-summary-footer">
                  <div className="query-terms">
                    <span>Term akhir untuk retrieval:</span>
                    {searchMeta.processed_query.length > 0 ? (
                      searchMeta.processed_query.map((term, i) => (
                        <code className="term-chip" key={`${term}-${i}`}>
                          {term}
                        </code>
                      ))
                    ) : (
                      <span>Tidak ada term valid.</span>
                    )}
                  </div>
                  <div className="query-meta">
                    {typeof searchMeta.collection_length === 'number' && (
                      <span>|C| = {searchMeta.collection_length}</span>
                    )}
                    {typeof searchMeta.mu === 'number' && <span>μ = {searchMeta.mu}</span>}
                  </div>
                  <div className="query-status-list">{searchMeta.term_status?.map((item, i) => <span className={`status-badge ${item.status}`} key={`${item.term}-${i}`}>{item.term}: {item.status === 'oov' ? 'OOV' : 'ditemukan di koleksi'}</span>)}{searchMeta.query_preprocessing?.removed_tokens.map((item, i) => <span className="status-badge removed" key={`removed-${i}`} title="Dihapus oleh stopword filter">{item.token}: dihapus karena stopword</span>)}</div>
                </div>
              </section>
            )}

            {hasSearched && results.length > 0 && (
              <>
                <div className="white-panel section-bar">
                  <h2>Hasil Pemeringkatan Dokumen</h2>
                  <span className="section-count">{results.length} dokumen diurutkan berdasarkan Log-Score tertinggi</span>
                  <button type="button" className="btn btn-sm" onClick={() => window.print()}>Print</button>
                  <button type="button" className="btn btn-sm" onClick={() => exportRows(results.flatMap(r => r.term_details.map(t => ({ filename: r.filename, query: searchMeta?.query, score: r.score, ...t }))), 'csv', 'rincian-skor-query')}>CSV Skor</button>
                  <button type="button" className="btn btn-sm" onClick={() => exportRows(results.flatMap(r => r.term_details.map(t => ({ filename: r.filename, query: searchMeta?.query, score: r.score, ...t }))), 'json', 'rincian-skor-query')}>JSON Skor</button>
                </div>

                <div className="card-list">
                  {results.map((r, index) => {
                    const isExpanded = Boolean(expandedResults[r.id]);
                    return (
                      <article className="white-panel card" key={r.id}>
                        <div className="result-top">
                          <div className="result-title-group">
                            <span className={index === 0 ? 'rank-badge top' : 'rank-badge'}>
                              #{String(index + 1).padStart(2, '0')}
                            </span>
                            <div>
                              <span className="result-filename">{r.filename}</span>
                              <div className="result-subline">
                                Panjang dokumen setelah ECS: <strong>{r.document_length}</strong> token
                              </div>
                            </div>
                          </div>

                          <div
                            className={index === 0 ? 'score-showcase top' : 'score-showcase'}
                            title="Logaritma probabilitas relevansi Dirichlet Language Model"
                          >
                            <span className="score-label">LOG-SCORE</span>
                            <strong className="score-value">{r.score.toFixed(6)}</strong>
                          </div>
                        </div>

                        <div className="result-meta">
                          <div className="matched-list">
                            <span>Term cocok:</span>
                            {r.matched_terms.length > 0 ? (
                              r.matched_terms.map((term) => (
                                <code className="matched-chip" key={term}>
                                  {term}
                                </code>
                              ))
                            ) : (
                              <span>tidak ada (skor murni dari smoothing koleksi)</span>
                            )}
                          </div>
                        </div>

                        <div className="result-actions">
                          <button
                            type="button"
                            className={isExpanded ? 'btn btn-accent btn-sm' : 'btn btn-sm'}
                            aria-expanded={isExpanded}
                            onClick={() => toggleBreakdown(r.id)}
                          >
                            <span>{isExpanded ? 'Sembunyikan' : 'Lihat'} Rincian Perhitungan &amp; Rumus</span>
                            <IconChevron open={isExpanded} />
                          </button>

                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => openAnalysis(r.id)}
                            disabled={busy}
                          >
                            <IconAnalyze />
                            <span>Lihat Stemming Dokumen</span>
                          </button>
                        </div>

                        {isExpanded && (
                          <div className="formula-panel">
                            <div className="score-parameters">|D| = {r.document_length} · |C| = {searchMeta?.collection_length ?? 0} · μ = {searchMeta?.mu ?? 1500} · Log-Score = {r.score.toFixed(6)}</div>
                            <DirichletEquationBlock
                              mu={searchMeta?.mu ?? 1500}
                              collectionLength={searchMeta?.collection_length}
                            />

                            {r.term_details.length > 0 && (
                              <div className="substituted-eq-box">
                                <div className="equation-caption">
                                  Substitusi Nilai Log-Score Dokumen Ini:
                                </div>
                                <div className="eq-display eq-wrap">
                                  <span className="eq-fn">Log-Score</span>
                                  <span className="eq-eq">=</span>
                                  {r.term_details.filter((t) => t.status !== 'oov').map((t, idx) => (
                                    <span className="eq-inline-term" key={`sub-${idx}`}>
                                      {idx > 0 && <span className="eq-op">+</span>}
                                      <span className="eq-fn">ln</span>
                                      <span className="eq-paren">(</span>
                                      <span className="eq-frac">
                                        <span className="eq-num">
                                          {t.tf_document} + {searchMeta?.mu ?? 1500} ⋅ {t.collection_probability?.toFixed(6) ?? '—'}
                                        </span>
                                        <span className="eq-den">
                                          {r.document_length} + {searchMeta?.mu ?? 1500}
                                        </span>
                                      </span>
                                      <span className="eq-paren">)</span>
                                    </span>
                                  ))}
                                  <span className="eq-eq">=</span>
                                  <strong className="eq-result-val">{r.score.toFixed(6)}</strong>
                                </div>
                              </div>
                            )}

                            <div className="table-wrap">
                              <table>
                                <thead>
                                  <tr>
                                    <th>Term (w)</th>
                                    <th>tf(w, D)</th>
                                    <th>cf(w, C)</th>
                                    <th>P(w | C)</th>
                                    <th>P(w | D)</th>
                                    <th>ln P(w | D)</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {r.term_details.map((t, j) => {
                                    return (
                                      <tr key={`${t.term}-${j}`}>
                                        <td className="mono">{t.term} <span className={`status-badge ${t.status}`}>{t.status === 'found' ? 'ditemukan' : t.status === 'not_in_document' ? 'tidak ada di dokumen' : 'OOV'}</span></td>
                                        <td>{t.tf_document}</td>
                                        <td>{t.cf_collection}</td>
                                        <td className="mono">{t.collection_probability?.toFixed(8) ?? '—'}</td>
                                        <td className="mono">{t.probability?.toFixed(8) ?? '—'}</td>
                                        <td className="mono">{t.log_probability?.toFixed(6) ?? '—'}</td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              </>
            )}

            {!hasSearched && (
              <section className="white-panel empty-state">
                <div className="empty-icon">
                  <IconSearch />
                </div>
                {docs.length === 0 ? (
                  <>
                    <h3>Koleksi dokumen masih kosong</h3>
                    <p>
                      Unggah satu atau banyak dokumen PDF, DOCX, atau TXT sekaligus agar sistem
                      dapat melakukan pengindeksan dan pencarian.
                    </p>
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => navigateTo('docs')}
                    >
                      <IconFolder />
                      <span>Buka Menu Dokumen</span>
                    </button>
                  </>
                ) : (
                  <>
                    <h3>Siap mencari di {docs.length} dokumen</h3>
                    <p>
                      Masukkan kata kunci di atas untuk melihat proses stemming ECS pada query,
                      peringkat Log-Score, dan persamaan Dirichlet Smoothing.
                    </p>
                  </>
                )}
              </section>
            )}

            {hasSearched && results.length === 0 && (
              <section className="white-panel empty-state">
                <div className="empty-icon">
                  <IconSearch />
                </div>
                <h3>Tidak ada hasil untuk ditampilkan</h3>
                <p>
                  Pastikan koleksi memiliki dokumen dan query mengandung kata bermakna selain
                  stopword.
                </p>
              </section>
            )}
          </>
        )}

        {page === 'docs' && (
          <>
            <section className="white-panel hero-window">
              <WindowDots />
              <div className="hero-body">
                <div>
                  <span className="eyebrow">Manajemen Koleksi</span>
                  <h1>Dokumen</h1>
                  <p>
                    Kelola file sumber yang tersimpan pada direktori penyimpanan CariKata untuk
                    pencarian dan analisis stemming ECS.
                  </p>
                </div>

              </div>
            </section>

            <section
              className={dragging ? 'white-panel dropzone dragging' : 'white-panel dropzone'}
              onDragEnter={handleDragEnter}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
            >
              <div className="dropzone-info">
                <div className="dropzone-icon">
                  <IconUpload />
                </div>
                <div>
                  <strong>Seret dan lepas satu atau banyak file di sini</strong>
                  <span>
                    Semua file yang Anda pilih akan diunggah otomatis · PDF (non-scan), DOCX, dan
                    TXT (maks. 15 MB/file)
                  </span>
                </div>
              </div>
              <label className="btn btn-accent">
                <IconUpload />
                <span>Pilih File</span>
                <input
                  type="file"
                  className="file-input-hidden"
                  accept=".pdf,.docx,.txt"
                  multiple
                  onChange={handleFileInput}
                  disabled={busy}
                />
              </label>
              <label className="btn btn-accent"><span>Pilih Folder</span><input type="file" className="file-input-hidden" accept=".pdf,.docx,.txt" multiple {...{ webkitdirectory: '' }} onChange={handleFileInput} disabled={busy} /></label>
            </section>

            <section className="white-panel toolbar">
              <div className="toolbar-title">
                <h2>Daftar Dokumen</h2>
                <span className="section-count">
                  {filteredDocs.length} dari {docs.length} dokumen
                </span>
              </div>

              {docs.length > 0 && (
                <div>
                  <label htmlFor="doc-filter" className="sr-only">
                    Filter nama dokumen
                  </label>
                  <input
                    id="doc-filter"
                    type="search"
                    className="filter-input"
                    placeholder="Filter nama dokumen..."
                    value={docFilter}
                    onChange={(e) => setDocFilter(e.target.value)}
                  />
                </div>
              )}
            </section>

            {filteredDocs.length > 0 ? (
              <div className="card-list">
                {filteredDocs.map((d) => {
                  const ext = getExtension(d.filename);
                  return (
                    <article className="white-panel card doc-card" key={d.id}>
                      <div className={`file-badge ${ext}`}>{ext.toUpperCase() || 'FILE'}</div>
                      <div className="doc-info">
                        <strong>{d.filename}</strong>
                        <span>
                          {d.word_count.toLocaleString('id-ID')} kata · {formatSize(d.size_bytes)}
                        </span>
                      </div>
                      <div className="doc-actions">
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => openDocumentPreview(d)}
                          disabled={busy}
                        >
                          <IconFolder />
                          <span>{busy ? 'Memuat…' : 'Baca'}</span>
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => openAnalysis(d.id)}
                          disabled={busy}
                        >
                          <IconAnalyze />
                          <span>Analisis</span>
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger-outline btn-sm"
                          onClick={() => setDeleteTarget(d)}
                          disabled={busy}
                        >
                          Hapus
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <section className="white-panel empty-state">
                <div className="empty-icon">
                  <IconFolder />
                </div>
                <h3>{docs.length === 0 ? 'Belum ada dokumen' : 'Dokumen tidak ditemukan'}</h3>
                <p>
                  {docs.length === 0
                    ? 'Unggah satu atau banyak dokumen PDF, DOCX, atau TXT untuk memulai proses temu balik informasi.'
                    : `Tidak ada dokumen yang cocok dengan kata kunci "${docFilter}".`}
                </p>
              </section>
            )}
          </>
        )}

        {page === 'analysis' && (
          <>
            <section className="white-panel hero-window">
              <WindowDots />
              <div className="hero-body">
                <div>
                  <span className="eyebrow">Pipeline Pemrosesan Teks</span>
                  <h1>Analisis &amp; Proses Stemming ECS</h1>
                  <p>
                    {analysis
                      ? `Menampilkan tahapan preprocessing dan transformasi stemming ECS untuk "${analysis.filename}".`
                      : 'Pilih dokumen untuk melihat detail preprocessing teks dan proses stemming ECS.'}
                  </p>
                </div>

                <div className="doc-switcher">
                  {docs.length > 0 && (
                    <>
                      <label htmlFor="analysis-doc-select" className="sr-only">
                        Pilih dokumen untuk dianalisis
                      </label>
                      <select
                        id="analysis-doc-select"
                        className="select-input"
                        value={selectedDocId ?? ''}
                        disabled={busy}
                        onChange={(e) => {
                          const id = Number(e.target.value);
                          if (id) openAnalysis(id);
                        }}
                      >
                        <option value="" disabled>
                          Pilih dokumen...
                        </option>
                        {docs.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.filename}
                          </option>
                        ))}
                      </select>
                    </>
                  )}
                  <button
                    type="button"
                    className="btn"
                    onClick={() => navigateTo('docs')}
                  >
                    Kembali ke Dokumen
                  </button>
                </div>
              </div>
            </section>

            {analysis ? (
              <>
                <div className="stats-grid">
                  <div className="white-panel stat-card">
                    <small>Total Token</small>
                    <strong>{analysis.token_count.toLocaleString('id-ID')}</strong>
                  </div>
                  <div className="white-panel stat-card">
                    <small>Setelah Filtering</small>
                    <strong>{analysis.filtered_count.toLocaleString('id-ID')}</strong>
                  </div>
                  <div className="white-panel stat-card">
                    <small>Kata Berubah Stemming</small>
                    <strong>{docStemChangedCount.toLocaleString('id-ID')}</strong>
                  </div>
                  <div className="white-panel stat-card">
                    <small>Total Kata Dasar Setelah ECS</small>
                    <strong>{analysis.root_word_total.toLocaleString('id-ID')}</strong>
                  </div>
                  <div className="white-panel stat-card">
                    <small>Kata Dasar Unik</small>
                    <strong>{analysis.unique_root_words.toLocaleString('id-ID')}</strong>
                  </div>
                </div>

                <section className="white-panel pipeline-card">
                  <div className="pipeline-head">
                    <div>
                      <h2>1. Case Folding</h2>
                      <p>Seluruh karakter huruf diseragamkan menjadi huruf kecil (lowercase).</p>
                    </div>
                  </div>
                  <div className="text-sample">
                    {analysis.case_folding.slice(0, 2000)}
                    {analysis.case_folding.length > 2000 ? '…' : ''}
                  </div>
                </section>

                <section className="white-panel pipeline-card">
                  <div className="pipeline-head">
                    <div>
                      <h2>2. Tokenizing</h2>
                      <p>Pemecahan teks menjadi unit kata ({analysis.tokens.length} token).</p>
                    </div>
                  </div>
                  <div className="token-cloud">
                    {(showAllTokens ? analysis.tokens : analysis.tokens.slice(0, 120)).map(
                      (w, i) => (
                        <span className="token-state" key={`${w}-${i}`}><code className="token-chip">{w}</code><small className={analysis.removed_tokens.some((item) => item.token === w) ? 'status-badge removed' : 'status-badge found'}>{analysis.removed_tokens.some((item) => item.token === w) ? 'stopword' : 'dipertahankan'}</small></span>
                      ),
                    )}
                  </div>
                  {analysis.tokens.length > 120 && (
                    <div className="pipeline-foot">
                      <span>
                        Menampilkan {showAllTokens ? analysis.tokens.length : 120} dari{' '}
                        {analysis.tokens.length} token
                      </span>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => setShowAllTokens((v) => !v)}
                      >
                        {showAllTokens ? 'Ringkas' : 'Tampilkan Semua'}
                      </button>
                    </div>
                  )}
                </section>

                <section className="white-panel pipeline-card">
                  <div className="pipeline-head">
                    <div>
                      <h2>3. Filtering Stopword</h2>
                      <p>
                        Penghapusan kata umum (stopword) sehingga tersisa{' '}
                        {analysis.filtered_tokens.length} token bermakna.
                      </p>
                    </div>
                  </div>
                  <div className="token-cloud">
                    {(showAllFiltered
                      ? analysis.filtered_tokens
                      : analysis.filtered_tokens.slice(0, 120)
                    ).map((w, i) => (
                      <code className="token-chip" key={`${w}-${i}`}>
                        {w}
                      </code>
                    ))}
                  </div>
                  {analysis.filtered_tokens.length > 120 && (
                    <div className="pipeline-foot">
                      <span>
                        Menampilkan {showAllFiltered ? analysis.filtered_tokens.length : 120} dari{' '}
                        {analysis.filtered_tokens.length} token
                      </span>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => setShowAllFiltered((v) => !v)}
                      >
                        {showAllFiltered ? 'Ringkas' : 'Tampilkan Semua'}
                      </button>
                    </div>
                  )}
                </section>

                <section className="white-panel pipeline-card">
                  <div className="pipeline-head">
                    <div>
                      <h2>4. Proses Stemming ECS (Enhanced Confix Stripping)</h2>
                      <p>
                        Transformasi setiap token hasil filtering menjadi kata dasar (menghapus
                        partikel, posesif, akhiran, dan awalan dengan pengembalian akhiran ECS).
                      </p>
                    </div>
                    <button
                      type="button"
                      className={onlyChangedStems ? 'btn btn-accent btn-sm' : 'btn btn-sm'}
                      onClick={() => {
                        setOnlyChangedStems((v) => !v);
                        setShowAllStemmed(false);
                      }}
                    >
                      {onlyChangedStems
                        ? `Menampilkan Kata Berubah (${docStemChangedCount})`
                        : `Filter Hanya Kata Berubah (${docStemChangedCount})`}
                    </button>
                  </div>

                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>No</th>
                          <th>Kata Sebelum Stemming</th>
                          <th>Proses ECS</th>
                          <th>Kata Dasar (Hasil Stemming)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(showAllStemmed ? docStemSteps : docStemSteps.slice(0, 80)).map(
                          (step, idx) => (
                            <tr
                              key={`${step.original}-${idx}`}
                              className={step.changed ? 'stem-row-changed' : undefined}
                            >
                              <td>{idx + 1}</td>
                              <td className="mono">{step.original}</td>
                              <td>{step.note}</td>
                              <td className="mono">
                                <strong>{step.stemmed}</strong>
                              </td>
                            </tr>
                          ),
                        )}
                        {docStemSteps.length === 0 && (
                          <tr>
                            <td colSpan={4}>Tidak ada kata yang memenuhi filter stemming.</td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>

                  {docStemSteps.length > 80 && (
                    <div className="pipeline-foot">
                      <span>
                        Menampilkan {showAllStemmed ? docStemSteps.length : 80} dari{' '}
                        {docStemSteps.length} kata
                      </span>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => setShowAllStemmed((v) => !v)}
                      >
                        {showAllStemmed ? 'Ringkas' : 'Tampilkan Semua'}
                      </button>
                    </div>
                  )}
                </section>

                <section className="white-panel pipeline-card">
                  <div className="pipeline-head">
                    <div>
                      <h2>5. Daftar Kata Dasar dan Frekuensi</h2>
                      <p>
                        Distribusi kemunculan setiap kata dasar pada dokumen "{analysis.filename}".
                      </p>
                    </div>
                    <div className="export-actions"><button type="button" className="btn btn-sm" onClick={() => exportRows(sortedRootWords.map(([term, frequency]) => ({ filename: analysis.filename, term, frequency })), 'csv', 'frekuensi-kata-dasar')}>CSV</button><button type="button" className="btn btn-sm" onClick={() => exportRows(sortedRootWords.map(([term, frequency]) => ({ filename: analysis.filename, term, frequency })), 'json', 'frekuensi-kata-dasar')}>JSON</button><button type="button" className="btn btn-sm" onClick={() => window.print()}>Print</button></div>
                    <div>
                      <label htmlFor="root-filter" className="sr-only">
                        Cari kata dasar
                      </label>
                      <input
                        id="root-filter"
                        type="search"
                        className="filter-input"
                        placeholder="Cari kata dasar..."
                        value={rootFilter}
                        onChange={(e) => setRootFilter(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>No</th>
                          <th>Kata Dasar</th>
                          <th>Frekuensi</th>
                        </tr>
                      </thead>
                      <tbody>
                        {sortedRootWords.map(([word, count], idx) => (
                          <tr key={word}>
                            <td>{idx + 1}</td>
                            <td className="mono">{word}</td>
                            <td>{count}</td>
                          </tr>
                        ))}
                        {sortedRootWords.length === 0 && (
                          <tr>
                            <td colSpan={3}>Tidak ada kata dasar yang cocok dengan filter.</td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </section>
              </>
            ) : (
              <section className="white-panel empty-state">
                <div className="empty-icon">
                  <IconAnalyze />
                </div>
                <h3>Belum ada dokumen yang dipilih</h3>
                <p>
                  Pilih dokumen dari menu Dokumen lalu klik Analisis untuk melihat hasil Case
                  Folding, Tokenizing, Filtering, dan proses Stemming ECS.
                </p>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => navigateTo('docs')}
                >
                  <IconFolder />
                  <span>Buka Daftar Dokumen</span>
                </button>
              </section>
            )}
          </>
        )}

        <footer className="white-panel app-footer">
          <span>© 2026 CariKata — Sistem Temu Balik Dokumen Bahasa Indonesia</span>
          <span>ECS Stemming · Dirichlet Language Model · Standar ISO 9241</span>
        </footer>
      </main>

      {preview && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="preview-title" onClick={(e) => { if (e.target === e.currentTarget) setPreview(null); }}>
          <div className="white-panel preview-modal"><div className="preview-heading"><div><h2 id="preview-title">Baca Dokumen</h2><strong className="preview-filename">{preview.filename}</strong><span className="preview-format">{getExtension(preview.filename).toUpperCase()} · Teks asli hasil ekstraksi, sebelum preprocessing</span></div><button className="btn btn-sm" onClick={() => setPreview(null)}>Tutup</button></div><pre>{preview.text}</pre></div>
        </div>
      )}
      {deleteTarget && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !busy) setDeleteTarget(null);
          }}
        >
          <div className="white-panel modal-card">
            <h2 id="delete-modal-title">Hapus dokumen?</h2>
            <p>
              Dokumen <strong>{deleteTarget.filename}</strong> akan dihapus permanen dari koleksi
              dan tidak dapat dikembalikan.
            </p>
            <div className="modal-actions">
              <button
                type="button"
                className="btn"
                onClick={() => setDeleteTarget(null)}
                disabled={busy}
              >
                Batal
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={confirmDelete}
                disabled={busy}
              >
                {busy ? 'Menghapus...' : 'Ya, Hapus'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
