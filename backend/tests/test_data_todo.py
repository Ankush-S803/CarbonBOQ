from app.data_todo import OUT, render


def test_data_todo_is_up_to_date() -> None:
    assert OUT.exists(), "run: python -m app.data_todo"
    assert OUT.read_text(encoding="utf-8") == render(), "run: python -m app.data_todo"


def test_data_todo_lists_flagged_rows() -> None:
    text = render()
    assert "AAC_BLOCK" in text
    assert "GRID_INDIA" in text
    assert "| CEMENT_OPC |" not in text.split("## Unit-conversion")[0]  # cited rows are not listed
