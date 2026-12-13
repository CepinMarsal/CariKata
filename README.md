# Document Retrieval System (Bahasa Indonesia)

Aplikasi pembelajaran Information Retrieval untuk dokumen PDF, DOC, DOCX, dan TXT. Backend FastAPI dan frontend React + TypeScript + Vite.

## Metode yang diimplementasikan

### Information Retrieval
- **VSM**: TF-IDF dengan IDF `ln((N+1)/(DF+1))+1`, lalu Cosine Similarity.
- **BM25**: BM25 dengan parameter default `k1=1.5` dan `b=0.75`.
- **LSI**: TF-IDF → Truncated SVD → Cosine Similarity pada ruang laten. Model dibangun dari koleksi dokumen saat pencarian. Untuk korpus yang terlalu kecil untuk SVD, aplikasi memberi fallback TF-IDF dan menandainya secara eksplisit.

### Stemming
- **Sastrawi**: memakai library Sastrawi.
- **Nazief–Adriani**: implementasi edukasional berbasis aturan imbuhan dan kamus lokal.
- **Arifin–Setiono**: implementasi edukasional prefix-first, menguji hingga dua awalan dan tiga akhiran, dengan pemeriksaan kamus.

**Penting tentang dua stemmer rule-based:** implementasi Nazief–Adriani dan Arifin–Setiono dalam proyek ini merupakan implementasi aturan yang disederhanakan untuk pembelajaran, bukan klaim reproduksi 100% seluruh spesifikasi publikasi asli. Kamus awal `backend/app/core/kata_dasar_id.txt` sengaja disertakan dan perlu diperluas sesuai domain dokumen. Hasil stemming yang tidak tervalidasi kamus akan mempertahankan kata asli. Pada presentasi, jelaskan batasan ini dengan jujur.

## Fitur
- Upload, daftar, baca, dan hapus dokumen.
- Ekstraksi PDF, DOCX, TXT. DOC lama memerlukan LibreOffice.
- Case folding, tokenizing, filtering, stemming.
- Frekuensi kata dasar.
- Perbandingan 3 stemmer × 3 metode retrieval.
- Detail perhitungan VSM, BM25, dan LSI yang berasal dari komputasi aktual.
- Swagger API di `http://localhost:8000/docs`.

## Persyaratan
- Python 3.10+ (disarankan 3.11 atau 3.12).
- Node.js 20+ dan npm.
- LibreOffice untuk membaca file `.doc` lama (opsional; file DOCX tidak memerlukan LibreOffice).

## Menjalankan di Windows

Buka dua terminal pada folder project.

### Terminal 1 — Backend
```powershell
cd backend
py -3.11 -m venv ..\.venv
..\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
python -m uvicorn app.main:app --reload --port 8000
```

Jika memakai CMD:
```cmd
cd backend
..\.venv\Scripts\activate
python -m pip install -r requirements.txt
python -m uvicorn app.main:app --reload --port 8000
```

### Terminal 2 — Frontend
```powershell
cd frontend
npm install
npm run dev
```
Buka URL Vite yang ditampilkan (biasanya `http://localhost:5173`).

## Alur penggunaan
1. Buka menu **Dokumen**, unggah beberapa dokumen.
2. Buka **Preprocessing**, pilih dokumen dan stemmer untuk melihat tahapan dan frekuensi kata.
3. Buka **Pencarian**, masukkan query.
4. Pilih satu atau lebih metode retrieval dan stemmer. Untuk perbandingan lengkap pilih semua.
5. Buka bagian **Lihat rumus dan detail perhitungan** pada hasil masing-masing kombinasi.

## Rumus yang ditampilkan

### VSM
`TF-IDF(t,d) = TF(t,d) × [ln((N+1)/(DF(t)+1)) + 1]`

`Cosine(Q,D) = Σ(Qt×Dt) / (sqrt(ΣQt²) × sqrt(ΣDt²))`

### BM25
`score(D,Q) = Σ IDF(t) × [TF(t,D)(k1+1)] / [TF(t,D)+k1(1-b+b×|D|/avgdl)]`

`IDF(t) = ln(1 + (N-DF(t)+0.5)/(DF(t)+0.5))`

### LSI
1. Bentuk matriks TF-IDF dokumen.
2. Terapkan Truncated SVD untuk memperoleh representasi laten.
3. Transform query ke ruang laten.
4. Hitung Cosine Similarity antara vektor query dan dokumen.

## Catatan format
- `.doc` lama dikonversi dengan LibreOffice headless. Jika LibreOffice tidak terpasang, unggah ulang sebagai `.docx`.
- PDF hasil scan gambar tanpa lapisan teks tidak akan terbaca tanpa OCR.
- Stopword dapat diedit di `backend/app/core/stopwords_id.txt`.
- Kamus kata dasar dapat diedit di `backend/app/core/kata_dasar_id.txt`.

## Pengujian backend
```bash
cd backend
pytest -q
```

## Referensi metode
- Pardede, J. & Darmawan, D. (2025). *Perbandingan Algoritma Stemming Porter, Sastrawi, Idris, dan Arifin & Setiono pada Dokumen Teks Bahasa Indonesia*. JTIIK, 12(1), 69–76. https://doi.org/10.25126/jtiik.2025128860
- Sinaga, A. & Nainggolan, S. P. (2023). *Analisis Perbandingan Akurasi dan Waktu Proses Algoritma Stemming Arifin-Setiono dan Nazief-Adriani pada Dokumen Teks Bahasa Indonesia*. Sebatik, 27(1). https://doi.org/10.46984/sebatik.v27i1.2072
- Arifin & Setiono (2002), *Klasifikasi Dokumen Berita Kejadian Berbahasa Indonesia dengan Algoritma Single Pass Clustering* (rujukan algoritma stemming yang banyak dikutip dalam literatur lanjutan).

## Batasan dan interpretasi
- Skor antar-metode tidak berada pada skala yang sama. Bandingkan urutan/ranking dokumen, bukan membandingkan besar skor BM25 secara langsung dengan cosine similarity VSM/LSI.
- LSI dapat berubah ketika koleksi dokumen berubah karena matriks dan ruang laten dibangun dari korpus saat itu.
- Untuk evaluasi kualitas retrieval yang formal, siapkan relevance judgement (dokumen relevan/tidak relevan) untuk menghitung precision, recall, dan F1. Skor pencarian saja tidak membuktikan akurasi.
