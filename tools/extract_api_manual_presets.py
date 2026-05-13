from __future__ import annotations

import json
import re
from pathlib import Path

from docx import Document


ROOT = Path(__file__).resolve().parents[1]
MANUAL_DIR = ROOT / "docs" / "api-manual"
OUTPUT_PATH = ROOT / "webapp" / "backend" / "src" / "data" / "api-manual-presets.json"


def text(cell) -> str:
    return cell.text.strip().replace("\n", " / ")


def rows(table):
    return [[text(cell) for cell in row.cells] for row in table.rows]


def normalize(value: str) -> str:
    return re.sub(r"[^0-9a-zA-Z가-힣]+", "", value or "").lower()


def safe_get(row, index, default=""):
    return row[index].strip() if index < len(row) else default


def parse_request_params(table_rows):
    items = []
    for row in table_rows[1:]:
        name_en = safe_get(row, 0)
        if not name_en:
            continue
        items.append(
            {
                "nameEn": name_en,
                "nameKo": safe_get(row, 1),
                "size": safe_get(row, 2),
                "required": safe_get(row, 3),
                "sample": safe_get(row, 4),
                "description": safe_get(row, 5),
            }
        )
    return items


def parse_response_params(table_rows):
    items = []
    for row in table_rows[1:]:
        name_en = safe_get(row, 0)
        if not name_en:
            continue
        items.append(
            {
                "nameEn": name_en,
                "nameKo": safe_get(row, 1),
                "sample": safe_get(row, 4),
                "description": safe_get(row, 5),
            }
        )
    return items


def parse_error_codes(table_rows):
    items = []
    for row in table_rows[1:]:
        code = safe_get(row, 0)
        if not code:
            continue
        items.append(
            {
                "code": code,
                "message": safe_get(row, 1),
                "description": safe_get(row, 2),
            }
        )
    return items


def build_manual(docx_path: Path) -> dict:
    doc = Document(docx_path)
    tables = [rows(table) for table in doc.tables]

    metadata = tables[0] if tables else []
    service_list = tables[1] if len(tables) > 1 else []
    detail = tables[2] if len(tables) > 2 else []
    request_params = tables[3] if len(tables) > 3 else []
    response_params = tables[4] if len(tables) > 4 else []
    examples = tables[5] if len(tables) > 5 else []
    error_codes = tables[6] if len(tables) > 6 else []

    meta_map = {}
    for row in metadata:
      if len(row) >= 3:
        meta_map[row[1]] = row[2]

    operation_row = service_list[1] if len(service_list) > 1 else ["", "", "", ""]
    callback_url = ""
    for row in detail:
        if row and row[0] == "Call Back URL":
            callback_url = safe_get(row, 1)
            break

    rest_examples = []
    for row in examples:
        if row and row[0] == "REST(URI)":
            rest_examples = [item.strip() for item in safe_get(examples[1], 0).split(" / ") if item.strip()] if len(examples) > 1 else []
            break

    request = parse_request_params(request_params)
    response = parse_response_params(response_params)
    errors = parse_error_codes(error_codes)

    auth_param_name = "ServiceKey"
    for item in request:
        if "servicekey" in normalize(item["nameEn"]):
            auth_param_name = item["nameEn"]
            break

    default_params = {}
    for item in request:
        if item["nameEn"] == auth_param_name:
            continue
        if item["sample"]:
            default_params[item["nameEn"]] = item["sample"]

    keywords = sorted(
        {
            normalize(docx_path.stem),
            normalize(meta_map.get("API명(국문)", "")),
            normalize(meta_map.get("API명(영문)", "")),
            normalize(safe_get(operation_row, 1)),
            normalize(safe_get(operation_row, 2)),
            normalize(safe_get(operation_row, 3)),
        }
        - {""}
    )

    return {
        "fileName": docx_path.name,
        "title": docx_path.stem,
        "serviceNameKo": meta_map.get("API명(국문)", ""),
        "serviceNameEn": meta_map.get("API명(영문)", ""),
        "serviceDescription": meta_map.get("API 설명", ""),
        "callbackUrl": callback_url,
        "authParamName": auth_param_name,
        "defaultParams": default_params,
        "requestParams": request,
        "responseParams": response[:40],
        "exampleUrls": rest_examples[:4],
        "errorCodes": errors,
        "operationNameKo": safe_get(operation_row, 3),
        "operationNameEn": safe_get(operation_row, 2),
        "keywords": keywords,
    }


def main():
    manuals = []
    for path in sorted(MANUAL_DIR.glob("*.docx")):
        manuals.append(build_manual(path))

    OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT_PATH.write_text(json.dumps(manuals, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"wrote {OUTPUT_PATH} ({len(manuals)} manuals)")


if __name__ == "__main__":
    main()
