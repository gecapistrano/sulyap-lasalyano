"""Normalize accession / scanner id codes and map prefixes to presidents."""
from __future__ import annotations

import re
from pathlib import Path

# Accession prefix → canonical president name (must match presidents catalog).
# Verified against data/imports/presidents_memorabilia_collection.xlsb sheet tabs:
#   (RD) Rafael Donato, (RDi) Rolando Dizon, (AG) Andrew Gonzales,
#   (AB) Augustine Boquer, (FDR) Francisco dela Rosa, (IR) Iñigo Riola
# IMPORTANT: match longest prefix first — RDi/RDI must NOT fall through to RD.
OWNER_BY_PREFIX: dict[str, str] = {
    "RDI": "Br. Rolando V. Dizon, FSC",
    "RD": "Br. Rafael S. Donato, FSC",
    "XAG": "Br. Andrew B. Gonzalez, FSC",
    "AG": "Br. Andrew B. Gonzalez, FSC",
    "AB": "Br. Gus Boquer, FSC",
    "FDR": 'Br. Francisco "Sockie" dela Rosa VI, FSC',
    "IR": "Br. Iñigo Riola, FSC",
}

GALLERY_OWNER_ALIASES = frozenset(
    {
        "dlsu-d presidents' gallery",
        "dlsu-d presidents gallery",
        "su-d presidents' gallery",
        "su-d presidents gallery",
        "presidents' gallery",
        "presidents gallery",
    }
)


def normalize_id_code(value: str | None) -> str:
    raw = (value or "").strip().upper()
    if not raw:
        return ""
    return re.sub(r"\s+", "", raw)


def accession_codes_from_filename(name: str | None) -> list[str]:
    """Parse accession codes from a GLB/photo filename (AG001.glb, AG028-AG029.glb)."""
    return accession_codes_from_label(Path(name or "").stem)


def looks_like_id_code(value: str | None) -> bool:
    code = normalize_id_code(value)
    return bool(re.fullmatch(r"[A-Z]{1,4}\d{1,4}", code))


def prefix_from_id_code(value: str | None) -> str:
    code = normalize_id_code(value)
    match = re.match(r"^([A-Z]{1,4})\d{1,4}$", code)
    return match.group(1) if match else ""


def accession_codes_from_label(value: str | None) -> list[str]:
    """Atomic accession codes from a Scan class or filename stem (AG028-029 → AG028, AG029)."""
    raw = normalize_id_code(value)
    if not raw:
        return []
    found: list[str] = []
    seen: set[str] = set()

    def add(code: str) -> None:
        item = normalize_id_code(code)
        if not item or item in seen or not looks_like_id_code(item):
            return
        seen.add(item)
        found.append(item)

    add(raw)
    last_prefix = ""
    for part in re.split(r"[-_/]+", raw):
        if looks_like_id_code(part):
            last_prefix = prefix_from_id_code(part)
            add(part)
        elif last_prefix and re.fullmatch(r"\d{1,4}", part):
            add(last_prefix + part)
    return found


def owner_for_id_code(value: str | None) -> str:
    """Return canonical owner/president for an accession code, or empty if unknown."""
    prefix = prefix_from_id_code(value)
    if not prefix:
        return ""
    # Exact prefix first (RDI003 → RDI, RD155 → RD).
    if prefix in OWNER_BY_PREFIX:
        return OWNER_BY_PREFIX[prefix]
    # Longest-prefix fallback only (never let RD claim an RDI* code).
    for known in sorted(OWNER_BY_PREFIX.keys(), key=len, reverse=True):
        if prefix == known or (len(prefix) > len(known) and prefix.startswith(known)):
            # Require full known prefix; skip if a longer known prefix also matches.
            longer_conflict = any(
                other != known and prefix.startswith(other) and len(other) > len(known)
                for other in OWNER_BY_PREFIX
            )
            if longer_conflict:
                continue
            return OWNER_BY_PREFIX[known]
    return ""


def is_gallery_owner_label(value: str | None) -> bool:
    label = re.sub(r"\s+", " ", (value or "").strip().lower())
    return label in GALLERY_OWNER_ALIASES
