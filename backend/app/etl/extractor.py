import hashlib
from pathlib import Path
from typing import Any
import pandas as pd


def compute_file_sha256(file_path: Path | str) -> str:
    """Calculate SHA-256 hash of a file."""
    sha256_hash = hashlib.sha256()
    with open(file_path, "rb") as f:
        for byte_block in iter(lambda: f.read(65536), b""):
            sha256_hash.update(byte_block)
    return sha256_hash.hexdigest()


class Extractor:
    """Extracts raw tabular data from CSV and XLSX files."""

    @staticmethod
    def inspect_file(file_path: Path | str) -> dict[str, Any]:
        """Inspect file without loading all rows into memory."""
        path = Path(file_path)
        if not path.exists():
            raise FileNotFoundError(f"File not found: {file_path}")

        file_sha256 = compute_file_sha256(path)
        file_size = path.stat().st_size
        suffix = path.suffix.lower()

        if suffix in [".csv", ".txt"]:
            df_preview = Extractor._read_csv_preview(path, nrows=5)
        elif suffix in [".xlsx", ".xls"]:
            df_preview = Extractor._read_excel_preview(path, nrows=5)
        else:
            raise ValueError(f"Unsupported file format: {suffix}. Only CSV and XLSX are supported.")

        headers = [str(col).strip() for col in df_preview.columns]
        return {
            "file_sha256": file_sha256,
            "size_bytes": file_size,
            "headers": headers,
            "preview_sample": df_preview.fillna("").to_dict(orient="records"),
        }

    @staticmethod
    def extract_records(file_path: Path | str) -> tuple[list[dict[str, Any]], list[str], str, int]:
        """
        Extract all non-empty records from file.
        Returns:
            (records, headers, file_sha256, size_bytes)
        """
        path = Path(file_path)
        if not path.exists():
            raise FileNotFoundError(f"File not found: {file_path}")

        file_sha256 = compute_file_sha256(path)
        file_size = path.stat().st_size
        suffix = path.suffix.lower()

        if suffix in [".csv", ".txt"]:
            df = Extractor._read_csv_full(path)
        elif suffix in [".xlsx", ".xls"]:
            df = Extractor._read_excel_full(path)
        else:
            raise ValueError(f"Unsupported file format: {suffix}. Only CSV and XLSX are supported.")

        # Clean column names (strip trailing/leading whitespace)
        df.columns = [str(col).strip() for col in df.columns]
        headers = list(df.columns)

        # Drop rows where all columns are empty/NaN
        df = df.dropna(how="all")

        raw_dicts = df.to_dict(orient="records")
        clean_records = []
        for r in raw_dicts:
            clean_r = {}
            for k, v in r.items():
                if v is None or pd.isna(v):
                    clean_r[k] = None
                else:
                    clean_r[k] = v
            clean_records.append(clean_r)

        return clean_records, headers, file_sha256, file_size

    @staticmethod
    def _read_csv_preview(path: Path, nrows: int = 5) -> pd.DataFrame:
        """Read small CSV preview trying common encodings and separators."""
        encodings = ["utf-8-sig", "utf-8", "latin-1", "cp1252"]
        for enc in encodings:
            try:
                # sep=None with engine='python' attempts auto-detection of separator
                return pd.read_csv(path, nrows=nrows, encoding=enc, sep=None, engine="python")
            except Exception:
                continue
        # Fallback standard comma
        return pd.read_csv(path, nrows=nrows)

    @staticmethod
    def _read_csv_full(path: Path) -> pd.DataFrame:
        """Read full CSV trying common encodings and separators."""
        encodings = ["utf-8-sig", "utf-8", "latin-1", "cp1252"]
        for enc in encodings:
            try:
                return pd.read_csv(path, encoding=enc, sep=None, engine="python")
            except Exception:
                continue
        return pd.read_csv(path)

    @staticmethod
    def _read_excel_preview(path: Path, nrows: int = 5) -> pd.DataFrame:
        """Read small Excel preview."""
        return pd.read_excel(path, nrows=nrows, engine="openpyxl")

    @staticmethod
    def _read_excel_full(path: Path) -> pd.DataFrame:
        """Read full Excel file."""
        return pd.read_excel(path, engine="openpyxl")
