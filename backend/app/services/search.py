import re, math
from collections import Counter
from app.stemming.ecs import ECSStemmer

TOKEN = re.compile(r"[a-zA-ZÀ-ÿ]+")

class SearchService:
    def __init__(self, docs, dictionary_path, stopword_path=None, mu=1500.0):
        self.docs = docs
        self.stemmer = ECSStemmer.from_file(dictionary_path)
        self.stopwords = set()
        if stopword_path and stopword_path.exists():
            self.stopwords = {w.strip().lower() for w in stopword_path.read_text(encoding="utf-8").splitlines() if w.strip()}
        self.mu = mu

    def case_folding(self, text):
        return text.lower()

    def tokenizing(self, text):
        return TOKEN.findall(text)

    def filtering(self, tokens):
        return [t for t in tokens if t not in self.stopwords]

    def stemming(self, tokens):
        return [self.stemmer.stem(t) for t in tokens]

    def preprocess_detail(self, text):
        folded = self.case_folding(text)
        tokens = self.tokenizing(folded)
        filtered = self.filtering(tokens)
        stems = self.stemming(filtered)
        return {
            "case_folding": folded,
            "tokens": tokens,
            "filtered_tokens": filtered,
            "stemmed_tokens": stems,
            "root_word_counts": dict(sorted(Counter(stems).items())),
            "token_count": len(tokens),
            "filtered_count": len(filtered),
            "root_word_total": len(stems),
        }

    def process(self, text):
        return self.preprocess_detail(text)["stemmed_tokens"]

    def analyze_document(self, doc_id):
        doc = next((d for d in self.docs.all_content() if d["id"] == doc_id), None)
        if not doc:
            return None
        detail = self.preprocess_detail(doc["content"])
        return {
            "id": doc["id"], "filename": doc["filename"],
            "raw_text": doc["content"],
            **detail,
            "unique_root_words": len(detail["root_word_counts"]),
            "method": "Enhanced Confix Stripping (ECS)",
        }

    def search(self, query, limit=10):
        documents = self.docs.all_content()
        query_detail = self.preprocess_detail(query)
        query_terms = query_detail["stemmed_tokens"]
        if not documents:
            return {"query": query, "processed_query": query_terms, "results": [], "message": "Belum ada dokumen."}
        counts, collection = {}, Counter()
        for d in documents:
            terms = Counter(self.process(d["content"]))
            counts[d["id"]] = terms
            collection.update(terms)
        total_collection = sum(collection.values())
        results = []
        if total_collection and query_terms:
            for d in documents:
                tf = counts[d["id"]]
                doc_len = sum(tf.values())
                score = 0.0
                term_details = []
                for term in query_terms:
                    cf = collection[term]
                    pc = cf / total_collection
                    numerator = tf[term] + self.mu * pc
                    denominator = doc_len + self.mu
                    probability = numerator / denominator if denominator else 0
                    score += math.log(max(probability, 1e-300))
                    term_details.append({
                        "term": term, "tf_document": tf[term], "cf_collection": cf,
                        "collection_probability": pc, "probability": probability,
                    })
                results.append({
                    "id": d["id"], "filename": d["filename"], "score": score,
                    "word_count": d["word_count"],
                    "matched_terms": list(dict.fromkeys(t for t in query_terms if tf[t] > 0)),
                    "document_length": doc_len, "term_details": term_details,
                })
        results.sort(key=lambda x: x["score"], reverse=True)
        return {
            "query": query, "processed_query": query_terms,
            "query_preprocessing": query_detail,
            "method": "Language Model - Dirichlet Smoothing",
            "mu": self.mu, "collection_length": total_collection,
            "results": results[:limit],
        }
