from app.services.retrieval import run_retrieval

def _corpus():
    return [
      {"metadata":{"filename":"a.txt","extension":".txt","word_count":4},"tokens":["sistem","informasi","kedai","kopi"]},
      {"metadata":{"filename":"b.txt","extension":".txt","word_count":3},"tokens":["sistem","data","informasi"]},
    ]

def test_all_selected_methods_return_results():
    for method in ('vsm','bm25','lsi'):
        results,trace=run_retrieval(method,['sistem','informasi'],_corpus())
        assert results and trace['documents']

def test_unmatched_query_returns_empty_results():
    for method in ('vsm','bm25'):
        results,_=run_retrieval(method,['astronomi','galaksi'],_corpus())
        assert results == []
