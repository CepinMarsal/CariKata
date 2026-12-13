from app.services.document_manager import save_document, get_document_path, delete_document


def test_save_and_delete_document(tmp_path, monkeypatch):
    import app.services.document_manager as manager
    monkeypatch.setattr(manager, "DOCUMENT_DIR", tmp_path)
    path = save_document("sample.txt", b"contoh dokumen")
    assert path.exists()
    assert get_document_path(path.name).read_text() == "contoh dokumen"
    delete_document(path.name)
    assert not path.exists()
