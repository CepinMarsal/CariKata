"""Indonesian stemmers used by the teaching application.

Nazief-Adriani and Arifin-Setiono are transparent rule-based implementations
with a bundled starter lexicon. Extend kata_dasar_id.txt for domain vocabulary.
"""
from functools import lru_cache
from pathlib import Path

LEXICON_PATH = Path(__file__).resolve().parents[1] / "core" / "kata_dasar_id.txt"

def load_lexicon():
    words = set()
    if LEXICON_PATH.exists():
        words = {word.lower() for line in LEXICON_PATH.read_text(encoding="utf-8").splitlines() if line.strip() and not line.lstrip().startswith("#") for word in line.split()}
    return words

class BaseStemmer:
    id = "base"; name = "Base"
    def __init__(self): self.lexicon = load_lexicon()
    def valid(self, word): return word in self.lexicon
    def stem_with_trace(self, word):
        result = self.stem(word)
        return {"original": word, "result": result, "steps": [{"stage":"hasil", "candidate":result, "accepted":True}]}
    def stem(self, word): return word


class IdentityStemmer(BaseStemmer):
    id = "identity"; name = "Tanpa stemming (internal baseline)"
    description = "Token dipertahankan; hanya digunakan sebagai baseline internal pengujian."
    def stem(self, word): return word

class SastrawiAdapter(BaseStemmer):
    id = "sastrawi"; name = "Sastrawi"
    description = "Library Sastrawi untuk stemming Bahasa Indonesia."
    def __init__(self):
        from Sastrawi.Stemmer.StemmerFactory import StemmerFactory
        self._stemmer = StemmerFactory().create_stemmer()
    def stem(self, word): return self._stemmer.stem(word)
    def stem_with_trace(self, word):
        result = self.stem(word)
        return {"original":word,"result":result,"steps":[{"stage":"Sastrawi library","candidate":result,"accepted":True,"note":"Rincian internal library tidak diekspos sebagai langkah aturan individual."}]}

class NaziefAdrianiStemmer(BaseStemmer):
    id = "nazief"; name = "Nazief–Adriani"
    description = "Rule-based confix stripping dengan pemeriksaan kamus kata dasar."
    prefixes = ["meng","meny","men","mem","me","peng","peny","pen","pem","ber","bel","be","per","pel","pe","ter","te","di","ke","se"]
    suffixes = ["kan","an","i"]
    @lru_cache(maxsize=50000)
    def stem_with_trace(self, word):
        original=word.lower(); w=original; steps=[]
        if self.valid(w): return {"original":original,"result":w,"steps":[{"stage":"kamus awal","candidate":w,"accepted":True}]}
        # Remove particles/pronouns and suffixes before prefixes; retain trace.
        for suffix in ["lah","kah","tah","pun","ku","mu","nya"]:
            if w.endswith(suffix) and len(w)-len(suffix)>=3:
                candidate=w[:-len(suffix)]; steps.append({"stage":"partikel/pronomina","removed":suffix,"candidate":candidate,"accepted":self.valid(candidate)})
                w=candidate
                if self.valid(w): return {"original":original,"result":w,"steps":steps}
        # Try unprefixed and prefix-stripped forms; validate suffix-stripped candidates.
        prefix_forms=[(w, "")]
        for prefix in self.prefixes:
            if w.startswith(prefix) and len(w)-len(prefix)>=3:
                base=w[len(prefix):]
                prefix_forms.append((base,prefix))
                if prefix in ("meny","peny"): prefix_forms.append(("s"+base,prefix))
                if prefix in ("mem","pem"): prefix_forms.append(("p"+base,prefix))
                if prefix in ("meng","peng"): prefix_forms.extend([("k"+base,prefix),("ng"+base,prefix)])
                if prefix in ("men","pen"): prefix_forms.append(("t"+base,prefix))
        for base, removed_prefix in prefix_forms:
            if self.valid(base):
                steps.append({"stage":"awalan","removed":removed_prefix,"candidate":base,"accepted":True})
                return {"original":original,"result":base,"steps":steps}
            for suffix in self.suffixes:
                if base.endswith(suffix) and len(base)-len(suffix)>=3:
                    candidate=base[:-len(suffix)]; ok=self.valid(candidate)
                    steps.append({"stage":"akhiran setelah awalan","removed_prefix":removed_prefix,"removed_suffix":suffix,"candidate":candidate,"accepted":ok})
                    if ok:return {"original":original,"result":candidate,"steps":steps}
        return {"original":original,"result":original,"steps":steps+[ {"stage":"fallback","candidate":original,"accepted":False,"note":"Kandidat tidak ditemukan pada kamus lokal; kata asli dipertahankan."} ]}
    def stem(self, word): return self.stem_with_trace(word)["result"]

class ArifinSetionoStemmer(BaseStemmer):
    id = "arifin"; name = "Arifin–Setiono"
    description = "Menguji maksimal dua awalan dan tiga akhiran, lalu memvalidasi kandidat melalui kamus."
    prefixes = ["meng","meny","men","mem","peng","peny","pen","pem","ber","bel","be","per","pel","pe","ter","di","ke","se","me"]
    suffixes = ["kan","an","i","nya","lah","kah","tah","pun"]
    @lru_cache(maxsize=50000)
    def stem_with_trace(self, word):
        original=word.lower(); steps=[]
        if self.valid(original): return {"original":original,"result":original,"steps":[{"stage":"kamus awal","candidate":original,"accepted":True}]}
        # Prefix-first as described for Arifin & Setiono; try 0..2 prefixes.
        prefix_candidates=[(original, [])]
        for _ in range(2):
            expanded=[]
            for current, removed in prefix_candidates:
                for p in self.prefixes:
                    if current.startswith(p) and len(current)-len(p)>=3:
                        expanded.append((current[len(p):], removed+[p]))
            prefix_candidates.extend(expanded)
        # For each prefix candidate, try removing 0..3 suffixes; validate every stage.
        seen=set()
        for base, removed_prefixes in prefix_candidates:
            current=base; removed_suffixes=[]
            for depth in range(4):
                key=(current,tuple(removed_prefixes),tuple(removed_suffixes))
                if key not in seen:
                    seen.add(key); ok=self.valid(current)
                    steps.append({"stage":"uji kandidat","prefixes":removed_prefixes,"suffixes":removed_suffixes,"candidate":current,"accepted":ok})
                    if ok: return {"original":original,"result":current,"steps":steps}
                if depth==3: break
                match=next((s for s in self.suffixes if current.endswith(s) and len(current)-len(s)>=3),None)
                if not match: break
                current=current[:-len(match)]; removed_suffixes.append(match)
        return {"original":original,"result":original,"steps":steps+[ {"stage":"fallback","candidate":original,"accepted":False,"note":"Tidak ditemukan kandidat valid pada kamus lokal."} ]}
    def stem(self, word): return self.stem_with_trace(word)["result"]

CATALOG = [
 {"id":"nazief","name":"Nazief–Adriani","description":NaziefAdrianiStemmer.description,"status":"available","note":"Implementasi aturan edukasional dengan kamus lokal; perluas kamus untuk kosakata domain."},
 {"id":"sastrawi","name":"Sastrawi","description":SastrawiAdapter.description,"status":"available"},
 {"id":"arifin","name":"Arifin–Setiono","description":ArifinSetionoStemmer.description,"status":"available","note":"Urutan prefix-first, maksimal dua awalan dan tiga akhiran; kandidat diuji terhadap kamus."},
]
@lru_cache(maxsize=3)
def get_stemmer(backend="sastrawi"):
    classes={"sastrawi":SastrawiAdapter,"nazief":NaziefAdrianiStemmer,"arifin":ArifinSetionoStemmer,"identity":IdentityStemmer}
    if backend not in classes: raise ValueError(f"Stemmer tidak dikenal: {backend}")
    return classes[backend]()
def list_stemmers(): return CATALOG
