import pytest
from app.services.preprocessing import preprocess_text


def test_preprocessing_returns_expected_stages():
    result = preprocess_text("Sistem informasi dan perpustakaan", "identity")
    assert result["case_folded"] == "sistem informasi dan perpustakaan"
    assert "sistem" in result["tokens"]
    assert "dan" not in result["filtered_tokens"]
    assert result["unique_stem_count"] >= 1
    assert result["stemmed_count"] == result["filtered_count"]


def test_sastrawi_adapter_is_available_when_dependency_installed():
    pytest.importorskip("Sastrawi")
    result = preprocess_text("pengembangan sistem", "sastrawi")
    assert result["stemmer_id"] == "sastrawi"
    assert len(result["stemmed_tokens"]) == result["filtered_count"]
