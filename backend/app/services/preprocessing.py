import re
from collections import Counter
from pathlib import Path

from app.core.config import STOPWORDS_FILE
from app.services.stemming import get_stemmer

TOKEN_PATTERN = re.compile(r"[a-zA-ZÀ-ÿ]+(?:'[a-zA-ZÀ-ÿ]+)?", re.UNICODE)


def load_stopwords() -> set[str]:
    if not STOPWORDS_FILE.exists():
        return set()
    return {
        line.strip().lower()
        for line in STOPWORDS_FILE.read_text(encoding="utf-8").splitlines()
        if line.strip() and not line.strip().startswith("#")
    }


def preprocess_text(text: str, stemmer_backend: str | None = None) -> dict:
    case_folded = text.lower()
    tokens = TOKEN_PATTERN.findall(case_folded)
    stopwords = load_stopwords()
    # Token satu huruf umumnya merupakan noise ekstraksi PDF; tetap mempertahankan kata satu huruf yang valid hanya jika tercantum di luar stopword.
    filtered = [token for token in tokens if token not in stopwords and len(token) > 1]
    removed_tokens = [token for token in tokens if token in stopwords or len(token) <= 1]

    stemmer = get_stemmer(stemmer_backend or "sastrawi")
    traces = [stemmer.stem_with_trace(token) for token in filtered]
    stemmed = [item["result"] for item in traces]
    frequencies = Counter(stemmed)

    return {
        "case_folded": case_folded,
        "tokens": tokens,
        "filtered_tokens": filtered,
        "stemmed_tokens": stemmed,
        "frequencies": [
            {"term": term, "frequency": count}
            for term, count in frequencies.most_common()
        ],
        "token_count": len(tokens),
        "filtered_count": len(filtered),
        "stemmed_count": len(stemmed),
        "unique_stem_count": len(frequencies),
        "stemmer": stemmer.name,
        "stemmer_id": stemmer.id,
        "stemming_trace": traces[:500],
        "case_folding_example": {"before": text[:500], "after": case_folded[:500]},
        "tokenizing_example": tokens[:100],
        "filtering_removed": removed_tokens[:100],
    }
