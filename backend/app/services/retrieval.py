import math
from collections import Counter
import numpy as np

RETRIEVAL_CATALOG = [
 {"id":"vsm","name":"Vector Space Model (TF-IDF)","description":"TF-IDF dan Cosine Similarity."},
 {"id":"bm25","name":"BM25","description":"Probabilistic ranking dengan TF, IDF, dan normalisasi panjang dokumen."},
 {"id":"lsi","name":"Latent Semantic Indexing (LSI)","description":"TF-IDF, dekomposisi SVD, lalu cosine similarity pada ruang laten."},
]

def _idf(df,n): return math.log((1+n)/(1+df))+1

def vsm_search(query_tokens, documents, trace=False):
    docs=[d['tokens'] for d in documents]; n=len(docs)
    if not n or not query_tokens: return [], {"method":"VSM","message":"Korpus atau query kosong."}
    terms=sorted(set(query_tokens).union(*(set(x) for x in docs)))
    df={t:sum(t in d for d in docs) for t in terms}; idf={t:_idf(df[t],n) for t in terms}
    qtf=Counter(query_tokens); qv={t:qtf[t]*idf[t] for t in terms}
    qnorm=math.sqrt(sum(v*v for v in qv.values())); details=[]; results=[]
    for item,tokens in zip(documents,docs):
        tf=Counter(tokens); dv={t:tf[t]*idf[t] for t in terms}; dnorm=math.sqrt(sum(v*v for v in dv.values()))
        dot=sum(qv[t]*dv[t] for t in terms); score=dot/(qnorm*dnorm) if qnorm and dnorm else 0.0
        term_rows=[{"term":t,"tf_query":qtf[t],"tf_document":tf[t],"df":df[t],"idf":round(idf[t],6),"weight_query":round(qv[t],6),"weight_document":round(dv[t],6),"product":round(qv[t]*dv[t],6)} for t in sorted(set(query_tokens))]
        details.append({"filename":item['metadata']['filename'],"dot_product":round(dot,8),"query_norm":round(qnorm,8),"document_norm":round(dnorm,8),"cosine_formula":"dot(Q,D) / (||Q|| × ||D||)","terms":term_rows,"score":round(score,8)})
        if score>0: results.append({**item['metadata'],"score":round(score,6),"matched":True})
    results.sort(key=lambda x:x['score'],reverse=True)
    return results,{"method":"VSM","formula":"TF-IDF(t,d) = TF(t,d) × [ln((N+1)/(DF(t)+1)) + 1]","idf":{t:round(idf[t],6) for t in sorted(set(query_tokens))},"documents":details}

def bm25_search(query_tokens, documents, k1=1.5,b=0.75):
    n=len(documents); docs=[d['tokens'] for d in documents]
    if not n or not query_tokens:return [],{"method":"BM25","message":"Korpus atau query kosong."}
    lengths=[len(x) for x in docs]; avgdl=sum(lengths)/n if n else 0
    counters=[Counter(x) for x in docs]; dfs=Counter(t for x in docs for t in set(x)); details=[]; results=[]
    for i,item in enumerate(documents):
        rows=[]; score=0.0
        for term in dict.fromkeys(query_tokens):
            df=dfs.get(term,0); tf=counters[i].get(term,0)
            if not df or not tf: rows.append({"term":term,"tf":tf,"df":df,"contribution":0.0,"note":"Term tidak ditemukan pada dokumen/korpus."});continue
            idf=math.log(1+(n-df+0.5)/(df+0.5)); norm=tf+k1*(1-b+b*lengths[i]/(avgdl or 1)); contribution=idf*(tf*(k1+1))/norm;score+=contribution
            rows.append({"term":term,"tf":tf,"df":df,"idf":round(idf,8),"doc_length":lengths[i],"avgdl":round(avgdl,8),"normalization_denominator":round(norm,8),"contribution":round(contribution,8),"substitution":f"{idf:.6f} × ({tf} × {k1+1}) / {norm:.6f}"})
        details.append({"filename":item['metadata']['filename'],"doc_length":lengths[i],"terms":rows,"score":round(score,8)})
        if score>0:results.append({**item['metadata'],"score":round(score,6),"matched":True})
    results.sort(key=lambda x:x['score'],reverse=True)
    return results,{"method":"BM25","formula":"Σ IDF(t) × [TF(t,d)(k1+1)] / [TF(t,d)+k1(1-b+b×|d|/avgdl)]","parameters":{"k1":k1,"b":b,"N":n,"avgdl":round(avgdl,8)},"documents":details}

def lsi_search(query_tokens,documents,dimensions=2):
    try:
        from sklearn.feature_extraction.text import TfidfVectorizer
        from sklearn.decomposition import TruncatedSVD
    except ImportError as e: raise RuntimeError("scikit-learn belum terpasang. Jalankan pip install -r requirements.txt") from e
    corpus=[' '.join(d['tokens']) for d in documents]
    if not corpus or not query_tokens:return [],{"method":"LSI","message":"Korpus atau query kosong."}
    vectorizer=TfidfVectorizer(token_pattern=r"(?u)\b\w+\b",lowercase=False)
    try: X=vectorizer.fit_transform(corpus)
    except ValueError:return [],{"method":"LSI","message":"Tidak ada kosakata yang dapat diindeks."}
    vocab=vectorizer.get_feature_names_out().tolist(); q=' '.join(query_tokens); qv=vectorizer.transform([q])
    max_components=min(dimensions,max(1,X.shape[0]-1),max(1,X.shape[1]-1))
    if X.shape[0]<2 or X.shape[1]<2:
        # Degenerate corpora: retain the TF-IDF space, still explain why SVD is not applicable.
        dense=X.toarray(); qdense=qv.toarray(); basis="tfidf_fallback"
    else:
        svd=TruncatedSVD(n_components=max_components,random_state=42); dense=svd.fit_transform(X); qdense=svd.transform(qv); basis="svd_latent"
    qnorm=float(np.linalg.norm(qdense)); details=[];results=[]
    for i,item in enumerate(documents):
        dnorm=float(np.linalg.norm(dense[i])); dot=float(np.dot(qdense[0],dense[i])); score=dot/(qnorm*dnorm) if qnorm and dnorm else 0.0
        details.append({"filename":item['metadata']['filename'],"document_vector":[round(float(x),8) for x in dense[i]],"query_vector":[round(float(x),8) for x in qdense[0]],"dot_product":round(dot,8),"query_norm":round(qnorm,8),"document_norm":round(dnorm,8),"score":round(score,8)})
        if score>0:results.append({**item['metadata'],"score":round(score,6),"matched":True})
    results.sort(key=lambda x:x['score'],reverse=True)
    explained=svd.explained_variance_ratio_.tolist() if basis=='svd_latent' else []
    return results,{"method":"LSI","formula":"Cosine similarity antara query dan dokumen pada ruang laten hasil SVD(TF-IDF)","basis":basis,"matrix_shape":{"documents":X.shape[0],"terms":X.shape[1]},"vocabulary":vocab[:100],"dimensions":max_components,"explained_variance_ratio":[round(float(x),8) for x in explained],"tfidf_matrix_preview":np.round(X.toarray()[:min(5,X.shape[0]),:min(12,X.shape[1])],6).tolist(),"documents":details,"note":"LSI membangun ulang representasi dari koleksi dokumen saat pencarian; dimensi dibatasi sesuai ukuran matriks."}

def run_retrieval(method,query_tokens,documents):
    if method=='vsm':return vsm_search(query_tokens,documents)
    if method=='bm25':return bm25_search(query_tokens,documents)
    if method=='lsi':return lsi_search(query_tokens,documents)
    raise ValueError(f"Metode retrieval tidak dikenal: {method}")

def search_documents(query,corpus_by_stemmer,methods,stemmers):
    from app.services.preprocessing import preprocess_text
    output=[]
    for stemmer_id in stemmers:
        pq=preprocess_text(query,stemmer_id); qt=pq['stemmed_tokens']
        for method in methods:
            results,trace=run_retrieval(method,qt,corpus_by_stemmer[stemmer_id]);
            for rank,item in enumerate(results,1):item['rank']=rank
            output.append({"method":method,"method_name":next(x['name'] for x in RETRIEVAL_CATALOG if x['id']==method),"stemmer":stemmer_id,"stemmer_name":pq['stemmer'],"query_terms":qt,"results":results,"matched_count":len(results),"calculation":trace,"query_preprocessing":pq})
    return output
