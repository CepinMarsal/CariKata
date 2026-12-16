# CariKata
Aplikasi temu balik dokumen Bahasa Indonesia menggunakan ECS Stemming dan Language Model dengan Dirichlet Smoothing.

## Menjalankan backend
```bash
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload
```
API: http://127.0.0.1:8000/docs

## Menjalankan frontend
Buka terminal baru:
```bash
cd frontend
npm install
npm run dev
```
Buka http://localhost:5173

Format dokumen: PDF, DOCX, TXT. Kamus `backend/data/root_words.txt` adalah kamus awal kecil untuk demo, bukan kamus lengkap. Tambahkan kamus kata dasar yang telah diperiksa kualitas dan lisensinya untuk meningkatkan akurasi.

Catatan: ECS di proyek ini adalah implementasi awal berdasarkan kerangka ECS dan aturan modifikasi prefix serta loop pengembalian akhiran pada Arifin dkk. (2009). Evaluasi dengan ground truth tetap diperlukan sebelum mengklaim kesetaraan penuh dengan implementasi penulis.

## Fitur analisis sesuai ketentuan tugas
- Daftar dokumen koleksi (direktori penyimpanan aplikasi).
- Membaca dan mengekstrak satu dokumen terpilih.
- Case folding, tokenizing, filtering stopword, dan stemming ECS.
- Menampilkan token hasil setiap tahap.
- Menampilkan daftar kata dasar dan frekuensinya untuk setiap dokumen.
- Menampilkan skor Language Model Dirichlet untuk setiap dokumen dan rincian tf, cf, P(w|C), P(w|D).

Catatan: skor Language Model adalah skor probabilitas/relevansi (log-score), bukan cosine similarity. Kamus dan aturan ECS versi awal tetap perlu divalidasi dengan ground truth.
