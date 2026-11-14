import re
import json
import hashlib
from datetime import datetime, date
from typing import Any
import pandas as pd
from app.etl.constants import HEADER_ALIASES, ENTITY_SCHEMAS


class Cleaner:
    """Provides robust data cleaning, type coercion, and header matching."""

    @staticmethod
    def auto_map_headers(source_headers: list[str], target_entity: str) -> dict[str, str]:
        """
        Automatically match source spreadsheet headers to target entity field names.
        Returns a mapping: {source_header: target_field_name}
        """
        mapping: dict[str, str] = {}
        if target_entity not in ENTITY_SCHEMAS:
            return mapping

        schema = ENTITY_SCHEMAS[target_entity]["fields"]
        available_target_fields = set(schema.keys())

        # Normalize headers for matching
        for src_hdr in source_headers:
            cleaned_hdr = re.sub(r"[^a-zA-Z0-9_]", "", src_hdr.strip().lower().replace(" ", "_").replace("-", "_"))

            # Direct exact match
            if cleaned_hdr in available_target_fields:
                mapping[src_hdr] = cleaned_hdr
                continue

            # Check aliases
            matched = False
            for target_field in available_target_fields:
                aliases = HEADER_ALIASES.get(target_field, [])
                if cleaned_hdr in aliases or src_hdr.strip().lower() in aliases:
                    mapping[src_hdr] = target_field
                    matched = True
                    break

            if matched:
                continue

            # Check substring matches
            for target_field in available_target_fields:
                if target_field in cleaned_hdr:
                    mapping[src_hdr] = target_field
                    break

        return mapping

    @staticmethod
    def clean_record(raw_record: dict[str, Any], column_mapping: dict[str, str], target_entity: str) -> dict[str, Any]:
        """
        Clean, normalize, and coerce record fields based on target entity schema.
        """
        schema = ENTITY_SCHEMAS.get(target_entity, {}).get("fields", {})
        cleaned: dict[str, Any] = {}

        # Remap keys
        for src_col, val in raw_record.items():
            target_field = column_mapping.get(src_col)
            if not target_field:
                continue

            field_def = schema.get(target_field, {})
            field_type = field_def.get("type", "string")

            cleaned_val = Cleaner.clean_value(val, field_type, field_def)
            cleaned[target_field] = cleaned_val

        # Fill defaults for missing optional fields with default values
        for field_name, field_def in schema.items():
            if field_name not in cleaned or cleaned[field_name] is None:
                if "default" in field_def:
                    cleaned[field_name] = field_def["default"]

        return cleaned

    @staticmethod
    def clean_value(val: Any, field_type: str, field_def: dict[str, Any] | None = None) -> Any:
        """Clean an individual value according to its expected type."""
        if val is None or pd.isna(val):
            return None

        # String handling
        if isinstance(val, str):
            val_str = val.strip()
            if val_str == "" or val_str.lower() in ["nan", "null", "none", "n/a", "-", "--"]:
                return None
        else:
            val_str = str(val).strip()

        if field_type == "string":
            # Check if this field has constrained options (e.g. status, gender)
            if field_def and "options" in field_def:
                cleaned_opt = val_str.lower()
                return cleaned_opt
            return val_str

        elif field_type == "integer":
            try:
                # Handle floats like 12.0 represented in excel
                float_val = float(re.sub(r"[^\d.-]", "", val_str))
                return int(float_val)
            except Exception:
                return val_str  # Return original string for validator to flag INVALID_NUMBER

        elif field_type == "number":
            try:
                # Remove currency symbols, commas
                cleaned_num = re.sub(r"[^\d.-]", "", val_str)
                return float(cleaned_num)
            except Exception:
                return val_str

        elif field_type == "date":
            return Cleaner.parse_date(val)

        elif field_type == "boolean":
            return Cleaner.parse_boolean(val)

        return val_str

    @staticmethod
    def parse_date(val: Any) -> str | None:
        """
        Parse diverse date representations into ISO 'YYYY-MM-DD' string.
        Returns ISO string or original value for validator if invalid.
        """
        if val is None or pd.isna(val):
            return None

        if isinstance(val, date) and not isinstance(val, datetime):
            return val.isoformat()

        if isinstance(val, (datetime, pd.Timestamp)):
            return val.date().isoformat()

        val_str = str(val).strip()
        if not val_str or val_str.lower() in ["nan", "null", "none", "n/a"]:
            return None

        # Try multiple date formats
        date_formats = [
            "%Y-%m-%d",
            "%d/%m/%Y",
            "%m/%d/%Y",
            "%d-%m-%Y",
            "%m-%d-%Y",
            "%Y/%m/%d",
            "%d.%m.%Y",
            "%Y%m%d",
            "%Y-%m-%d %H:%M:%S",
            "%d/%m/%Y %H:%M:%S",
            "%d-%b-%Y",
            "%d-%B-%Y",
            "%b %d, %Y",
            "%B %d, %Y",
        ]

        for fmt in date_formats:
            try:
                dt = datetime.strptime(val_str, fmt)
                return dt.date().isoformat()
            except ValueError:
                continue

        # Try pandas to_datetime as fallback
        try:
            parsed = pd.to_datetime(val_str, dayfirst=True)
            if pd.notnull(parsed):
                return parsed.date().isoformat()
        except Exception:
            pass

        # Return original string so validator can report INVALID_DATE
        return val_str

    @staticmethod
    def parse_boolean(val: Any) -> bool | None:
        """Parse boolean representations."""
        if val is None or pd.isna(val):
            return None

        if isinstance(val, bool):
            return val

        val_str = str(val).strip().lower()
        if val_str in ["true", "1", "yes", "y", "t", "active"]:
            return True
        elif val_str in ["false", "0", "no", "n", "f", "inactive"]:
            return False

        return None

    @staticmethod
    def sanitize_for_json(val: Any) -> Any:
        """Recursively ensure float('nan'), NA, NaT are converted to None for valid JSON."""
        if isinstance(val, dict):
            return {k: Cleaner.sanitize_for_json(v) for k, v in val.items()}
        elif isinstance(val, list):
            return [Cleaner.sanitize_for_json(v) for v in val]
        elif val is None or pd.isna(val):
            return None
        return val

    @staticmethod
    def compute_row_hash(payload: dict[str, Any]) -> str:
        """
        Compute deterministic SHA-256 hash of record payload for duplicate detection.
        Sort keys and convert types to standard JSON format.
        """
        sanitized = Cleaner.sanitize_for_json(payload)
        canonical_json = json.dumps(sanitized, sort_keys=True, default=str)
        return hashlib.sha256(canonical_json.encode("utf-8")).hexdigest()
