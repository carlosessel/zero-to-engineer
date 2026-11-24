"""Builds the finance course's spreadsheet templates in public/downloads/finance/.

Every result in the templates is a formula, so the sheets work as tools: change a
yellow cell and everything that depends on it updates. Each template starts with the
fictional example from its chapter, and CHECKS below lists the chapter's figures that
the formulas must reproduce.

    python scripts/finance_templates.py          # write the files
    python scripts/finance_templates.py --check  # also recalculate them and compare with the chapters

Needs openpyxl, and pycel for --check (both in tests/examples/requirements.txt).
tests/examples/test_finance_templates.py runs the same checks.
"""
from __future__ import annotations

import datetime as dt
import re
import sys
import zipfile
from pathlib import Path

from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter as col

OUT = Path(__file__).resolve().parent.parent / "public" / "downloads" / "finance"
FIXED_TIME = dt.datetime(2026, 11, 24)  # so rebuilding without changes gives the same content

INPUT = PatternFill("solid", fgColor="FFF4C2")  # yellow: the cells you change
HEAD = PatternFill("solid", fgColor="E8E4D8")
BOLD = Font(bold=True)
TITLE = Font(bold=True, size=14)
MONEY = "#,##0.00"
PCT = "0.00%"
NOTE = (
    "Yellow cells are yours to change; every other number is a formula. The example figures are a "
    "fictional person’s from the Zero to Money and Investing course. Education only, not financial advice."
)


def workbook() -> Workbook:
    wb = Workbook()
    wb.properties.creator = "Zero to Money and Investing"
    wb.properties.created = wb.properties.modified = FIXED_TIME
    wb.calculation.fullCalcOnLoad = True  # the file stores formulas only; recalculate on opening
    return wb


def heading(ws, title: str, chapter: str) -> None:
    ws["A1"] = title
    ws["A1"].font = TITLE
    ws["A2"] = f"{NOTE} Chapter: {chapter}."
    ws["A2"].alignment = Alignment(wrap_text=True, vertical="top")
    ws.row_dimensions[2].height = 48
    ws.merge_cells("A2:F2")


def header_row(ws, row: int, labels: list[str], start: int = 1) -> None:
    for i, label in enumerate(labels):
        c = ws.cell(row, start + i, label)
        c.font = BOLD
        c.fill = HEAD
        c.alignment = Alignment(wrap_text=True, vertical="bottom")


def put(ws, ref: str, value, fmt: str | None = None, mine: bool = False, bold: bool = False):
    c = ws[ref]
    c.value = value
    if fmt:
        c.number_format = fmt
    if mine:
        c.fill = INPUT
    if bold:
        c.font = BOLD
    return c


def widths(ws, *w: float) -> None:
    for i, x in enumerate(w, start=1):
        ws.column_dimensions[col(i)].width = x


# ---------------------------------------------------------------- budget
def budget() -> Workbook:
    wb = workbook()
    ws = wb.active
    ws.title = "Budget"
    heading(ws, "Monthly budget (zero-based)", "Budgeting (fi-budgeting)")
    widths(ws, 26, 12, 14, 14, 14, 30)

    put(ws, "A4", "Income this month", bold=True)
    header_row(ws, 5, ["Source", "", "Amount"])
    incomes = [("Net pay", 4000), ("Other income", 0), ("", None), ("", None)]
    for i, (name, amount) in enumerate(incomes):
        r = 6 + i
        put(ws, f"A{r}", name or None, mine=True)
        put(ws, f"C{r}", amount, MONEY, mine=True)
    put(ws, "A10", "Total income", bold=True)
    put(ws, "C10", "=SUM(C6:C9)", MONEY, bold=True)

    put(ws, "A12", "Plan for every cedi", bold=True)
    header_row(ws, 13, ["Category", "Type (Need, Want or Saving)", "Plan", "Actual", "Difference (plan − actual)", "Notes"])
    plan = [
        ("Rent", "Need", 1200), ("Food and groceries", "Need", 700), ("Transport", "Need", 380),
        ("Electricity and water", "Need", 180), ("Phone and data", "Need", 100), ("Loan repayment", "Need", 400),
        ("Family support", "Need", 300), ("Eating out", "Want", 150), ("Entertainment", "Want", 100),
        ("Clothes", "Want", 90), ("Savings", "Saving", 400),
    ]
    first, last = 14, 33  # room for 20 categories
    for i in range(last - first + 1):
        r = first + i
        name, kind, amount = plan[i] if i < len(plan) else (None, None, None)
        put(ws, f"A{r}", name, mine=True)
        put(ws, f"B{r}", kind, mine=True)
        put(ws, f"C{r}", amount, MONEY, mine=True)
        put(ws, f"D{r}", None, MONEY, mine=True)
        put(ws, f"E{r}", f'=IF(D{r}="","",C{r}-D{r})', MONEY)
        put(ws, f"F{r}", None, mine=True)
    t = last + 1
    put(ws, f"A{t}", "Total", bold=True)
    put(ws, f"C{t}", f"=SUM(C{first}:C{last})", MONEY, bold=True)
    put(ws, f"D{t}", f"=SUM(D{first}:D{last})", MONEY, bold=True)
    put(ws, f"E{t}", f'=IF(COUNT(D{first}:D{last})=0,"",SUM(E{first}:E{last}))', MONEY, bold=True)

    put(ws, f"A{t + 2}", "Left to assign (aim for 0)", bold=True)
    put(ws, f"C{t + 2}", f"=C10-C{t}", MONEY, bold=True)
    put(ws, f"A{t + 4}", "Check against 50/30/20", bold=True)
    header_row(ws, t + 5, ["Type", "", "Planned", "Share of income", "50/30/20 guide"])
    for i, (kind, guide) in enumerate([("Need", 0.5), ("Want", 0.3), ("Saving", 0.2)]):
        r = t + 6 + i
        put(ws, f"A{r}", kind)
        put(ws, f"C{r}", f'=SUMIF($B${first}:$B${last},A{r},$C${first}:$C${last})', MONEY)
        put(ws, f"D{r}", f'=IF($C$10=0,"",C{r}/$C$10)', PCT)
        put(ws, f"E{r}", guide, "0%")
    ws.freeze_panes = "A4"

    ir = wb.create_sheet("Irregular costs")
    heading(ir, "Yearly and irregular costs (sinking funds)", "Budgeting (fi-budgeting)")
    widths(ir, 26, 16, 14, 14, 16)
    header_row(ir, 4, ["Cost", "Amount each time", "Times a year", "A year", "Set aside a month"])
    items = [("School fees", 2700, 3)]
    for i in range(15):
        r = 5 + i
        name, amount, times = items[i] if i < len(items) else (None, None, None)
        put(ir, f"A{r}", name, mine=True)
        put(ir, f"B{r}", amount, MONEY, mine=True)
        put(ir, f"C{r}", times, None, mine=True)
        put(ir, f"D{r}", f'=IF(B{r}="","",B{r}*C{r})', MONEY)
        put(ir, f"E{r}", f'=IF(B{r}="","",ROUND(D{r}/12,2))', MONEY)
    put(ir, "A20", "Total", bold=True)
    put(ir, "D20", "=SUM(D5:D19)", MONEY, bold=True)
    put(ir, "E20", "=SUM(E5:E19)", MONEY, bold=True)
    put(ir, "A22", "Add the monthly total as a category on the Budget sheet, and move it to a separate pot each pay day.")
    return wb


# ---------------------------------------------------------------- transactions
def transactions() -> Workbook:
    wb = workbook()
    ws = wb.active
    ws.title = "Transactions"
    heading(ws, "Transactions record", "Keeping your books (fi-bookkeeping)")
    widths(ws, 12, 14, 22, 14, 12, 26)
    header_row(ws, 4, ["Date", "Account", "Description", "Category", "Amount", "Notes (money out is negative)"])
    rows = [
        (1, "Bank", "Salary", "Income", 4000), (1, "Bank", "Rent", "Housing", -1200),
        (2, "Bank", "To savings", "Transfer", -400), (2, "Savings", "From bank", "Transfer", 400),
        (5, "Bank", "MoMo to Mum", "Family", -300), (9, "Bank", "Supermarket", "Food", -326.40),
        (12, "Bank", "ATM cash", "Transfer", -500), (12, "Cash", "ATM cash", "Transfer", 500),
        (14, "Cash", "Market", "Food", -185), (18, "Cash", "Trotro fares", "Transport", -120),
        (20, "Bank", "Electricity", "Utilities", -180),
    ]
    first, last = 5, 504
    for i in range(last - first + 1):
        r = first + i
        if i < len(rows):
            day, account, desc, cat, amount = rows[i]
            values = [dt.date(2026, 11, day), account, desc, cat, amount, None]
        else:
            values = [None] * 6
        for j, v in enumerate(values):
            c = ws.cell(r, j + 1, v)
            c.fill = INPUT
            if j == 0:
                c.number_format = "dd mmm yyyy"
            if j == 4:
                c.number_format = MONEY
    ws.freeze_panes = "A5"
    rng = lambda c: f"Transactions!${c}${first}:${c}${last}"  # noqa: E731

    s = wb.create_sheet("Summary")
    heading(s, "Totals by category and by account", "Keeping your books (fi-bookkeeping)")
    widths(s, 22, 16, 16, 16)
    header_row(s, 4, ["Category", "Total"])
    cats = ["Income", "Housing", "Food", "Transport", "Utilities", "Family", "Transfer"]
    for i in range(15):
        r = 5 + i
        put(s, f"A{r}", cats[i] if i < len(cats) else None, mine=True)
        put(s, f"B{r}", f'=IF(A{r}="","",SUMIF({rng("D")},A{r},{rng("E")}))', MONEY)
    put(s, "A21", "Transfers (should be 0)", bold=True)
    put(s, "B21", f'=SUMIF({rng("D")},"Transfer",{rng("E")})', MONEY, bold=True)
    put(s, "A22", "Change across all accounts", bold=True)
    put(s, "B22", f"=SUM({rng('E')})", MONEY, bold=True)
    put(s, "A23", "Rows not given a category", bold=True)
    put(s, "B23", f'=COUNTIFS({rng("E")},"<>",{rng("D")},"")', None, bold=True)

    header_row(s, 25, ["Account", "Opening balance", "Change", "Balance now"])
    for i, name in enumerate(["Bank", "Savings", "Mobile money", "Cash", None, None]):
        r = 26 + i
        put(s, f"A{r}", name, mine=True)
        put(s, f"B{r}", 0 if name else None, MONEY, mine=True)
        put(s, f"C{r}", f'=IF(A{r}="","",SUMIF({rng("B")},A{r},{rng("E")}))', MONEY)
        put(s, f"D{r}", f'=IF(A{r}="","",B{r}+C{r})', MONEY)
    put(s, "A33", "Enter each account’s opening balance so that the balances can be checked against your statements.")
    return wb


# ---------------------------------------------------------------- debt payoff
DEBT_SLOTS, DEBT_MONTHS = 6, 120


def debt_payoff() -> Workbook:
    wb = workbook()
    p = wb.active
    p.title = "Plan"
    heading(p, "Debt payoff planner (avalanche or snowball)", "Getting out of debt (fi-debt)")
    widths(p, 24, 14, 16, 14, 16, 18)
    put(p, "A4", "Paid towards debts each month", bold=True)
    put(p, "C4", 600, MONEY, mine=True)
    put(p, "A5", "List debts in the order to clear them: highest rate first for the avalanche, smallest balance first for the snowball.")
    header_row(p, 7, ["Debt (in the order to clear)", "Balance", "Interest rate a month", "Minimum payment", "Cleared in month", "Interest paid"])
    debts = [("App loan", 2500, 0.05, 150), ("Credit card", 3000, 0.035, 105), ("Phone loan", 900, 0.01, 60)]
    first = 8
    for k in range(DEBT_SLOTS):
        r = first + k
        name, bal, rate, minimum = debts[k] if k < len(debts) else (None, None, None, None)
        put(p, f"A{r}", name, mine=True)
        put(p, f"B{r}", bal, MONEY, mine=True)
        put(p, f"C{r}", rate, PCT, mine=True)
        put(p, f"D{r}", minimum, MONEY, mine=True)
    last = first + DEBT_SLOTS - 1

    s = wb.create_sheet("Schedule")
    s["A1"] = "Month by month: interest is added, every minimum is paid, and what is left goes to the first debt still owed."
    s["A1"].font = BOLD
    cols_per = 5
    header_row(s, 3, ["Month", "Left after minimums"])
    for k in range(DEBT_SLOTS):
        c0 = 3 + k * cols_per
        s.cell(2, c0, f"=IF(Plan!A{first + k}=\"\",\"(empty)\",Plan!A{first + k})").font = BOLD
        header_row(s, 3, ["Interest", "Owed", "Minimum paid", "Extra paid", "Balance after"], start=c0)
    total_col = 3 + DEBT_SLOTS * cols_per
    header_row(s, 3, ["Total owed after"], start=total_col)
    s.freeze_panes = "C4"
    s.column_dimensions["B"].width = 12
    for m in range(1, DEBT_MONTHS + 1):
        r = 3 + m
        s.cell(r, 1, m)
        mins = []
        for k in range(DEBT_SLOTS):
            c0 = 3 + k * cols_per
            I, O, M, X, B = (col(c0 + i) for i in range(5))
            prev = f"Plan!$B${first + k}" if m == 1 else f"{B}{r - 1}"
            rate, minimum = f"Plan!$C${first + k}", f"Plan!$D${first + k}"
            s[f"{I}{r}"] = f"=ROUND(N({prev})*N({rate}),2)"
            s[f"{O}{r}"] = f"=ROUND(N({prev})+{I}{r},2)"
            s[f"{M}{r}"] = f"=MIN({O}{r},N({minimum}))"
            earlier = "+".join(f"{col(3 + j * cols_per + 3)}{r}" for j in range(k)) or "0"
            s[f"{X}{r}"] = f"=MAX(0,MIN({O}{r}-{M}{r},$B{r}-({earlier})))"
            s[f"{B}{r}"] = f"=ROUND({O}{r}-{M}{r}-{X}{r},2)"
            for c in (I, O, M, X, B):
                s[f"{c}{r}"].number_format = MONEY
            mins.append(f"{M}{r}")
        s[f"B{r}"] = f"=Plan!$C$4-({'+'.join(mins)})"
        s[f"B{r}"].number_format = MONEY
        balances = "+".join(f"{col(3 + k * cols_per + 4)}{r}" for k in range(DEBT_SLOTS))
        s.cell(r, total_col, f"=ROUND({balances},2)").number_format = MONEY
    end = 3 + DEBT_MONTHS
    T = col(total_col)

    for k in range(DEBT_SLOTS):
        r = first + k
        I, B = col(3 + k * cols_per), col(3 + k * cols_per + 4)
        put(p, f"E{r}", f'=IF(N(B{r})=0,"",IFERROR(MATCH(0,Schedule!{B}$4:{B}${end},0),"not within {DEBT_MONTHS} months"))')
        put(p, f"F{r}", f'=IF(N(B{r})=0,"",SUM(Schedule!{I}$4:{I}${end}))', MONEY)
    put(p, f"A{last + 2}", "Total of the minimums", bold=True)
    put(p, f"C{last + 2}", f"=SUM(D{first}:D{last})", MONEY, bold=True)
    put(p, f"D{last + 2}", f'=IF(C4<C{last + 2},"Not enough: the payment must cover every minimum","")')
    put(p, f"A{last + 3}", "Debt free in month", bold=True)
    put(p, f"C{last + 3}", f'=IFERROR(MATCH(0,Schedule!{T}4:{T}{end},0),"not within {DEBT_MONTHS} months")', None, bold=True)
    put(p, f"A{last + 4}", "Total interest", bold=True)
    put(p, f"C{last + 4}", f"=SUM(F{first}:F{last})", MONEY, bold=True)
    return wb


# ---------------------------------------------------------------- loan schedule
LOAN_MONTHS = 360


def loan_schedule() -> Workbook:
    wb = workbook()
    ws = wb.active
    ws.title = "Loan"
    heading(ws, "Loan repayment schedule (reducing balance)", "How loans work (fi-loans)")
    widths(ws, 26, 14, 14, 14, 14, 14)
    rows = [("Amount borrowed", 10000, MONEY), ("Interest rate a year", 0.24, PCT),
            ("Term in months (up to 360)", 12, None), ("Extra paid each month", 0, MONEY)]
    for i, (label, value, fmt) in enumerate(rows):
        put(ws, f"A{4 + i}", label)
        put(ws, f"B{4 + i}", value, fmt, mine=True)
    put(ws, "A9", "Monthly rate")
    put(ws, "B9", "=B5/12", "0.0000%")
    put(ws, "A10", "Monthly repayment", bold=True)
    put(ws, "B10", "=ROUND(IF(B9=0,B4/B6,PMT(B9,B6,-B4)),2)", MONEY, bold=True)
    put(ws, "A11", "Cleared after (months)", bold=True)
    put(ws, "A12", "Total repaid", bold=True)
    put(ws, "A13", "Total interest", bold=True)
    header_row(ws, 15, ["Month", "Balance at start", "Interest", "Payment", "Repaid", "Balance after"])
    first = 16
    for m in range(1, LOAN_MONTHS + 1):
        r = first + m - 1
        ws.cell(r, 1, m)
        ws[f"B{r}"] = "=B4" if m == 1 else f"=F{r - 1}"
        ws[f"C{r}"] = f"=ROUND(B{r}*$B$9,2)"
        ws[f"D{r}"] = f"=IF(B{r}<=0,0,IF(OR(A{r}=$B$6,B{r}+C{r}<$B$10+$B$7),B{r}+C{r},$B$10+$B$7))"
        ws[f"E{r}"] = f"=D{r}-C{r}"
        ws[f"F{r}"] = f"=ROUND(B{r}+C{r}-D{r},2)"
        for c in "BCDEF":
            ws[f"{c}{r}"].number_format = MONEY
    last = first + LOAN_MONTHS - 1
    put(ws, "B11", f'=COUNTIF(D{first}:D{last},">0")', None, bold=True)
    put(ws, "B12", f"=SUM(D{first}:D{last})", MONEY, bold=True)
    put(ws, "B13", f"=SUM(C{first}:C{last})", MONEY, bold=True)
    ws.freeze_panes = f"A{first}"
    return wb


# ---------------------------------------------------------------- net worth
def net_worth() -> Workbook:
    wb = workbook()
    ws = wb.active
    ws.title = "Net worth"
    heading(ws, "Net worth tracker (a household balance sheet)", "Household financial statements (fi-household-statements)")
    widths(ws, 28, 14, 14, 14, 14, 14, 14)
    dates = [dt.date(2026, 1, 1), dt.date(2026, 12, 31)]
    cols = "BCDEFG"
    put(ws, "A4", "Date", bold=True)
    for i, c in enumerate(cols):
        put(ws, f"{c}4", dates[i] if i < len(dates) else None, "dd mmm yyyy", mine=True, bold=True)
    put(ws, "A5", "Assets (what you own, at today’s value)", bold=True)
    assets = [("Bank current account", 1200, 1180), ("Savings account", 0, 4000), ("Mobile money", 300, 300),
              ("Phone (current value)", 1500, 1000), ("Laptop (current value)", 0, 4000)]
    a1, a2 = 6, 17
    for i in range(a2 - a1 + 1):
        r = a1 + i
        row = assets[i] if i < len(assets) else (None,)
        put(ws, f"A{r}", row[0], mine=True)
        for j, c in enumerate(cols):
            put(ws, f"{c}{r}", row[1 + j] if len(row) > 1 + j else None, MONEY, mine=True)
    put(ws, "A18", "Total assets", bold=True)
    put(ws, "A19", "Liabilities (what you owe)", bold=True)
    l1, l2 = 20, 27
    for i in range(l2 - l1 + 1):
        r = l1 + i
        row = ("Loan", 3000, 0) if i == 0 else (None,)
        put(ws, f"A{r}", row[0], mine=True)
        for j, c in enumerate(cols):
            put(ws, f"{c}{r}", row[1 + j] if len(row) > 1 + j else None, MONEY, mine=True)
    put(ws, "A28", "Total liabilities", bold=True)
    put(ws, "A30", "Net worth", bold=True)
    put(ws, "A31", "Change since the column before", bold=True)
    put(ws, "A32", "Debt to assets", bold=True)
    for i, c in enumerate(cols):
        put(ws, f"{c}18", f'=IF({c}$4="","",SUM({c}{a1}:{c}{a2}))', MONEY, bold=True)
        put(ws, f"{c}28", f'=IF({c}$4="","",SUM({c}{l1}:{c}{l2}))', MONEY, bold=True)
        put(ws, f"{c}30", f'=IF({c}$4="","",{c}18-{c}28)', MONEY, bold=True)
        prev = cols[i - 1] if i else None
        put(ws, f"{c}31", f'=IF(OR({c}$4="",{prev}$4=""),"",{c}30-{prev}30)' if prev else "", MONEY)
        put(ws, f"{c}32", f'=IF(OR({c}$4="",N({c}18)=0),"",{c}28/{c}18)', PCT)
    put(ws, "A34", "Add a new date in the next yellow column every month or quarter, and value each thing at what it would sell for.")
    ws.freeze_panes = "B5"
    return wb


# ---------------------------------------------------------------- savings and retirement model
def savings_model() -> Workbook:
    wb = workbook()
    ws = wb.active
    ws.title = "Model"
    heading(ws, "Savings and retirement model", "Saving for retirement (fi-retirement) and project 3 (fi-projects)")
    widths(ws, 40, 16, 16, 18, 18, 18)
    inputs = [
        ("Saved so far", 0, MONEY), ("You save each month", 300, MONEY), ("Your employer adds each month", 0, MONEY),
        ("Return a year above inflation, before fees", 0.06, PCT), ("Fees a year", 0, PCT),
        ("Inflation a year (for the nominal column)", 0.08, PCT), ("Years until you retire", 35, None),
    ]
    for i, (label, value, fmt) in enumerate(inputs):
        put(ws, f"A{4 + i}", label)
        put(ws, f"B{4 + i}", value, fmt, mine=True)
    put(ws, "A12", "Return after fees, a year")
    put(ws, "B12", "=(1+B7)*(1-B8)-1", PCT)
    put(ws, "A13", "Return a month (yearly ÷ 12)")
    put(ws, "B13", "=B12/12", "0.0000%")
    put(ws, "A14", "Pot at retirement, in today’s money (FV)", bold=True)
    put(ws, "B14", "=FV(B13,B10*12,-(B5+B6),-B4)", MONEY, bold=True)
    put(ws, "A15", "Same, from the year-by-year table (check)")
    put(ws, "A16", "4% of the pot: first year’s income")
    put(ws, "B16", "=B14*4%", MONEY)

    put(ws, "A18", "How big a pot do you need?", bold=True)
    goal = [("Income wanted a month, in today’s money", 3000, MONEY), ("Years in retirement", 25, None),
            ("Return a year above inflation in retirement", 0.03, PCT)]
    for i, (label, value, fmt) in enumerate(goal):
        put(ws, f"A{19 + i}", label)
        put(ws, f"B{19 + i}", value, fmt, mine=True)
    put(ws, "A22", "Pot needed at retirement (PV)", bold=True)
    put(ws, "B22", "=PV(B21/12,B20*12,-B19)", MONEY, bold=True)
    put(ws, "A23", "Monthly saving needed for that pot (PMT)", bold=True)
    put(ws, "B23", "=PMT(B13,B10*12,B4,-B22)", MONEY, bold=True)
    put(ws, "A24", "Add any state or SSNIT pension estimate to the income, and lower the income wanted to match.")

    put(ws, "A26", "Sensitivity: pot at retirement for other returns and fees", bold=True)
    header_row(ws, 27, ["Return above inflation ↓   Fees →", "", "", ""])
    for j, fee in enumerate([0, 0.005, 0.015]):
        put(ws, f"{'BCD'[j]}27", fee, PCT, mine=True, bold=True)
    for i, ret in enumerate([0.04, 0.06, 0.08]):
        r = 28 + i
        put(ws, f"A{r}", ret, PCT, mine=True, bold=True)
        for c in "BCD":
            put(ws, f"{c}{r}", f"=FV(((1+$A{r})*(1-{c}$27)-1)/12,$B$10*12,-($B$5+$B$6),-$B$4)", MONEY)

    header_row(ws, 32, ["Year", "Paid in that year", "Pot at year end (today’s money)", "Pot at year end (nominal)"])
    first = 33
    for y in range(1, 51):
        r = first + y - 1
        ws.cell(r, 1, y)
        prev = "$B$4" if y == 1 else f"C{r - 1}"
        grow = "(1+$B$13)^12"
        ws[f"B{r}"] = f'=IF(A{r}>$B$10,"",($B$5+$B$6)*12)'
        ws[f"C{r}"] = f'=IF(A{r}>$B$10,"",{prev}*{grow}+IF($B$13=0,($B$5+$B$6)*12,($B$5+$B$6)*({grow}-1)/$B$13))'
        ws[f"D{r}"] = f'=IF(A{r}>$B$10,"",C{r}*(1+$B$9)^A{r})'
        for c in "BCD":
            ws[f"{c}{r}"].number_format = MONEY
    put(ws, "B15", f'=IF(B10=0,B4,INDEX(C{first}:C{first + 49},B10))', MONEY)
    put(ws, f"A{first + 51}", "The table runs for up to 50 years. Fees and returns are assumptions: test several.")
    return wb


TEMPLATES = {
    "budget.xlsx": budget,
    "transactions.xlsx": transactions,
    "debt-payoff.xlsx": debt_payoff,
    "loan-schedule.xlsx": loan_schedule,
    "net-worth.xlsx": net_worth,
    "savings-model.xlsx": savings_model,
}

# (file, figures from the chapter: sheet!cell -> value, changes to yellow cells first)
CHECKS = [
    ("budget.xlsx", {"Budget!C10": 4000, "Budget!C34": 4000, "Budget!C36": 0, "Budget!C40": 3260,
                     "Budget!C41": 340, "Budget!C42": 400, "Budget!D42": 0.1,
                     "Irregular costs!D5": 8100, "Irregular costs!E5": 675}, {}),
    ("budget.xlsx", {"Budget!E15": -112, "Budget!E16": 25, "Budget!E21": -60},
     {"Budget!D15": 812, "Budget!D16": 355, "Budget!D21": 210}),
    ("transactions.xlsx", {"Summary!B7": -511.40, "Summary!B21": 0, "Summary!B22": 1688.60,
                           "Summary!C29": 195, "Summary!B23": 0}, {}),
    ("debt-payoff.xlsx", {"Plan!C16": 14, "Plan!C17": 1723.06, "Plan!E8": 7, "Plan!C15": 315}, {}),
    ("debt-payoff.xlsx", {"Plan!C16": 15, "Plan!C17": 2012.74, "Plan!E8": 3},
     {"Plan!A8": "Phone loan", "Plan!B8": 900, "Plan!C8": 0.01, "Plan!D8": 60,
      "Plan!A9": "App loan", "Plan!B9": 2500, "Plan!C9": 0.05, "Plan!D9": 150,
      "Plan!A10": "Credit card", "Plan!B10": 3000, "Plan!C10": 0.035, "Plan!D10": 105}),
    ("loan-schedule.xlsx", {"Loan!B10": 945.60, "Loan!B11": 12, "Loan!B12": 11347.15, "Loan!B13": 1347.15,
                            "Loan!C16": 200.00, "Loan!F17": 8493.89, "Loan!D27": 945.55}, {}),
    ("loan-schedule.xlsx", {"Loan!B10": 528.71, "Loan!B11": 24, "Loan!B12": 12689.07, "Loan!B13": 2689.07},
     {"Loan!B6": 24}),
    ("loan-schedule.xlsx", {"Loan!B11": 17, "Loan!B13": 1807.52}, {"Loan!B6": 24, "Loan!B7": 200}),
    ("net-worth.xlsx", {"Net worth!B18": 3000, "Net worth!B30": 0, "Net worth!C18": 10480,
                        "Net worth!C28": 0, "Net worth!C30": 10480, "Net worth!C31": 10480, "Net worth!B32": 1}, {}),
    ("savings-model.xlsx", {"Model!B14": 427413.09, "Model!B15": 427413.09, "Model!B22": 632629.36,
                            "Model!B29": 427413.09}, {}),
    ("savings-model.xlsx", {"Model!B14": 138612.27, "Model!B15": 138612.27}, {"Model!B10": 20}),
    ("savings-model.xlsx", {"Model!B23": 853.10}, {"Model!B7": 0.03}),
]


def _normalise(path: Path) -> None:
    """Fixes the times stored in the file, so that rebuilding unchanged templates gives identical bytes."""
    stamp = FIXED_TIME.strftime("%Y-%m-%dT%H:%M:%SZ")
    with zipfile.ZipFile(path) as z:
        parts = [(info.filename, z.read(info.filename)) for info in z.infolist()]
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as z:
        for name, data in parts:
            if name == "docProps/core.xml":
                data = re.sub(rb"(<dcterms:(?:created|modified)[^>]*>)[^<]*", rb"\g<1>" + stamp.encode(), data)
            z.writestr(zipfile.ZipInfo(name, date_time=FIXED_TIME.timetuple()[:6]), data, zipfile.ZIP_DEFLATED)


def build(out: Path = OUT) -> list[Path]:
    out.mkdir(parents=True, exist_ok=True)
    written = []
    for name, make in TEMPLATES.items():
        path = out / name
        make().save(path)
        _normalise(path)
        written.append(path)
    return written


def _fv(rate, nper, pmt, pv=0, when=0):
    if rate == 0:
        return -(pv + pmt * nper)
    g = (1 + rate) ** nper
    return -(pv * g + pmt * (1 + rate * when) * (g - 1) / rate)


def _pv(rate, nper, pmt, fv=0, when=0):
    if rate == 0:
        return -(fv + pmt * nper)
    g = (1 + rate) ** nper
    return -(fv + pmt * (1 + rate * when) * (g - 1) / rate) / g


def _pmt(rate, nper, pv, fv=0, when=0):
    if rate == 0:
        return -(pv + fv) / nper
    g = (1 + rate) ** nper
    return -(pv * g + fv) * rate / ((1 + rate * when) * (g - 1))


def evaluate(path: Path, changes: dict, cells: list[str]) -> dict:
    """Recalculates a template with pycel after setting yellow cells, and returns the asked-for values.

    pycel has no FV, PV or PMT, so they are supplied with the definitions in the
    Excel and Google Sheets documentation."""
    import types

    from pycel import ExcelCompiler

    plugin = types.ModuleType("finance_template_functions")
    plugin.fv, plugin.pv, plugin.pmt = _fv, _pv, _pmt
    sys.modules[plugin.__name__] = plugin
    xl = ExcelCompiler(filename=str(path), plugins=[plugin.__name__])
    for ref in [*cells, *changes]:  # pycel only lets you change cells it has already met
        xl.evaluate(ref)
    for ref, value in changes.items():
        xl.set_value(ref, value)
    return {ref: xl.evaluate(ref) for ref in cells}


def check(out: Path = OUT) -> list[str]:
    problems = []
    for name, expected, changes in CHECKS:
        got = evaluate(out / name, changes, list(expected))
        for ref, want in expected.items():
            value = got[ref]
            ok = isinstance(value, (int, float)) and abs(value - want) < 0.005
            if not ok:
                problems.append(f"{name} {ref}: expected {want}, got {value!r} (changes {changes})")
    return problems


if __name__ == "__main__":
    for p in build():
        print("wrote", p.relative_to(Path.cwd()) if p.is_relative_to(Path.cwd()) else p)
    if "--check" in sys.argv:
        problems = check()
        print("\n".join(problems) or "All chapter figures reproduced.")
        sys.exit(1 if problems else 0)
