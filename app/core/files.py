import csv
import io
from typing import Iterable, Sequence

from fastapi.responses import Response
from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter

XLSX_MEDIA_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"


def _safe_cell(value):
    # Prevent spreadsheet formula injection from user supplied text.
    if isinstance(value, str) and value[:1] in ("=", "+", "-", "@"):
        return "'" + value
    return value


def _fill(sheet, headers: Sequence[str], rows: Iterable[Sequence]) -> None:
    sheet.append(list(headers))
    for cell in sheet[1]:
        cell.font = Font(bold=True, color="FFFFFF")
        cell.fill = PatternFill("solid", fgColor="047857")
        cell.alignment = Alignment(vertical="center")
    for row in rows:
        sheet.append([_safe_cell(v) for v in row])
    for index, header in enumerate(headers, start=1):
        width = max(len(str(header)), *(len(str(c.value or "")) for c in sheet[get_column_letter(index)][1:50]), 8)
        sheet.column_dimensions[get_column_letter(index)].width = min(width + 3, 48)
    sheet.freeze_panes = "A2"


def build_xlsx(sheets: Sequence[tuple[str, Sequence[str], Iterable[Sequence]]]) -> bytes:
    workbook = Workbook()
    workbook.remove(workbook.active)
    for title, headers, rows in sheets:
        _fill(workbook.create_sheet(title[:31]), headers, rows)
    buffer = io.BytesIO()
    workbook.save(buffer)
    return buffer.getvalue()


def xlsx_response(title: str, headers: Sequence[str], rows: Iterable[Sequence], filename: str) -> Response:
    return xlsx_multi_response([(title, headers, rows)], filename)


def xlsx_multi_response(sheets, filename: str) -> Response:
    return Response(
        content=build_xlsx(sheets),
        media_type=XLSX_MEDIA_TYPE,
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


def csv_response(headers: Sequence[str], rows: Iterable[Sequence], filename: str) -> Response:
    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow(headers)
    for row in rows:
        writer.writerow([_safe_cell(v) for v in row])
    return Response(
        content=buffer.getvalue().encode("utf-8-sig"),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
