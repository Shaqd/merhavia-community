"""Makes the test fixtures: a fake Paybox export, plain and password-encrypted.

The data is invented. Encryption is done by msoffcrypto-tool, an implementation independent of
ours, with the same settings Paybox uses (Office Agile: AES-256, SHA-512, 100,000 spin rounds).

    python3 -m venv .venv && .venv/bin/pip install msoffcrypto-tool openpyxl
    .venv/bin/python make_fixtures.py
"""

from pathlib import Path

import msoffcrypto.format.ooxml
from openpyxl import Workbook

PASSWORD = "fixture-סיסמה-2026"
HERE = Path(__file__).parent

HEADERS = ["שם", "פלאפון", "סוג", "סכום", "תאריך", "הערות",
           "שם אפשרות התשלום", "שם תיאור אפשרות התשלום", "שאלת מנהל", "תשובת חבר"]

ROWS = [
    ["Dana Levi", "972-500000001", "העברה לקבוצה", "70.00", "2026-11-06 20:15:00", None,
     None, None, None, None],
    ["Yossi Cohen", "972-500000002", "העברה לקבוצה", "140.00", "2026-11-06 21:02:11",
     "גם בשביל צ'אקי", None, None, None, None],
    ["Moshe Katz", "972-500000003", "תשלום מהקבוצה", -350, "2026-11-07 09:30:00",
     "פחמים & שתייה <קבלה>", None, None, None, None],
]
# More money-in rows, so the encrypted package spans several 4096-byte segments.
ROWS += [[f"Member {i:02d}", f"972-5000001{i:02d}", "העברה לקבוצה", "70.00",
          f"2026-10-{i % 28 + 1:02d} 19:{i:02d}:00", f"הערה מספר {i}", None, None, None, None]
         for i in range(40)]


def main() -> None:
    wb = Workbook()
    ws = wb.active
    ws.title = "דוח"
    ws.append(HEADERS)
    for row in ROWS:
        ws.append(row)
    plain = HERE / "fake-export.xlsx"
    wb.save(plain)

    with plain.open("rb") as src, (HERE / "fake-export-encrypted.xlsx").open("wb") as dst:
        msoffcrypto.format.ooxml.OOXMLFile(src).encrypt(PASSWORD, dst)


if __name__ == "__main__":
    main()
