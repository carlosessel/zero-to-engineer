"""Checks the finance course's spreadsheet templates (public/downloads/finance/).

Always run (standard library only):
  - every template is a workbook whose results are formulas, not typed-in numbers;
  - every template is linked from a chapter, and every chapter link points at a template.
Run when openpyxl is installed:
  - the committed files are exactly what scripts/finance_templates.py builds.
Run when pycel works (it needs Python 3.11 or earlier):
  - recalculated, the templates reproduce the chapters' figures (CHECKS in the script).
Test ids start with "fi-" so that `pytest -k "fi-"` includes them.
"""
from __future__ import annotations

import importlib.util
import re
import sys
import zipfile
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "public" / "downloads" / "finance"
SCRIPT = ROOT / "scripts" / "finance_templates.py"
NAMES = ["budget.xlsx", "transactions.xlsx", "debt-payoff.xlsx", "loan-schedule.xlsx", "net-worth.xlsx", "savings-model.xlsx"]
IDS = [f"fi-template-{n}" for n in NAMES]
# The fewest formulas each template should have; far fewer means results were typed in.
MIN_FORMULAS = {"budget.xlsx": 60, "transactions.xlsx": 25, "debt-payoff.xlsx": 3000, "loan-schedule.xlsx": 1800,
                "net-worth.xlsx": 25, "savings-model.xlsx": 150}


def script():
    spec = importlib.util.spec_from_file_location("finance_templates", SCRIPT)
    module = importlib.util.module_from_spec(spec)
    sys.modules["finance_templates"] = module
    spec.loader.exec_module(module)
    return module


@pytest.mark.parametrize("name", NAMES, ids=IDS)
def test_template_is_a_workbook_of_formulas(name):
    with zipfile.ZipFile(OUT / name) as z:
        sheets = [n for n in z.namelist() if re.fullmatch(r"xl/worksheets/sheet\d+\.xml", n)]
        assert sheets, "no worksheets"
        formulas = sum(len(re.findall(rb"<f>", z.read(s))) for s in sheets)
    assert formulas >= MIN_FORMULAS[name], f"only {formulas} formulas"


@pytest.mark.parametrize("folder", [OUT], ids=["fi-templates-linked"])
def test_templates_are_linked_from_chapters(folder):
    linked = set()
    for mdx in (ROOT / "content" / "chapters").glob("fi-*/index.mdx"):
        for file in re.findall(r'<Download file="finance/([^"]+)"', mdx.read_text(encoding="utf-8")):
            assert (folder / file).is_file(), f"{mdx.parent.name} links to missing {file}"
            linked.add(file)
    assert linked == set(NAMES)


@pytest.mark.parametrize("name", NAMES, ids=IDS)
def test_template_is_up_to_date(name, tmp_path):
    pytest.importorskip("openpyxl")
    built = script()
    built.build(tmp_path)
    assert (tmp_path / name).read_bytes() == (OUT / name).read_bytes(), "run: python scripts/finance_templates.py"


@pytest.mark.parametrize("folder", [OUT], ids=["fi-templates-figures"])
def test_templates_reproduce_the_chapters(folder):
    try:
        import pycel  # noqa: F401
        import pycel.excelformula  # fails on Python 3.12 and later
    except Exception as exc:  # pragma: no cover
        pytest.skip(f"pycel is not usable here: {exc}")
    assert script().check(folder) == []
