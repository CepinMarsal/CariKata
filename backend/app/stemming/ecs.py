from pathlib import Path

PARTICLES = ("lah", "kah", "tah", "pun")
POSSESSIVES = ("ku", "mu", "nya")
SUFFIXES = ("kan", "an", "i")
VOWELS = "aiueo"

class ECSStemmer:
    def __init__(self, dictionary=None):
        self.dictionary = set(dictionary or [])

    @classmethod
    def from_file(cls, path: Path):
        words = {x.strip().lower() for x in path.read_text(encoding="utf-8").splitlines() if x.strip()} if path.exists() else set()
        return cls(words)

    def valid(self, word):
        return len(word) > 1 and word in self.dictionary

    def prefix_candidates(self, w):
        out = []
        for p in ("di", "ke", "se"):
            if w.startswith(p) and len(w) > len(p) + 1:
                out.append(w[len(p):])
        # ECS modifications: menangani men-s, men-c/d/j/z, meng-V, mem-p.
        if w.startswith("meny") and len(w) > 4: out.append("s" + w[4:])
        if w.startswith("men") and len(w) > 3:
            r = w[3:]
            if r[0] in "cdjz": out.append(r)
            if r[0] in VOWELS: out.extend([r, "t" + r])
        if w.startswith("meng") and len(w) > 4:
            r = w[4:]
            if r[0] in "ghqk": out.append(r)
            if r[0] in VOWELS: out.extend([r, "k" + r])
        if w.startswith("mem") and len(w) > 3:
            r = w[3:]
            if r[0] in "bfv": out.append(r)
            if r.startswith("p") and len(r) > 1 and r[1] != "e": out.append(r[1:])
            if r[0] in VOWELS: out.extend([r, "p" + r])
        if w.startswith("me") and len(w) > 2 and w[2] in "lrwy": out.append(w[2:])
        if w.startswith("peny") and len(w) > 4: out.append("s" + w[4:])
        if w.startswith("pen") and len(w) > 3:
            r = w[3:]
            if r[0] in "cdjz": out.append(r)
            if r[0] in VOWELS: out.extend([r, "t" + r])
        if w.startswith("peng") and len(w) > 4:
            r = w[4:]
            if r[0] in "ghq": out.append(r)
            if r[0] in VOWELS: out.extend([r, "k" + r])
        if w.startswith("pem") and len(w) > 3:
            r = w[3:]
            if r[0] in "bfv": out.append(r)
            if r.startswith("p") and len(r) > 1 and r[1] != "e": out.append(r[1:])
            if r[0] in VOWELS: out.extend([r, "p" + r])
        if w.startswith("pe") and len(w) > 2 and w[2] in "wy": out.append(w[2:])
        if w.startswith("belajar"): out.append("ajar")
        if w.startswith("ber") and len(w) > 3: out.append(w[3:])
        if w.startswith("ter") and len(w) > 3: out.append(w[3:])
        if w.startswith("te") and len(w) > 2: out.append(w[2:])
        return list(dict.fromkeys(x for x in out if len(x) > 1))

    def strip_prefix(self, word, depth=0):
        if self.valid(word): return word
        if depth >= 3: return None
        for candidate in self.prefix_candidates(word):
            if self.valid(candidate): return candidate
            found = self.strip_prefix(candidate, depth + 1)
            if found: return found
        return None

    def stem(self, token):
        word = token.lower().strip()
        if len(word) <= 2 or not word.isalpha() or self.valid(word): return word
        if "-" in word:
            left, _, right = word.partition("-")
            a, b = self.stem(left), self.stem(right)
            if a == b: return a
        states = [word]
        current = word
        for group in (PARTICLES, POSSESSIVES, SUFFIXES):
            for suffix in group:
                if current.endswith(suffix) and len(current) > len(suffix) + 2:
                    current = current[:-len(suffix)]
                    states.append(current)
                    break
        if self.valid(current): return current
        result = self.strip_prefix(current)
        if result: return result
        # Loop pengembalian akhiran: coba bentuk sebelum suffix dikembalikan
        # dan lakukan pemotongan prefix kembali bila kamus belum menemukan akar.
        for previous in reversed(states[:-1]):
            result = self.strip_prefix(previous)
            if result: return result
            if self.valid(previous): return previous
        return word
