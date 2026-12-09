import re

NIC_OLD_RE = re.compile(r"\b\d{9}[vVxX]\b")
NIC_NEW_RE = re.compile(r"\b\d{12}\b")

NAME_LABEL_RE = re.compile(r"(?:NAME|FULL NAME)\s*[:\-]?\s*(.+)", re.IGNORECASE)

NON_NAME_KEYWORDS = ["SRI LANKA", "IDENTITY", "REPUBLIC", "CERTIFICATE", "REGISTRAR", "DEMOCRATIC"]


def extract_id_number(text: str):
    numbers = extract_id_numbers(text)
    return numbers[0] if numbers else None


def extract_id_numbers(text: str):
    """Return every distinct candidate; the first OCR hit may be noise."""
    matches = sorted(
        [*NIC_OLD_RE.finditer(text), *NIC_NEW_RE.finditer(text)],
        key=lambda match: match.start(),
    )
    return list(dict.fromkeys(match.group(0).upper() for match in matches))


def extract_name(text: str):
    """
    Heuristic name-line extraction: prefer a "NAME:" labelled line, else fall
    back to the first plausible all-caps line. This is approximate — OCR
    noise, document layout, and font choice can all defeat it.
    """
    name, _source = extract_name_with_source(text)
    return name


def extract_name_with_source(text: str):
    for line in text.splitlines():
        m = NAME_LABEL_RE.search(line)
        if m:
            candidate = re.sub(r"[^A-Za-z .]", "", m.group(1)).strip()
            if candidate and 2 <= len(candidate.split()) <= 6 and len(candidate) >= 4:
                return candidate.upper(), "label"

    for line in text.splitlines():
        stripped = line.strip()
        letters_only = re.sub(r"[^A-Za-z]", "", stripped)
        if not letters_only:
            continue
        looks_like_name = (
            stripped.isupper()
            and 2 <= len(stripped.split()) <= 4
            and 4 <= len(letters_only) <= 40
        )
        if looks_like_name and not any(kw in stripped for kw in NON_NAME_KEYWORDS):
            return stripped, "fallback"

    return None, None
