from app.services.stemming import get_stemmer
from app.services.retrieval import run_retrieval

def corpus():
    return [
      {"metadata":{"filename":"doc-a.txt","extension":".txt","word_count":6},"tokens":["sistem","informasi","data","sistem","informasi"]},
      {"metadata":{"filename":"doc-b.txt","extension":".txt","word_count":4},"tokens":["data","pertanian","tanaman"]},
      {"metadata":{"filename":"doc-c.txt","extension":".txt","word_count":3},"tokens":["sistem","perpustakaan"]},
    ]

def test_selected_stemmers_have_distinct_adapters():
    assert get_stemmer('nazief').id == 'nazief'
    assert get_stemmer('arifin').id == 'arifin'
    assert get_stemmer('nazief').stem('makanan') == 'makan'
    assert get_stemmer('arifin').stem('berlari') == 'lari'

def test_all_retrieval_methods_return_trace_and_ranked_results():
    docs=corpus()
    for method in ('vsm','bm25','lsi'):
        results,trace=run_retrieval(method,['sistem','informasi'],docs)
        assert results
        assert results[0]['score'] > 0
        assert trace['method'].upper() == method.upper()
        assert len(trace['documents']) == len(docs)

def test_bm25_exposes_term_substitution():
    _,trace=run_retrieval('bm25',['sistem'],corpus())
    first=trace['documents'][0]
    assert first['terms'][0]['tf'] == 2
    assert 'contribution' in first['terms'][0]

def test_vsm_exposes_tfidf_components():
    _,trace=run_retrieval('vsm',['sistem'],corpus())
    assert 'idf' in trace
    assert trace['documents'][0]['terms'][0]['weight_document'] > 0
